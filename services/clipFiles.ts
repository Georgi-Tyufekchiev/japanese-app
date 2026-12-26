import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { addSongClips, getClipsBySong, removeSongClip, setClipFile } from '@/services/db/songClips';
import type { ShownClip } from '@/utils/footage';
import { clipFileName, isClipFile, shownClip, type SongClip } from '@/utils/songClips';

/**
 * The learner's own videos for Reels, copied out of Photos into the app's documents folder: they play offline, iOS never
 * clears them, app updates and SideStore refreshes keep them, and nothing in Photos is touched. The row is written before
 * the file is moved in and deleted after it, so whatever is interrupted leaves a video that says it is not on the phone,
 * never a file nobody knows of.
 */

function folder(): Directory {
  const dir = new Directory(Paths.document, 'reel-videos');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

function fileOf(clip: Pick<SongClip, 'file'>): File | null {
  if (!isClipFile(clip.file)) return null;
  const file = new File(folder(), clip.file);
  return file.exists ? file : null;
}

/** Bytes; null: not on this phone. */
export const clipBytes = (clip: SongClip): number | null => fileOf(clip)?.size ?? null;

export interface PickedVideo {
  uri: string;
  name: string;
  width: number;
  height: number;
}

/**
 * One video from Photos (iOS's own picker, so the app never sees the library), made at most 1080p: that is as sharp as the
 * screen, and a 4K original would take several times the space. Null: nothing chosen.
 */
export async function pickVideo(): Promise<PickedVideo | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], videoExportPreset: ImagePicker.VideoExportPreset.HEVC_1920x1080 });
  const video = picked.canceled ? undefined : picked.assets[0];
  if (!video) return null;
  return { uri: video.uri, name: video.fileName?.replace(/\.[^.]+$/, '') || 'My video', width: Math.round(video.width), height: Math.round(video.height) };
}

/** The picker leaves the original beside the smaller copy; both are big. */
function clearPicked(): void {
  try {
    const left = new Directory(Paths.cache, 'ImagePicker');
    if (!left.exists) return;
    for (const file of left.list()) if (file instanceof File && /\.(mov|mp4|m4v)$/i.test(file.name)) file.delete();
  } catch {
    // iOS clears its caches itself when space is short
  }
}

const unique = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

async function moveIn(video: PickedVideo, name: string): Promise<void> {
  try {
    await new File(video.uri).move(new File(folder(), name));
  } finally {
    clearPicked();
  }
}

/** Puts a picked video on a song; returns the clip's id. */
export async function addOwnClip(song: Pick<SongClip, 'lrclibId' | 'songTitle'>, video: PickedVideo, now: Date = new Date()): Promise<string> {
  const id = `own-${unique()}`;
  const file = clipFileName(video.uri, unique());
  await addSongClips({ songClips: [{ id, lrclibId: song.lrclibId, songTitle: song.songTitle, name: video.name, videoId: null, file, width: video.width, height: video.height, fill: false, addedAt: now.toISOString() }] });
  try {
    await moveIn(video, file);
  } catch (error) {
    await removeSongClip(id);
    throw error;
  }
  return id;
}

/** Puts the video of a clip that is not on this phone back: the clip keeps its place and its song. */
export async function putBackClip(clip: SongClip, video: PickedVideo): Promise<void> {
  const file = clipFileName(video.uri, unique());
  await setClipFile(clip.id, { file, width: video.width, height: video.height });
  await moveIn(video, file);
}

/** Frees its space; the clip stays with its song and can be put back. */
export function dropClipFile(clip: SongClip): void {
  fileOf(clip)?.delete();
}

export async function deleteClip(clip: SongClip): Promise<void> {
  dropClipFile(clip);
  await removeSongClip(clip.id);
}

/** The clip as Reels plays it; null: its file is not on this phone. */
export const playableClip = (clip: SongClip): ShownClip | null => shownClip(clip, fileOf(clip)?.uri ?? null);

/** What Reels can play for each song of the library, by the song's row id. */
export async function loadShownClips(): Promise<Map<number, ShownClip[]>> {
  const shown = new Map<number, ShownClip[]>();
  for (const [songId, clips] of await getClipsBySong()) {
    const playable = clips.flatMap((clip) => playableClip(clip) ?? []);
    if (playable.length > 0) shown.set(songId, playable);
  }
  return shown;
}
