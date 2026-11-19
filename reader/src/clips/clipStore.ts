import { fnv1a } from '@/utils/savedLines';

/**
 * Audio clips of saved lines (docs/pc-reader.md 4.7): one file per saved line in the extension's Origin Private File
 * System, `clips/<name>.webm`. On this PC only: never in the KanjiApp backup, the link or a sync; the daily backup
 * folder gets a copy (`clipFolder.ts`). The file's name is a hash of the line's `savedLineKey` (a key can hold
 * characters and a length a file name cannot), so a restore can find a line's clip by hashing its key again.
 */
export const CLIPS_DIR = 'clips';
export const CLIP_MIME = 'audio/webm';
const EXTENSION = '.webm';

/** A clip file. */
export interface ClipFile {
  lastModified: number;
  size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** The part of a directory handle used, so a test can pass a fake one. */
export interface ClipDirectory {
  values(): AsyncIterable<{ kind: string; name: string }>;
  getFileHandle(
    name: string,
    options?: { create?: boolean },
  ): Promise<{ getFile(): Promise<ClipFile>; createWritable(): Promise<{ write(data: Uint8Array): Promise<void>; close(): Promise<void> }> }>;
  removeEntry(name: string): Promise<void>;
}

/** 16 hex digits and `.webm`: two 32-bit hashes of the key (a collision among a few thousand lines is out of reach). */
export const clipFileName = (key: string): string => `${fnv1a(key)}${fnv1a(`clip|${key}`)}${EXTENSION}`;

/** Whether a name is one of ours (only these are ever listed, pruned or copied). */
export const isClipFileName = (name: string): boolean => /^[0-9a-f]{16}\.webm$/.test(name);

/** The clips directory, made when missing. */
export async function openClipDirectory(): Promise<ClipDirectory> {
  const root = await navigator.storage.getDirectory();
  return (await root.getDirectoryHandle(CLIPS_DIR, { create: true })) as unknown as ClipDirectory;
}

/** WebM starts with the EBML header; anything else is not a clip. */
export const isWebm = (bytes: Uint8Array): boolean => bytes.length > 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;

/** Writes a clip file by its name. A writable stream replaces the file only when it is closed: a failure half-way leaves no half clip. */
export async function writeClipFile(dir: ClipDirectory, name: string, bytes: Uint8Array): Promise<void> {
  const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await writable.write(bytes);
  await writable.close();
}

export const writeClip = (dir: ClipDirectory, key: string, bytes: Uint8Array): Promise<void> => writeClipFile(dir, clipFileName(key), bytes);

/** The clip's bytes, or null when the line has none. */
export async function readClip(dir: ClipDirectory, key: string): Promise<Uint8Array | null> {
  try {
    const file = await (await dir.getFileHandle(clipFileName(key))).getFile();
    return new Uint8Array(await file.arrayBuffer());
  } catch {
    return null;
  }
}

export async function hasClip(dir: ClipDirectory, key: string): Promise<boolean> {
  try {
    await dir.getFileHandle(clipFileName(key));
    return true;
  } catch {
    return false;
  }
}

export async function deleteClip(dir: ClipDirectory, key: string): Promise<void> {
  try {
    await dir.removeEntry(clipFileName(key));
  } catch {
    // None to delete.
  }
}

/** Every clip file's name. */
export async function clipNames(dir: ClipDirectory): Promise<string[]> {
  const names: string[] = [];
  for await (const entry of dir.values()) if (entry.kind === 'file' && isClipFileName(entry.name)) names.push(entry.name);
  return names;
}

/**
 * Deletes the clips whose line is gone (deleted here or by a sync from the phone). A clip younger than `graceMs` stays:
 * its line may have been saved a moment ago on another page. Answers how many went.
 */
export async function pruneClips(dir: ClipDirectory, savedKeys: Iterable<string>, now: number, graceMs = 3_600_000): Promise<number> {
  const keep = new Set([...savedKeys].map(clipFileName));
  let pruned = 0;
  for (const name of await clipNames(dir)) {
    if (keep.has(name)) continue;
    try {
      const file = await (await dir.getFileHandle(name)).getFile();
      if (now - file.lastModified < graceMs) continue;
      await dir.removeEntry(name);
      pruned += 1;
    } catch {
      // Gone already.
    }
  }
  return pruned;
}
