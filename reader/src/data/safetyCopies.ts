import { createUserDataSnapshot } from '@/services/db/backup';
import { dailyCopyDue, safetyCopiesToPrune, safetyCopyName, type SafetyReason } from '@/utils/safetyCopies';

/**
 * Safety copies on the PC (docs/pc-reader.md 6.2): the whole user data, saved before a merge is applied and once a
 * day, as files in the extension's Origin Private File System, apart from the database worker's own directory.
 * Naming and pruning are KanjiApp's (utils/safetyCopies.ts).
 */

const FOLDER = 'safety-copies';

async function folder(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(FOLDER, { create: true });
}

async function names(dir: FileSystemDirectoryHandle): Promise<string[]> {
  const found: string[] = [];
  for await (const [name, handle] of dir.entries()) if (handle.kind === 'file') found.push(name);
  return found;
}

/** Saves a copy of all user data now, then deletes the oldest beyond what is kept. */
export async function saveSafetyCopy(reason: SafetyReason, now: Date = new Date()): Promise<void> {
  const snapshot = await createUserDataSnapshot();
  const dir = await folder();
  const file = await dir.getFileHandle(safetyCopyName(now, reason), { create: true });
  const writable = await file.createWritable();
  await writable.write(JSON.stringify(snapshot));
  await writable.close();
  for (const name of safetyCopiesToPrune(await names(dir))) await dir.removeEntry(name);
}

/** Today's copy, if none was made in the last 20 hours. Never throws. */
export async function saveDailySafetyCopy(now: Date = new Date()): Promise<void> {
  try {
    if (dailyCopyDue(await names(await folder()), now)) await saveSafetyCopy('daily', now);
  } catch {
    // A missing safety copy must never get in the way of studying.
  }
}
