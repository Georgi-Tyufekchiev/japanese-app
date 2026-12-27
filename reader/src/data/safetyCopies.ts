import { createBackup } from '@/services/db/backup';
import { dailyCopyDue, safetyCopiesToPrune, safetyCopyName, sortSafetyCopies, type SafetyReason } from '@/utils/safetyCopies';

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
  const snapshot = await createBackup();
  const dir = await folder();
  const file = await dir.getFileHandle(safetyCopyName(now, reason), { create: true });
  const writable = await file.createWritable();
  await writable.write(JSON.stringify(snapshot));
  await writable.close();
  if ((await file.getFile()).size === 0) {
    await dir.removeEntry(safetyCopyName(now, reason));
    throw new Error('Safety copy write was empty.');
  }
  for (const name of safetyCopiesToPrune(await names(dir))) await dir.removeEntry(name);
}

/** Today's copy, if none was made in the last 20 hours. Never throws. */
export async function saveDailySafetyCopy(now: Date = new Date()): Promise<void> {
  try {
    const dir = await folder();
    const allNames = await names(dir);
    const dailyNames = sortSafetyCopies(allNames).filter((copy) => copy.reason === 'daily').map((copy) => copy.name);
    let hasFreshReadableCopy = false;
    for (const name of dailyNames) {
      if (dailyCopyDue([name], now)) break;
      const file = await (await dir.getFileHandle(name)).getFile();
      if (file.size === 0) continue;
      try { JSON.parse(await file.text()); hasFreshReadableCopy = true; break; } catch { /* try another recent copy */ }
    }
    if (!hasFreshReadableCopy) await saveSafetyCopy('daily', now);
  } catch {
    // A missing safety copy must never get in the way of studying.
  }
}
