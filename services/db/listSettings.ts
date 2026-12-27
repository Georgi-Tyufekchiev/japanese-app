import { mapSettingListRefs, renamedRef } from '@/utils/listRefs';

import type { Database } from './dbTypes';
import { writeSettingObjectIn } from './settings';

/** The settings areas that may point at a list by name (`mapSettingListRefs`, utils/listRefs.ts). */
const LIST_SETTING_KEYS = ['writing', 'ui', 'drills', 'mix', 'flashcards', 'grammar'] as const;

/**
 * After a list was renamed `from` -> `to`: every setting that names it takes the new name (writing's and the kanji of
 * the day's source, Practice's and the mixed review's lists, the lists first, the lesson lists). Read in one
 * statement; only the areas that changed are written (each write is newer, so a sync carries the new name). Inside the
 * rename's transaction.
 */
export async function renameListInSettings(db: Database, from: string, to: string): Promise<void> {
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    `SELECT key, value FROM settings WHERE key IN (${LIST_SETTING_KEYS.map(() => '?').join(', ')})`,
    ...LIST_SETTING_KEYS,
  );
  for (const row of rows) {
    let value: unknown;
    try {
      value = JSON.parse(row.value);
    } catch {
      continue; // An unreadable area reads as the defaults: nothing names the list there.
    }
    // Written only when it named the list (an old id-shaped setting is left as it is).
    let named = false;
    const changed = mapSettingListRefs({ [row.key]: value }, (ref) => {
      const next = renamedRef(ref, from, to);
      if (next !== ref) named = true;
      return next;
    });
    if (named && changed[row.key]) await writeSettingObjectIn(db, row.key, changed[row.key] as object);
  }
}
