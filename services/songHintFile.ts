import { File } from 'expo-file-system';

import { HintFileError, MAX_HINT_BYTES, readHintFile, type HintFile } from '@/utils/songHints';

/**
 * Opens the document picker for an Onigi Reader file (utils/songHints.ts). Null when the learner cancels. Throws
 * `HintFileError` for a file that is not taken, anything else when it cannot be read.
 */
export async function pickHintFile(): Promise<HintFile | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json'] });
  if (picked.canceled) return null;
  // Asked first: a large file is never read into memory.
  if (picked.result.size > MAX_HINT_BYTES) throw new HintFileError('too-large');
  return readHintFile(await picked.result.text());
}
