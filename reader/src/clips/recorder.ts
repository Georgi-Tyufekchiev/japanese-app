import { apiClient } from '../db/apiClient';
import type { OverlayContext } from '../overlay/context';
import { useLyrics } from '../lyrics/store';
import { mineId } from '../overlay/lineId';
import { player } from '../overlay/player';
import { useOverlay } from '../overlay/store';
import { toBase64 } from './base64';
import { isWebm } from './clipStore';
import { clipsOn, loadClipsOn } from './enabled';
import { CLIP_LIMITS, ClipPlanner, ClipRing, type PlanStep } from './plan';

/**
 * Audio clips of saved lines (docs/pc-reader.md 4.7), the recording side. While the video plays, each line is recorded
 * from the sound the page itself plays (`captureStream()` on the <video>, so the overlay stays silent and the video
 * keeps playing out loud), as the plan in `plan.ts` says. The last ten clips wait in memory; a clip is kept only when
 * its line is mined (`keepClip`), and then goes to this PC's clip store (`clipStore.ts`, through the `api` level).
 *
 * `captureStream()` works on a file and on YouTube's media-source video, not on Netflix's or Crunchyroll's encrypted
 * one (it throws): there the recorder just stays quiet. Those sites need `tabCapture` (docs/later.md 5.1, not built).
 */
const MIME = 'audio/webm;codecs=opus';
const BITS_PER_SECOND = 32_000;
const TICK_MS = 40;
/** How often to look again for sound on a video whose capture has none yet. */
const REOPEN_MS = 1000;

interface Recording {
  recorder: MediaRecorder;
  chunks: Blob[];
  /** The line's id (`mineId`). */
  id: string;
  thrown: boolean;
}

const api = apiClient();
const ring = new ClipRing<Uint8Array>();
/** Lines being recorded that were mined: their saved lines' keys, kept when the recording ends. */
const wanted = new Map<string, Set<string>>();
let running: Map<number, Recording> | null = null;

/** Whether this page records (a tab where the recorder could not start never keeps a clip). */
export const clipsRunning = (): boolean => running !== null;

type CapturableVideo = HTMLVideoElement & { captureStream?: () => MediaStream };

export interface ClipSource {
  /** The page's <video>; null when there is none yet. */
  video: () => HTMLVideoElement | null;
  /** An ad is showing in the video (YouTube). */
  adShowing?: () => boolean;
}

/** Starts recording on this page. Never throws into the page. */
export function startClips(ctx: OverlayContext, source: ClipSource): void {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported(MIME)) return;
  const recordings = new Map<number, Recording>();
  running = recordings;
  void loadClipsOn();
  const planner = new ClipPlanner();
  let stream: MediaStream | null = null;
  let streamOf: HTMLVideoElement | null = null;
  let lastTry = Number.NEGATIVE_INFINITY;
  // A video that refuses capture (Netflix: encrypted) is not asked again.
  const refused = new WeakSet<HTMLVideoElement>();
  let seenCues: unknown = null;
  let seenSource: string | null = null;

  const audioOf = (video: HTMLVideoElement): MediaStream | null => {
    if (refused.has(video)) return null;
    if (stream && streamOf === video && stream.getAudioTracks().some((t) => t.readyState === 'live')) return stream;
    stream = null;
    if (performance.now() - lastTry < REOPEN_MS) return null;
    lastTry = performance.now();
    try {
      const captured = (video as CapturableVideo).captureStream?.();
      if (!captured) {
        refused.add(video);
        return null;
      }
      const audio = captured.getAudioTracks();
      // Sound can arrive a moment after the video starts: look again soon.
      if (audio.length === 0) return null;
      stream = new MediaStream(audio);
      streamOf = video;
      return stream;
    } catch {
      refused.add(video);
      return null;
    }
  };

  const discard = (index: number) => {
    const rec = recordings.get(index);
    if (!rec) return;
    recordings.delete(index);
    rec.thrown = true;
    wanted.delete(rec.id);
    if (rec.recorder.state !== 'inactive') rec.recorder.stop();
  };

  /** A recording ended: its clip goes in the ring, and to the store when the line was mined meanwhile. */
  const keep = async (rec: Recording) => {
    if (rec.thrown) return;
    try {
      const blob = new Blob(rec.chunks, { type: 'audio/webm' });
      if (blob.size === 0 || blob.size > CLIP_LIMITS.maxBytes) return;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (!isWebm(bytes)) return;
      ring.set(rec.id, bytes);
      const keys = wanted.get(rec.id);
      wanted.delete(rec.id);
      for (const key of keys ?? []) void saveClip(rec.id, key, bytes);
    } catch {
      // No clip for this line.
    }
  };

  const begin = (index: number) => {
    const video = source.video();
    const cue = useOverlay.getState().cues[index];
    const id = mineId(index);
    const audio = video && cue && id ? audioOf(video) : null;
    if (!audio || !id) return;
    try {
      const recorder = new MediaRecorder(audio, { mimeType: MIME, audioBitsPerSecond: BITS_PER_SECOND });
      const rec: Recording = { recorder, chunks: [], id, thrown: false };
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) rec.chunks.push(event.data);
      };
      recorder.onstop = () => void keep(rec);
      recorder.start();
      recordings.set(index, rec);
    } catch {
      // This stream cannot be recorded now; the next line tries again.
    }
  };

  const apply = (steps: PlanStep[]) => {
    for (const step of steps) {
      if (step.kind === 'start') begin(step.index);
      else if (step.kind === 'discard') discard(step.index);
      else if (step.kind === 'hold' || step.kind === 'resume') {
        const recorder = recordings.get(step.index)?.recorder;
        try {
          if (step.kind === 'hold' && recorder?.state === 'recording') recorder.pause();
          if (step.kind === 'resume' && recorder?.state === 'paused') recorder.resume();
        } catch {
          // The recorder ended meanwhile (its stream went): the line has no clip.
        }
      } else {
        const rec = recordings.get(step.index);
        recordings.delete(step.index);
        if (rec && rec.recorder.state !== 'inactive') rec.recorder.stop();
      }
    }
  };

  const reset = () => apply(planner.reset());

  ctx.setInterval(() => {
    try {
      const state = useOverlay.getState();
      const p = player();
      const video = source.video();
      const active = clipsOn() && state.enabled !== false && !!p && !!video && state.cues.length > 0;
      const videoId = p?.source().videoId ?? null;
      if (!active || videoId !== seenSource || state.cues !== seenCues) {
        reset();
        if (videoId !== seenSource || state.cues !== seenCues) ring.clear();
        seenSource = videoId;
        seenCues = state.cues;
        if (!active) return;
      }
      // A song's lines are on the lyrics' clock: the video's time less the song's timing correction (`lyricsTime`).
      // On the video's own clock, a song whose lyrics were moved got the sound of the line before.
      const lyrics = useLyrics.getState();
      apply(
        planner.tick(state.cues, {
          timeMs: p!.time() - (lyrics.song ? lyrics.offsetMs : 0),
          wallMs: performance.now(),
          playing: !video!.paused && !video!.seeking && video!.readyState >= 2,
          rate: video!.playbackRate,
          ad: source.adShowing?.() ?? false,
        }),
      );
    } catch {
      // A tick that fails records nothing; the next one tries again.
    }
  }, TICK_MS);
  ctx.onInvalidated(() => {
    reset();
    running = null;
  });
}

/** Sends a clip to the store, and marks the line so its ▶ shows. */
async function saveClip(id: string, key: string, bytes: Uint8Array): Promise<void> {
  try {
    if (await api({ call: 'saveClip', key, data: toBase64(bytes) })) useOverlay.setState((s) => ({ clipped: { ...s.clipped, [id]: key } }));
  } catch {
    // The line stays without its sound.
  }
}

/**
 * A line was saved (mined on its own, or kept with a word): its clip is kept when the recorder has it, or when the
 * line is being recorded right now (the clip is kept when the line ends). A line that never played has none.
 */
export function keepClip(cueIndex: number, lineKey: string): void {
  const recordings = running;
  const id = mineId(cueIndex);
  if (!recordings || !id) return;
  const bytes = ring.get(id);
  if (bytes) return void saveClip(id, lineKey, bytes);
  for (const rec of recordings.values()) {
    if (rec.id !== id || rec.thrown) continue;
    wanted.set(id, (wanted.get(id) ?? new Set()).add(lineKey));
    return;
  }
}
