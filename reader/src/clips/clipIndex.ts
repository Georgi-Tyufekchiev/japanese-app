import { clipFileName, clipNames, deleteClip, openClipDirectory, pruneClips } from './clipStore';

/**
 * Which saved lines have a clip, for Study's lists: the directory is listed once and every row asks that list, not the
 * file system (a list can hold a thousand lines). `forgetClipIndex()` after anything that changes the clips.
 */
let names: Promise<Set<string>> | null = null;

function listed(): Promise<Set<string>> {
  names ??= openClipDirectory()
    .then(async (dir) => new Set(await clipNames(dir)))
    .catch(() => new Set<string>());
  return names;
}

export const forgetClipIndex = (): void => {
  names = null;
};

export async function hasClipFor(key: string): Promise<boolean> {
  return (await listed()).has(clipFileName(key));
}

/** A saved line was deleted here: its clip goes too. */
export async function deleteClipFor(key: string): Promise<void> {
  try {
    await deleteClip(await openClipDirectory(), key);
  } catch {
    // No clips folder: nothing to delete.
  }
  forgetClipIndex();
}

/** The clips of lines that are gone (a sync deleted them) are removed; the saved lines given are every one there is. */
export async function pruneClipsFor(savedKeys: Iterable<string>): Promise<void> {
  try {
    if ((await pruneClips(await openClipDirectory(), savedKeys, Date.now())) > 0) forgetClipIndex();
  } catch {
    // Nothing to prune.
  }
}
