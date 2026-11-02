import type { SQLiteDatabase } from 'expo-sqlite';

import { openKanjiDatabaseAsync } from './database';
import { rebuildFlashcardMemory } from './flashcards';
import { rebuildWritingMemory } from './writing';

/**
 * Opens the databases, then gives cards and kanji from before FSRS their memory from their review history
 * (once; never blocks opening). Lives apart from database.ts so that module imports no feature code.
 */
export async function openAndPrepareDatabaseAsync(): Promise<SQLiteDatabase> {
  const db = await openKanjiDatabaseAsync();
  await rebuildFlashcardMemory().catch(() => undefined);
  await rebuildWritingMemory().catch(() => undefined);
  return db;
}
