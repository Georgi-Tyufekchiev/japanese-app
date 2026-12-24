import { Alert } from 'react-native';

import { deleteSavedLine } from '@/services/db';
import type { SavedLine } from '@/utils/savedLines';

/** Asks, then deletes a saved line: the list's long press and the line page's Delete. */
export function confirmDeleteSavedLine(line: SavedLine, onDeleted: () => void) {
  Alert.alert('Delete this saved line?', line.text, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete',
      style: 'destructive',
      onPress: () => {
        deleteSavedLine(line.key)
          .then(onDeleted)
          .catch((e: unknown) => Alert.alert('Could not delete', e instanceof Error ? e.message : String(e)));
      },
    },
  ]);
}
