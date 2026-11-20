import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { storedZip } from '@/utils/storedZip';

/**
 * The speaking test's files (docs/speaking.md 3.4): results and recordings go out only through the Share Sheet, and
 * nothing stays once the screen closes (`deleteFiles`).
 */

/** Shares the results as a text file; returns its uri so the screen can delete it later. */
export async function shareResultsText(text: string, stamp: string, name = 'speaking-test'): Promise<string> {
  const file = new File(Paths.cache, `${name}-${stamp}.txt`);
  file.create({ overwrite: true });
  await file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/plain', UTI: 'public.plain-text', dialogTitle: 'Speaking test results' });
  return file.uri;
}

/** Shares the recordings (name → WAV uri) as one ZIP; returns its uri. */
export async function shareRecordings(files: readonly { name: string; uri: string }[], stamp: string): Promise<string> {
  const entries = await Promise.all(files.map(async (f) => ({ name: f.name, bytes: await new File(f.uri).bytes() })));
  const zip = new File(Paths.cache, `speaking-test-${stamp}.zip`);
  zip.create({ overwrite: true });
  await zip.write(storedZip(entries));
  await Sharing.shareAsync(zip.uri, { mimeType: 'application/zip', UTI: 'public.zip-archive', dialogTitle: 'Speaking test recordings' });
  return zip.uri;
}

/** Deletes the files the screen made (recordings, renderings, shared copies); missing ones are skipped. */
export function deleteFiles(uris: readonly string[]): void {
  for (const uri of uris) {
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // Already gone, or Caches was cleared.
    }
  }
}
