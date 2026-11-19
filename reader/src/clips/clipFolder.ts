import { clipNames, writeClipFile, type ClipDirectory } from './clipStore';

/**
 * The daily copy to the backup folder (docs/pc-reader.md 6.2) also carries the clips: a `clips` folder inside it, one
 * file per clip under the same hashed name, so a restore finds a line's clip by hashing its key again. A clip is
 * copied once; the folder keeps one whose line was deleted (it is a backup: nothing there is taken away).
 */
export const FOLDER_CLIPS = 'clips';

/** The clips `to` lacks are copied from `from`. Answers how many. */
export async function copyNewClips(from: ClipDirectory, to: ClipDirectory): Promise<number> {
  const have = new Set(await clipNames(to));
  let copied = 0;
  for (const name of await clipNames(from)) {
    if (have.has(name)) continue;
    const file = await (await from.getFileHandle(name)).getFile();
    await writeClipFile(to, name, new Uint8Array(await file.arrayBuffer()));
    copied += 1;
  }
  return copied;
}
