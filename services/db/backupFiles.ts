import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { parseBackupSnapshot, restoreWouldWipe, RESTORE_REFUSED_MESSAGE, snapshotHasLearnerData, type BackupSnapshot } from './backupFormat';
import { createUserDataSnapshot, importUserDataFromJson, type ImportResult } from './backup';
import { updateUiSettings } from './settings';

/**
 * Backups as files on the phone: the iOS Share Sheet to save one, the document picker to restore one.
 * The snapshot itself (backup.ts) is shared with Onigi Reader, which saves and opens files its own way.
 */

export interface ExportResult {
  fileUri: string;
  snapshot: BackupSnapshot;
}

/** Writes the user's progress to a JSON file and opens the iOS Share Sheet (Save to Files / iCloud Drive). */
export async function exportUserDataToJson(): Promise<ExportResult> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');

  const snapshot = await createUserDataSnapshot();
  const stamp = snapshot.exportedAt.slice(0, 19).replace(/[:T]/g, '-');
  const file = new File(Paths.cache, `kanjiapp-backup-${stamp}.json`);
  file.create({ overwrite: true });
  await file.write(JSON.stringify(snapshot, null, 2));

  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Save KanjiApp backup',
  });
  await updateUiSettings({ lastBackupAt: snapshot.exportedAt });
  return { fileUri: file.uri, snapshot };
}

export class RestoreRefusedError extends Error {
  constructor() {
    super(RESTORE_REFUSED_MESSAGE);
  }
}

/**
 * Opens the iOS document picker and restores the chosen backup. Returns null if the user cancels.
 * `beforeApply` runs once the file is picked, parsed and accepted, right before it replaces the data (the caller takes
 * its safety copy there): a cancelled or refused restore leaves no copy, and a real one always has one first.
 */
export async function pickAndImportBackup({ beforeApply }: { beforeApply?: () => Promise<void> } = {}): Promise<ImportResult | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json'] });
  if (picked.canceled) return null;
  const text = await picked.result.text();
  // The local snapshot is only needed when the incoming file holds no learner data.
  const incoming = parseBackupSnapshot(text);
  if (!snapshotHasLearnerData(incoming) && restoreWouldWipe(incoming, await createUserDataSnapshot())) {
    throw new RestoreRefusedError();
  }
  await beforeApply?.();
  return importUserDataFromJson(text);
}
