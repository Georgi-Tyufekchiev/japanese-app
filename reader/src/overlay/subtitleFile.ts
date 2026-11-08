import { useLyrics } from '../lyrics/store';
import { cleanCues } from '../subtitles/clean';
import { alignEnglish } from '../subtitles/english';
import { MAX_FILE_BYTES, decodeSubtitleBytes } from '../subtitles/decode';
import { SUBTITLE_ACCEPT, isSubtitleName, parseSubtitleText } from '../subtitles/file';
import { clampOffset, memoryKeys, offsetToStartAt } from '../subtitles/fileMemory';
import { forgetFile, getFileMemory, getFileText, saveFile, setFileMemory } from '../subtitles/fileMemoryStore';
import { NoSubtitleTracks, fileSource, isMatroskaName, readMkvSubtitles } from '../subtitles/mkv';
import { shiftCues } from '../subtitles/timing';
import { SubtitleError } from '../subtitles/types';
import type { OverlayContext } from './context';
import { note } from './note';
import { player } from './player';
import { useOverlay } from './store';
import { readTrack } from './track';

/**
 * Japanese subtitles from a file the learner gives (docs/pc-reader.md 4.4, docs/pc-sources.md): dropped on the video or
 * chosen from the 鬼 menu, on every site. The file takes the place of the site's own track for this video, with a
 * timing correction (`[` `]`, or "this line starts now" in the transcript) that is remembered per episode, and per
 * show for the next episode. The file itself is remembered per episode, so the video opens ready.
 *
 * The correction is applied to the cues themselves (`shiftCues`), so the line on screen, A / S / D, the transcript and
 * saved lines all agree on the times; `base` keeps them as the file has them.
 */
export interface FileHooks {
  /** The video's element, for where a drop counts. */
  video(): HTMLVideoElement | null;
  /** The site's own captions: hidden while the file's line shows, put back when it goes. */
  hideNative(hide: boolean): void;
  /** Starts the video over, asking the site for its own track again. */
  restore(): void;
  /** A dropped file that is not a subtitle file but something the page takes itself (the local player's videos). */
  accept?(file: File): boolean;
}

let hooks: FileHooks | null = null;
let base: ReturnType<typeof cleanCues> | null = null;
/** Counts file changes and video changes, so what was started for an earlier one is dropped when it comes back. */
let generation = 0;

/** Whether a file's lines are on the video: the site's own track must then be left alone. */
export const fileActive = () => base !== null;

/** Whether what is read for the site's track is still wanted (it is not once a file has taken its place). */
export const siteTrackWanted = () => base === null;

/** The video changed or the overlay was turned off: no file applies any more. */
export function resetFile(): void {
  generation += 1;
  base = null;
  if (useOverlay.getState().file) useOverlay.setState({ file: null });
}

const keysForVideo = () => {
  const source = player()?.source();
  return source ? memoryKeys(source) : { episode: null, show: null };
};

/** The timing for this episode and the show. Held a moment, so a key held down writes once, not thirty times a second. */
const OFFSET_SAVE_MS = 400;
let offsetTimer: ReturnType<typeof setTimeout> | undefined;

function rememberOffset(offsetMs: number): void {
  const keys = keysForVideo();
  clearTimeout(offsetTimer);
  offsetTimer = setTimeout(() => {
    if (keys.episode) void setFileMemory(keys.episode, { offsetMs });
    if (keys.show) void setFileMemory(keys.show, { offsetMs });
  }, OFFSET_SAVE_MS);
}

/** Puts the file's lines on the video. Throws a `SubtitleError` (and changes nothing) when the text can't be read. */
function show(text: string, name: string, offsetMs: number): void {
  const cues = cleanCues(parseSubtitleText(text));
  generation += 1;
  const mine = generation;
  base = cues;
  const shifted = shiftCues(cues, offsetMs);
  useOverlay.setState((s) => ({
    file: { name, offsetMs },
    cues: shifted,
    index: -1,
    popup: null,
    explained: null,
    english: alignEnglish(shifted, s.englishCues),
  }));
  hooks?.hideNative(true);
  void readTrack(cues, false, () => generation === mine);
}

/** The timing to start a newly given file with: the episode's own, else the show's last, else none. */
async function startingOffset(): Promise<number> {
  const keys = keysForVideo();
  const episode = keys.episode ? (await getFileMemory(keys.episode)).offsetMs : undefined;
  if (episode !== undefined) return episode;
  const show = keys.show ? (await getFileMemory(keys.show)).offsetMs : undefined;
  return show ?? 0;
}

/**
 * The Japanese subtitles inside an .mkv (docs/pc-sources.md V9), put on the video like a file given by hand and kept for
 * the episode the same way. The scan walks the file's structure only, so it takes seconds; it stops when the video or the
 * file in use changes. Says why when there is nothing to read (no track, pictures, no Japanese). True when lines were put on.
 */
export async function loadMatroskaSubtitles(file: File, options: { automatic?: boolean } = {}): Promise<boolean> {
  const mine = generation;
  // A scan that is over at once needs no note.
  const slow = setTimeout(() => generation === mine && note(`Reading the subtitles inside ${file.name.slice(0, 80)}…`, 8000), 1000);
  try {
    const found = await readMkvSubtitles(fileSource(file), () => generation !== mine);
    if (!found || generation !== mine) return false;
    const label = `${file.name.slice(0, 150)} (${found.track.name || found.track.language || 'track ' + found.track.number})`;
    const offsetMs = await startingOffset();
    if (generation !== mine) return false;
    show(found.text, label, offsetMs);
    const keys = keysForVideo();
    if (keys.episode) void saveFile(keys.episode, label, found.text, offsetMs);
    if (keys.show) void setFileMemory(keys.show, { offsetMs });
    note(`Subtitles from ${label}`, 3500);
    return true;
  } catch (error) {
    // Opened as a video, one with no subtitle tracks at all says nothing: the 鬼 button already says "no subtitles".
    const quiet = options.automatic && error instanceof NoSubtitleTracks;
    if (generation === mine && !quiet) note(error instanceof SubtitleError ? error.message : 'The subtitles in this file could not be read.', 6000);
    return false;
  } finally {
    clearTimeout(slow);
  }
}

/** A file the learner dropped or chose. */
export async function loadSubtitleFile(file: File): Promise<void> {
  if (isMatroskaName(file.name)) {
    await loadMatroskaSubtitles(file);
    return;
  }
  if (!isSubtitleName(file.name)) return note('That is not a subtitle file (.srt, .vtt, .ass, or an .mkv with subtitles)', 3500);
  try {
    if (file.size > MAX_FILE_BYTES) throw new SubtitleError('This file is too large to be a subtitle file.');
    const text = decodeSubtitleBytes(new Uint8Array(await file.arrayBuffer()));
    const offsetMs = await startingOffset();
    show(text, file.name.slice(0, 200), offsetMs);
    const keys = keysForVideo();
    if (keys.episode) void saveFile(keys.episode, file.name.slice(0, 200), text, offsetMs);
    if (keys.show) void setFileMemory(keys.show, { offsetMs });
    note(`Subtitles from ${file.name}`, 3000);
  } catch (error) {
    note(error instanceof SubtitleError ? error.message : 'This file could not be read.', 4000);
  }
}

/** The 鬼 menu's "Subtitle file…": the browser's file chooser. */
export function chooseSubtitleFile(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = `${SUBTITLE_ACCEPT},.mkv,.mka,.mks`;
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) void loadSubtitleFile(file);
  });
  input.click();
}

/** A new video: the file the learner gave for this episode before, if any, is put on it. */
export async function restoreRemembered(): Promise<void> {
  const mine = generation;
  const keys = keysForVideo();
  if (!keys.episode) return;
  const memory = await getFileMemory(keys.episode);
  if (!memory.hasText) return;
  const text = await getFileText(keys.episode);
  if (mine !== generation || base || !text) return;
  try {
    show(text, memory.name ?? 'subtitles', memory.offsetMs ?? 0);
  } catch {
    // The remembered text can't be read any more: the site's own track stays.
  }
}

/** "Use the site's subtitles": forgets this episode's file and starts the video over. */
export async function removeSubtitleFile(): Promise<void> {
  const keys = keysForVideo();
  resetFile();
  if (keys.episode) await forgetFile(keys.episode);
  hooks?.hideNative(false);
  hooks?.restore();
}

/** The file's timing, in ms (positive: the lines come later); remembered for this episode and the show. */
export function setFileOffset(ms: number): void {
  if (!base) return;
  const offsetMs = clampOffset(ms);
  const shifted = shiftCues(base, offsetMs);
  useOverlay.setState((s) => ({ file: s.file && { ...s.file, offsetMs }, cues: shifted, english: alignEnglish(shifted, s.englishCues) }));
  rememberOffset(offsetMs);
}

export const nudgeFileOffset = (deltaMs: number) => setFileOffset((useOverlay.getState().file?.offsetMs ?? 0) + deltaMs);

/** "This line starts now": the timing that puts the line (by its place in the transcript) at the video's time. */
export function syncFileToLine(index: number): void {
  const video = player();
  const line = base?.[index];
  if (!video || !line) return;
  setFileOffset(offsetToStartAt(video.time(), line.startMs));
  note('Timing set: that line starts now');
}

/** "+0.3 s", "−1 s", "no correction". */
export function offsetLabel(ms: number): string {
  if (ms === 0) return 'no correction';
  const seconds = Math.abs(ms) / 1000;
  return `${ms > 0 ? '+' : '−'}${Number.isInteger(seconds) ? seconds : seconds.toFixed(1)} s`;
}

/**
 * Listens for a subtitle file dropped on the video. Anywhere else on the page a drop is left alone; over the video any
 * file is taken (and refused with a note when it isn't subtitles), so a slip never navigates away from the video.
 * Songs' lyrics have their own drop (`.lrc` in the lyrics panel).
 */
export function startSubtitleFiles(ctx: OverlayContext, fileHooks: FileHooks): void {
  hooks = fileHooks;
  const relevant = (event: DragEvent) => {
    if (useOverlay.getState().enabled !== true || useLyrics.getState().song) return false;
    if (!event.dataTransfer || ![...event.dataTransfer.types].includes('Files')) return false;
    const rect = hooks?.video()?.getBoundingClientRect();
    return !!rect && event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
  };
  const take = (event: DragEvent) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  ctx.addEventListener(
    window,
    'dragenter',
    (event) => {
      if (!relevant(event)) return;
      take(event);
      note('Drop a subtitle file (.srt, .vtt, .ass, or an .mkv with subtitles) to use it', 4000);
    },
    { capture: true },
  );
  ctx.addEventListener(
    window,
    'dragover',
    (event) => {
      if (!relevant(event)) return;
      take(event);
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    },
    { capture: true },
  );
  ctx.addEventListener(
    window,
    'drop',
    (event) => {
      if (!relevant(event)) return;
      take(event);
      const file = event.dataTransfer?.files[0];
      if (file && !isSubtitleName(file.name) && hooks?.accept?.(file)) return;
      if (file) void loadSubtitleFile(file);
    },
    { capture: true },
  );
  ctx.onInvalidated(() => {
    hooks = null;
    resetFile();
  });
}
