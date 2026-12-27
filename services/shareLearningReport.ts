import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { buildLearningReport } from './learningReport';

/** Build the recent learning summary locally and open the native share sheet with a JSON file. */
export async function shareLearningReport(now: Date = new Date()): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }

  const report = await buildLearningReport(now);
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  const file = new File(Paths.cache, `kanjiapp-learning-report-${stamp}.json`);
  try {
    file.create({ overwrite: true });
    await file.write(JSON.stringify(report, null, 2));
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      UTI: 'public.json',
      dialogTitle: 'Share learning report',
    });
  } finally {
    // Both native implementations resolve after the share UI is dismissed, so the cache file is no longer needed.
    try {
      file.delete();
    } catch {
      // Cleanup must not hide a write or share error.
    }
  }
}
