import { createUserDataSnapshot } from '@/services/db/backup';
import { parseBackupSnapshot, type BackupSnapshot } from '@/services/db/backupFormat';
import { updateUiSettings } from '@/services/db/settings';
import { mergeAndApply } from '@/services/db/syncApply';

import { saveSafetyCopy } from './safetyCopies';

/**
 * Backups as files on the PC: a download to save one, a file the learner picks to merge (docs/pc-reader.md 5.3).
 * The snapshot, the format and the merge are KanjiApp's shared code; only the files are the PC's.
 */

/** A backup this size or larger is refused before it is parsed (pc-reader.md 10.2). */
const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

/** The backup file's name, as on the phone: `kanjiapp-backup-YYYY-MM-DD-HH-MM-SS.json` (the snapshot's own time). */
export const backupFileName = (exportedAt: string): string => `kanjiapp-backup-${exportedAt.slice(0, 19).replace(/[:T]/g, '-')}.json`;

/** The backup file's text. */
export const backupFileText = (snapshot: BackupSnapshot): string => JSON.stringify(snapshot, null, 2);

/** Hands a text to the browser's download. */
export function downloadText(name: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The download reads the blob after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Saves all user data as a KanjiApp backup file, named as on the phone, through the browser's download. */
export async function downloadBackup(): Promise<void> {
  const snapshot = await createUserDataSnapshot();
  downloadText(backupFileName(snapshot.exportedAt), backupFileText(snapshot));
  await updateUiSettings({ lastBackupAt: snapshot.exportedAt });
}

export interface MergeFileResult {
  reviewsAdded: number;
  kanji: number;
  cards: number;
  lists: number;
  myWords: number;
}

/**
 * Merges a backup file (from KanjiApp, or another PC) into the data by the sync rules: never a replace, so
 * nothing on either side is lost. A safety copy is saved first, as on the phone.
 */
export async function mergeBackupFile(file: File): Promise<MergeFileResult> {
  if (file.size >= MAX_BACKUP_BYTES) throw new Error('This file is too large to be a KanjiApp backup.');
  const remote = parseBackupSnapshot(await file.text());
  const before = (await createUserDataSnapshot()).reviewLog.length;
  const merged = await mergeAndApply(remote, { beforeApply: () => saveSafetyCopy('sync') });
  return {
    reviewsAdded: merged.reviewLog.length - before,
    kanji: merged.leitner.length,
    cards: merged.srsCards.length,
    lists: merged.customLists.length,
    myWords: merged.myWords.length,
  };
}
