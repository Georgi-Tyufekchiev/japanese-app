import { Alert } from 'react-native';

import { deleteSavedLine } from '@/services/db';
import type { SavedLine } from '@/utils/savedLines';

/** "猫", "猫 and 月", "猫, 月 and 道". */
const named = (words: readonly string[]): string => `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

/**
 * Asks, then deletes a listed line: the list's long press and the line page's Delete. The entry is what the learner
 * sees, so all its records go (`groupSavedLines`), each with its tombstone; with several words, the question names them.
 */
export function confirmDeleteSavedLine(records: readonly SavedLine[], words: readonly string[], onDeleted: () => void) {
  const all = words.length > 1 ? `\n\nSaved for ${named(words)}. It is deleted for all of them.` : '';
  Alert.alert('Delete this saved line?', `${records[0].text}${all}`, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete',
      style: 'destructive',
      onPress: () => {
        (async () => {
          for (const record of records) await deleteSavedLine(record.key);
          onDeleted();
        })().catch((e: unknown) => Alert.alert('Could not delete', e instanceof Error ? e.message : String(e)));
      },
    },
  ]);
}
