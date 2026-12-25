import { Directory, File, Paths } from 'expo-file-system';

import { createUserDataSnapshot, importUserDataFromJson, type ImportResult } from '@/services/db';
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
  const snapshot = await createUserDataSnapshot();
  const file = new File(folder(), safetyCopyName(now, reason));
  file.create({ overwrite: true });
  file.writeSync(JSON.stringify(snapshot));
  for (const name of safetyCopiesToPrune(names())) {
    const old = new File(folder(), name);
    if (old.exists) old.delete();
  }
}

/** Today's copy, if none was made in the last 20 hours. Never throws. */
export async function saveDailySafetyCopy(now: Date = new Date()): Promise<void> {
  try {
    if (dailyCopyDue(names(), now)) await saveSafetyCopy('daily', now);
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
  await saveSafetyCopy('restore');
  return importUserDataFromJson(text);
}
