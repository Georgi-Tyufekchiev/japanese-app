import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';

import type { ShowToast } from './useToast';

/** Puts a word or a line on the clipboard and says so in the screen's toast. */
export async function copyText(text: string, showToast: ShowToast): Promise<void> {
  try {
    await Clipboard.setStringAsync(text);
  } catch {
    showToast('Could not copy');
    return;
  }
  void Haptics.selectionAsync().catch(() => undefined);
  showToast('Copied');
}
