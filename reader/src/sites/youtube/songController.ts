import type { LyricsActions } from '../../lyrics/actions';
import { parseLrc } from '../../lyrics/lrc';
import { fileProblem, parseLyricsFile, searchCorrected } from '../../lyrics/manual';
import { offsetApplies, type MemoryPatch, type SongMemory } from '../../lyrics/memory';
import type { SongStatus } from '../../lyrics/status';
import type { SongInfo } from '../../lyrics/store';
import type { ParsedLyrics } from '../../lyrics/types';
import type { LrclibLyrics, SongQuery } from '../lrclib';
import { artistOfChannel, videoToSong, type VideoInfo, type VideoSong } from './song';

export interface YouTubeSongDeps {
  show(parsed: ParsedLyrics, song: SongInfo, isCurrent: () => boolean, offsetMs: number): void;
  clear(): void;
  setStatus(status: SongStatus): void;
  lrclib(query: SongQuery): Promise<LrclibLyrics | null>;
  memory: { get(key: string): Promise<SongMemory>; set(key: string, patch: MemoryPatch): void };
  offerChanges(offer: LyricsActions | null): void;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** How long to wait for the video's caption tracks before deciding it has none of its own: the page side keeps trying for 15 s while the player starts (a refresh can be slow). */
export const TRACKS_WAIT_MS = 16_000;

const memoryKey = (videoId: string) => `youtube:${videoId}`;

interface Found {
  parsed: ParsedLyrics;
  query: SongQuery;
}

/**
 * Finds the lyrics of the music video that is open (docs/pc-reader.md 4.6, S4). The video's own Japanese captions come
 * first (the overlay shows those as subtitles; nothing here), then LRCLIB by the song the title and channel name, then
 * what the learner gave: a search they corrected or a `.lrc` file, both remembered for this video. Pure: the content
 * script feeds it the page's messages, so every decision is tested.
 */
export function createYouTubeSongController(deps: YouTubeSongDeps) {
  let videoId: string | null = null;
  let info: VideoInfo | null = null;
  let tracksKnown = false;
  let manualCaptions = false;
  let started = false;
  let timer: unknown = null;
  let remembered: Promise<SongMemory> = Promise.resolve({});

  const isCurrent = (id: string) => () => videoId === id;
  const stopTimer = () => {
    if (timer !== null) deps.clearTimeout(timer);
    timer = null;
  };

  function present(id: string, title: string, artist: string, parsed: ParsedLyrics, source: SongInfo['source'], offsetMs: number): void {
    if (parsed.lines.length === 0) return;
    deps.show(parsed, { title, artist, source }, isCurrent(id), offsetApplies(source) ? offsetMs : 0);
    deps.setStatus({ kind: 'shown' });
  }

  async function lookup(query: VideoSong, id: string): Promise<Found | null> {
    const readings: SongQuery[] = [query];
    if (query.alternative) readings.push({ ...query.alternative, durationMs: query.durationMs });
    for (const q of readings) {
      let found: LrclibLyrics | null = null;
      try {
        found = await deps.lrclib(q);
      } catch {
        found = null;
      }
      if (videoId !== id) return null;
      if (!found) continue;
      try {
        const parsed = parseLrc(found.lrc, q.durationMs || undefined);
        if (parsed.lines.length > 0) return { parsed, query: q };
      } catch {
        // Not readable: try the other reading.
      }
    }
    return null;
  }

  async function begin(id: string, video: VideoInfo): Promise<void> {
    const mem = await remembered;
    if (videoId !== id) return;
    const song = videoToSong(video);
    // An ordinary video: nothing, unless the learner has already given it lyrics.
    if (!song && !mem.fix && !mem.lrc) return;
    const durationMs = video.lengthSeconds > 0 ? Math.round(video.lengthSeconds * 1000) : 0;
    const guess = mem.fix ?? { artist: song?.artist ?? artistOfChannel(video.author), title: song?.title ?? video.title };
    const key = memoryKey(id);

    deps.offerChanges({
      guess,
      search: async (artist, title) => {
        let parsed: ParsedLyrics | null;
        try {
          parsed = await searchCorrected({ artist, title, durationMs }, deps.lrclib);
        } catch (e) {
          return fileProblem(e);
        }
        if (videoId !== id) return null;
        if (!parsed || parsed.lines.length === 0) return `No synced lyrics for ${title}${artist ? ` · ${artist}` : ''}. Check the spelling.`;
        deps.memory.set(key, { fix: { artist, title }, lrc: null });
        present(id, title, artist, parsed, 'lrclib', (await remembered).offsetMs ?? 0);
        return null;
      },
      file: async (text) => {
        let parsed: ParsedLyrics;
        try {
          parsed = parseLyricsFile(text, durationMs || undefined);
        } catch (e) {
          return fileProblem(e);
        }
        if (videoId !== id) return null;
        deps.memory.set(key, { lrc: text });
        present(id, guess.title, guess.artist, parsed, 'file', (await remembered).offsetMs ?? 0);
        return null;
      },
      offset: (ms) => deps.memory.set(key, { offsetMs: ms === 0 ? null : ms }),
    });

    if (mem.lrc) {
      try {
        return present(id, guess.title, guess.artist, parseLyricsFile(mem.lrc, durationMs || undefined), 'file', mem.offsetMs ?? 0);
      } catch {
        // A stored file that no longer reads is just not used.
      }
    }
    // The video's own captions are the lyrics; a corrected search is the learner's decision to use LRCLIB instead.
    if (manualCaptions && !mem.fix) return deps.setStatus({ kind: 'captions' });
    deps.setStatus({ kind: 'waiting' });
    const query: VideoSong = mem.fix ? { ...mem.fix, durationMs } : (song as VideoSong);
    const found = await lookup(query, id);
    if (videoId !== id) return;
    if (!found) return deps.setStatus({ kind: 'none' });
    present(id, found.query.title, found.query.artist, found.parsed, 'lrclib', mem.offsetMs ?? 0);
  }

  function maybeStart(): void {
    if (started || !videoId || !info || !tracksKnown) return;
    started = true;
    stopTimer();
    void begin(videoId, info);
  }

  return {
    /** A different video opened (or none): everything from the one before goes. */
    onVideo(next: string | null): void {
      if (next === videoId) return;
      stopTimer();
      videoId = next;
      info = null;
      tracksKnown = false;
      manualCaptions = false;
      started = false;
      deps.clear();
      deps.offerChanges(null);
      deps.setStatus({ kind: 'idle' });
      if (!next) return;
      remembered = deps.memory.get(memoryKey(next));
      // No caption tracks reported in time: the video has none of its own.
      timer = deps.setTimeout(() => {
        tracksKnown = true;
        maybeStart();
      }, TRACKS_WAIT_MS);
    },

    /** The page side's report of what the video is. */
    onInfo(id: string, video: VideoInfo): void {
      if (id !== videoId) return;
      info = video;
      maybeStart();
    },

    /** The caption tracks: whether the video has Japanese ones made by people. */
    onTracks(id: string, hasManualJapanese: boolean): void {
      if (id !== videoId) return;
      tracksKnown = true;
      manualCaptions = hasManualJapanese;
      maybeStart();
    },

    dispose: stopTimer,
  };
}
