import { create } from 'zustand';

import { createPageContext, type OverlayContext } from '../overlay/context';
import { loadEnabled } from '../overlay/enabled';
import { loadEnglish } from '../overlay/english';
import { startKeys } from '../overlay/keys';
import { loadPanel } from '../overlay/panelState';
import { setPlayer } from '../overlay/player';
import { useOverlay } from '../overlay/store';
import { fileActive, loadMatroskaSubtitles, loadSubtitleFile, resetFile, restoreRemembered, startSubtitleFiles } from '../overlay/subtitleFile';
import { cueIndexAt } from '../subtitles/timing';
import { loadFurigana } from '../overlay/track';
import { startWatchRecorder } from '../overlay/watchRecorder';
import { startClips } from '../clips/recorder';
import { isMatroska, isMatroskaName } from '../subtitles/mkv';
import { describeFile, isVideoName, neighbour, siblingSubtitle, videosIn, VIDEO_ACCEPT, type FileDescription } from './filename';
import {
  ensureAccess,
  listFolder,
  pickFolder,
  readFolderFile,
  recentFolders,
  rememberFolder,
  type FolderHandle,
  type RememberedFolder,
} from './folders';

/**
 * The local video player (docs/pc-sources.md V3): a video file from disk, or a folder of episodes, with the same overlay,
 * transcript, keys and subtitle files as the sites. The page (`PlayerPage.tsx`) draws; this decides: what is open, the
 * next episode, the subtitle file beside it, and what to tell the learner when Chrome can't play a file.
 */

export interface OpenFolder {
  handle: FolderHandle;
  /** Every file directly in it (videos and subtitle files). */
  names: string[];
}

interface PlayerState {
  /** The video open now, or null at the start screen. */
  fileName: string | null;
  description: FileDescription | null;
  folder: OpenFolder | null;
  /** Something the learner should know about this file (a codec Chrome can't play, a folder it can't read). */
  notice: string | null;
  /** The video reached its end, so the next episode is offered. */
  ended: boolean;
  recents: RememberedFolder[];
}

export const usePlayer = create<PlayerState>(() => ({
  fileName: null,
  description: null,
  folder: null,
  notice: null,
  ended: false,
  recents: [],
}));

let videoElement: HTMLVideoElement | null = null;
let objectUrl: string | null = null;
/** The video file that is open, for the subtitles inside it. */
let videoFile: File | null = null;
/** Counts openings, so a slow folder read never lands on a video opened after it. */
let opening = 0;

export const bindVideo = (element: HTMLVideoElement | null) => {
  videoElement = element;
};

const CODEC_NOTICE =
  "Chrome can't play this file. Its video is probably HEVC (H.265), or its sound AC3 / DTS / TrueHD, which Chrome doesn't decode. Another release of the episode (H.264 video, AAC sound) or a re-encode will play.";
const NO_PICTURE_NOTICE = "Chrome plays this file's sound but can't show its picture (the video is probably HEVC / H.265). Another release (H.264) or a re-encode will show it.";

/** The overlay with no track on it: the file has no subtitles yet (drop one on the video). */
function clearTrack(): void {
  const enabled = useOverlay.getState().enabled;
  useOverlay.setState({
    status: enabled === false ? { kind: 'off' } : { kind: 'no-japanese', tracks: 0 },
    cues: [],
    lines: [],
    knowledge: {},
    index: -1,
    popup: null,
    explained: null,
    savePicker: false,
    englishTrack: false,
    englishCues: [],
    english: [],
    mined: {},
    minedNote: null,
  });
}

/**
 * The subtitle file the learner gave this episode before, else the one beside the video in its folder, else the
 * Japanese track inside the video when it is an .mkv (V9).
 */
async function loadSubtitles(video: File, folder: OpenFolder | null, mine: number): Promise<void> {
  if (useOverlay.getState().enabled !== true) return;
  await restoreRemembered();
  if (mine !== opening || fileActive()) return;
  const beside = folder ? siblingSubtitle(folder.names, video.name) : null;
  if (folder && beside) {
    try {
      const file = await readFolderFile(folder.handle, beside);
      if (mine === opening && !fileActive()) await loadSubtitleFile(file);
    } catch {
      // The file can't be read: the video plays without it.
    }
    if (mine !== opening || fileActive()) return;
  }
  try {
    // Matroska by its name and its header: a WebM has the same header and never holds Japanese text tracks worth a scan.
    const head = new Uint8Array(await video.slice(0, 4).arrayBuffer());
    if (mine === opening && isMatroskaName(video.name) && isMatroska(head)) await loadMatroskaSubtitles(video, { automatic: true });
  } catch {
    // The video can't be read for subtitles: it plays without them.
  }
}

/** Plays a video file (from a folder, or one the learner chose or dropped). */
export async function openVideo(file: File, folder: OpenFolder | null = null): Promise<void> {
  const mine = ++opening;
  if (!videoElement) return;
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = URL.createObjectURL(file);
  videoFile = file;
  resetFile();
  clearTrack();
  usePlayer.setState({ fileName: file.name, description: describeFile(file.name), folder, notice: null, ended: false });
  document.title = `${describeFile(file.name).title} · Onigi Reader`;
  videoElement.src = objectUrl;
  void videoElement.play().catch(() => undefined);
  if (folder) void rememberFolder(folder.handle, file.name).then(refreshRecents);
  await loadSubtitles(file, folder, mine);
}

async function refreshRecents(): Promise<void> {
  usePlayer.setState({ recents: await recentFolders() });
}

/** A video file chosen with the file chooser. */
export function chooseVideo(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = VIDEO_ACCEPT;
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) void openVideo(file);
  });
  input.click();
}

async function enterFolder(handle: FolderHandle, play: string | null): Promise<void> {
  if (!(await ensureAccess(handle))) {
    usePlayer.setState({ notice: `Chrome wasn't allowed to read “${handle.name}”.` });
    return;
  }
  const names = await listFolder(handle);
  const videos = videosIn(names);
  if (videos.length === 0) {
    usePlayer.setState({ notice: `There is no video file in “${handle.name}” (mp4, mkv, webm, mov).` });
    return;
  }
  const first = play && videos.includes(play) ? play : videos[0];
  await openVideo(await readFolderFile(handle, first), { handle, names });
}

/** Opens the folder chooser; the first episode plays. */
export async function chooseFolder(): Promise<void> {
  const handle = await pickFolder();
  if (handle) await enterFolder(handle, null);
}

/** A folder from an earlier visit, at the episode left off (the permission is asked again here: a click). */
export const resumeFolder = (folder: RememberedFolder) => enterFolder(folder.handle, folder.last);

/** The episode `step` from this one in the open folder, or null. */
export function neighbourOf(step: 1 | -1): string | null {
  const { fileName, folder } = usePlayer.getState();
  return fileName && folder ? neighbour(folder.names, fileName, step) : null;
}

export async function playFolderFile(name: string): Promise<void> {
  const { folder } = usePlayer.getState();
  if (!folder) return;
  try {
    await openVideo(await readFolderFile(folder.handle, name), folder);
  } catch {
    usePlayer.setState({ notice: `“${name}” can't be read any more: the folder may have changed.` });
  }
}

export async function playNeighbour(step: 1 | -1): Promise<void> {
  const name = neighbourOf(step);
  if (name) await playFolderFile(name);
}

/** The videos of the open folder in watching order, for the episode list. */
export const episodesOf = (folder: OpenFolder | null): string[] => (folder ? videosIn(folder.names) : []);

/** Dropped files: a video plays; anything else is left to the subtitle drop. */
export function acceptDroppedFile(file: File): boolean {
  if (!isVideoName(file.name)) return false;
  void openVideo(file);
  return true;
}

/**
 * Starts the page's side of the overlay: the player the keys and the transcript act on, the keys, the watch minutes and
 * the subtitle drop; reads the learner's settings first. Returns the context, which ends all of it.
 */
export async function startPlayer(): Promise<OverlayContext & { dispose(): void }> {
  const ctx = createPageContext();
  await Promise.all([loadEnabled(), loadFurigana(), loadPanel(), loadEnglish()]);
  clearTrack();
  void refreshRecents();
  setPlayer({
    paused: () => videoElement?.paused ?? true,
    pause: () => videoElement?.pause(),
    play: () => void videoElement?.play().catch(() => undefined),
    time: () => (videoElement?.currentTime ?? 0) * 1000,
    seek: (ms) => {
      if (videoElement) videoElement.currentTime = Math.max(0, ms) / 1000;
    },
    source: () => {
      const { fileName, description } = usePlayer.getState();
      return { site: 'file', kind: 'file', videoId: fileName, title: description?.title ?? '', show: description?.show ?? null };
    },
  });
  startKeys(ctx);
  startWatchRecorder(ctx);
  startClips(ctx, { video: () => videoElement });
  startSubtitleFiles(ctx, { video: () => videoElement, hideNative: () => undefined, restore: clearTrack, accept: acceptDroppedFile });

  // Turned off: no subtitles on the video; turned on again: the file for this episode comes back.
  const unsubscribe = useOverlay.subscribe((state, previous) => {
    if (state.enabled === previous.enabled || state.enabled === null) return;
    resetFile();
    clearTrack();
    if (state.enabled && videoFile) void loadSubtitles(videoFile, usePlayer.getState().folder, opening);
  });
  ctx.onInvalidated(unsubscribe);

  // The line on screen follows the video's clock: every frame while the tab is shown, and the video's own events keep it
  // right when frames are throttled and after a seek or a pause.
  const follow = () => {
    const { cues, index } = useOverlay.getState();
    if (!cues.length || !videoElement) return;
    const next = cueIndexAt(cues, videoElement.currentTime * 1000);
    if (next !== index) useOverlay.setState({ index: next });
  };
  let frame = 0;
  const tick = () => {
    follow();
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  ctx.onInvalidated(() => cancelAnimationFrame(frame));

  // What Chrome says about the file it was given.
  const video = videoElement;
  if (video) {
    for (const type of ['timeupdate', 'seeked', 'play', 'pause'] as const) ctx.addEventListener(video, type, follow);
    ctx.addEventListener(video, 'error', () => {
      if (!video.error) return;
      usePlayer.setState({ notice: video.error.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED || video.error.code === MediaError.MEDIA_ERR_DECODE ? CODEC_NOTICE : `Chrome couldn't play this file (${video.error.message || 'error ' + video.error.code}).` });
    });
    ctx.addEventListener(video, 'loadedmetadata', () => {
      if (video.videoWidth === 0 && video.duration > 0) usePlayer.setState({ notice: NO_PICTURE_NOTICE });
    });
    ctx.addEventListener(video, 'ended', () => usePlayer.setState({ ended: true }));
    ctx.addEventListener(video, 'play', () => usePlayer.setState({ ended: false }));
  }
  return ctx;
}
