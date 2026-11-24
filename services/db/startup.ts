import type { SQLiteDatabase } from 'expo-sqlite';

import { openKanjiDatabaseAsync } from './database';
import { getLastBackupAt } from './deviceState';
import { rebuildFlashcardMemory } from './flashcards';
import { applyMemoryRuleOnce } from './memoryRule';
import { addListWordsToMyWordsOnce } from './myWords';
import { normalizeTimestampsOnce } from './timestamps';
import { pruneTombstones } from './tombstonePruning';
import { rebuildWritingMemory } from './writing';

/**
 * Opens the databases, then gives cards and kanji from before FSRS their memory from their review history
 * (once; never blocks opening). Lives apart from database.ts so that module imports no feature code.
 */
export async function openAndPrepareDatabaseAsync(): Promise<SQLiteDatabase> {
  const db = await openKanjiDatabaseAsync();
  // Once per device: review and card times in the one shape the daily rules' ranges need.
  await normalizeTimestampsOnce().catch(() => undefined);
  await rebuildFlashcardMemory().catch(() => undefined);
  await rebuildWritingMemory().catch(() => undefined);
  // Once per device after a scheduling rule changes: every card replayed under the new rule.
  await applyMemoryRuleOnce().catch(() => undefined);
  // Once per device: words already in a list join My words, as words put in a list now do.
  await addListWordsToMyWordsOnce().catch(() => undefined);
  // Once: the last backup's date moves out of the synced ui settings into device_state, before anything writes them.
  await getLastBackupAt().catch(() => undefined);
  // Deletions older than a year are forgotten (docs/sync.md, "Deletions"); a sync prunes too.
  await pruneTombstones().catch(() => undefined);
  return db;
}
