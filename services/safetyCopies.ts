import { Directory, File, Paths } from 'expo-file-system';

import { createBackup, createUserDataSnapshot, importUserDataSnapshot, restoreSnapshotWouldWipe, type ImportResult } from '@/services/db';
import { isCompleteRestoreSnapshot, parseBackupSnapshot, restoreWouldWipe, RESTORE_REFUSED_MESSAGE } from '@/services/db/backupFormat';
import { trace } from '@/services/problemLog';
import {
  dailyCopyDue,
  safetyCopiesToPrune,
  safetyCopyName,
  sortSafetyCopies,
  type SafetyCopyName,
  type SafetyReason,
} from '@/utils/safetyCopies';

/**
 * Automatic safety copies of all user data, in the app's own documents folder (kept across app updates
 * and SideStore refreshes, lost only if the app is deleted, unlike a backup exported to Files): before a
 * sync is applied, before a restore, and once a day. Settings → Backup → Restore a safety copy.
 */

function folder(): Directory {
  const dir = new Directory(Paths.document, 'safety-copies');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

function names(): string[] {
  return folder()
    .list()
    .filter((entry): entry is File => entry instanceof File)
    .map((file) => file.name);
}

/** Saves a copy of all user data now, then deletes the oldest beyond what is kept. */
export async function saveSafetyCopy(reason: SafetyReason, now: Date = new Date()): Promise<void> {
  trace(`safety copy (${reason})`);
  const snapshot = await createBackup();
  const dir = folder();
  const name = safetyCopyName(now, reason);
  const staged = new File(dir, `${name}.tmp`);
  const file = new File(dir, name);
  staged.create({ overwrite: true });
  try {
    staged.writeSync(JSON.stringify(snapshot));
    // Verify the exact bytes before publishing the final, freshness-counted filename.
    if (!isCompleteRestoreSnapshot(parseBackupSnapshot(await staged.text()))) {
      throw new Error('Safety copy is incomplete.');
    }
    if (staged.size === null || staged.size === 0) throw new Error('Safety copy write was empty.');
    staged.move(file);
  } catch (error) {
    if (staged.exists) staged.delete();
    throw error;
  }
  for (const name of safetyCopiesToPrune(names())) {
    const old = new File(folder(), name);
    if (old.exists) old.delete();
  }
}

/** Today's copy, if none was made in the last 20 hours. Never throws. */
export async function saveDailySafetyCopy(now: Date = new Date()): Promise<void> {
  try {
    const allNames = names();
    const readable: string[] = [];
    const recentDaily = sortSafetyCopies(allNames).filter((copy) => copy.reason === 'daily');
    for (const copy of recentDaily) {
      const name = copy.name;
      if (dailyCopyDue([name], now)) break;
      try {
        const file = new File(folder(), name);
        if (file.size === null || file.size === 0) continue;
        if (!isCompleteRestoreSnapshot(parseBackupSnapshot(await file.text()))) continue;
        readable.push(name);
      } catch {
        // An unreadable final file does not count as today's recovery point.
      }
    }
    if (dailyCopyDue(readable, now)) await saveSafetyCopy('daily', now);
  } catch {
    // A missing safety copy must never get in the way of studying.
  }
}

export interface SafetyCopy extends SafetyCopyName {
  /** Bytes. */
  size: number;
}

/** The copies kept, newest first. */
export function listSafetyCopies(): SafetyCopy[] {
  return sortSafetyCopies(names()).map((copy) => ({ ...copy, size: new File(folder(), copy.name).size ?? 0 }));
}

/** Restores a safety copy; the data as it is now is saved as a copy first, so this can be undone too. */
export async function restoreSafetyCopy(name: string): Promise<ImportResult> {
  const file = new File(folder(), name);
  if (!file.exists) throw new Error('That safety copy is gone.');
  const text = await file.text();
  const incoming = parseBackupSnapshot(text);
  const local = await createUserDataSnapshot();
  if (restoreWouldWipe(incoming, local) || await restoreSnapshotWouldWipe(incoming, local)) {
    throw new Error(RESTORE_REFUSED_MESSAGE);
  }
  await saveSafetyCopy('restore');
  return importUserDataSnapshot(incoming, { expectedLocal: local });
}
