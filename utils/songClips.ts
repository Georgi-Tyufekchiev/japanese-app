import type { ShownClip } from './footage';

/**
 * The videos the learner put on songs for Reels (docs/songs.md 20), and how they are named and measured on the screens.
 * Pure; stored by `services/db/songClips.ts`, the files kept by `services/clipFiles.ts`.
 */

export interface SongClip {
  /** A YouTube one has the same id on every device (`youtubeClipId`), one of the learner's own a new one. */
  id: string;
  /** The song by its lyrics, not its row: a song removed and added again has its videos back. */
  lrclibId: number;
  /** "Artist · Title", for a song that is not in the library. */
  songTitle: string;
  /** What the video is called. */
  name: string;
  /** A YouTube video; null: one of the learner's own. */
  videoId: string | null;
  /** The own video's file name inside the app's folder, never a path: iOS moves the folder with every update. */
  file: string | null;
  width: number | null;
  height: number | null;
  /** An own video fills the screen instead of showing whole. */
  fill: boolean;
  addedAt: string;
}

export const youtubeClipId = (lrclibId: number, videoId: string): string => `yt:${lrclibId}:${videoId}`;

/** File names the app itself makes (`clipFileName`); a backup's other names are never opened. */
const FILE_RE = /^own-[a-z0-9-]+\.[a-z0-9]{2,4}$/;
export const isClipFile = (name: unknown): name is string => typeof name === 'string' && FILE_RE.test(name);

/** The name a picked video is kept under: `unique` tells two apart, the ending is the picked file's. */
export function clipFileName(uri: string, unique: string): string {
  const ending = /\.([A-Za-z0-9]{2,4})(?:[?#].*)?$/.exec(uri)?.[1].toLowerCase() ?? 'mp4';
  return `own-${unique.toLowerCase().replace(/[^a-z0-9]/g, '')}.${ending}`;
}

/** What Reels plays; null: its file is not on this phone (removed, or the clip came from a backup). `uri`: where the file is. */
export function shownClip(clip: SongClip, uri: string | null): ShownClip | null {
  const size = clip.width && clip.height ? { width: clip.width, height: clip.height } : undefined;
  if (clip.videoId) return { id: clip.videoId, ...(size ? { size } : {}) };
  return uri ? { id: clip.id, file: uri, ...(size ? { size } : {}), ...(clip.fill ? { fill: true as const } : {}) } : null;
}

/** "84 MB", "1.2 GB": as iPhone Storage counts them. */
export function sizeText(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  return `${Math.max(1, Math.round(bytes / 1e6))} MB`;
}

/** What a song's row says of its videos: "2 videos · 84 MB", and how many are not on this phone. `bytes`: by clip id, null when not here. */
export function clipsFact(clips: readonly SongClip[], bytes: ReadonlyMap<string, number | null>): string {
  const own = clips.filter((c) => c.videoId === null);
  const missing = own.filter((c) => (bytes.get(c.id) ?? null) === null).length;
  const total = own.reduce((sum, c) => sum + (bytes.get(c.id) ?? 0), 0);
  return [`${clips.length} ${clips.length === 1 ? 'video' : 'videos'}`, total > 0 ? sizeText(total) : null, missing > 0 ? `${missing} not on this phone` : null].filter(Boolean).join(' · ');
}
