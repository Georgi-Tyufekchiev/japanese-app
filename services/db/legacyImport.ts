import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransactionAsync } from './transaction';

/**
 * Copies learner data from the Stage 1 single-file database, attached as `legacy`, into the user tables.
 * Stage 1 used sequential kanji ids; they are re-keyed by code point via unicode(literal).
 * Idempotent, in case the app is killed after this commits but before the legacy file is deleted.
 */
export async function copyLegacyProgressAsync(
  db: Pick<SQLiteDatabase, 'getFirstAsync' | 'runAsync' | 'execAsync'>,
): Promise<void> {
  const legacyTables = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM legacy.sqlite_master WHERE type = 'table' AND name = 'kanji'",
  );
  if (!legacyTables?.n) return;

  const now = new Date().toISOString();
  await runInTransactionAsync(db, async (txn) => {
    await txn.runAsync(
      `INSERT OR REPLACE INTO writing_progress (kanji_id, box, updated_at)
       SELECT unicode(literal), leitner_box, ? FROM legacy.kanji WHERE leitner_box > 1`,
      now,
    );
    await txn.execAsync(`
      INSERT OR IGNORE INTO srs_cards (kind, ref_id, interval, repetition, ease_factor, due_date, created_at)
      SELECT 'kanji', unicode(k.literal), s.interval, s.repetition, s.ease_factor,
             date(s.due_date, 'localtime'), s.due_date
        FROM legacy.srs_items s JOIN legacy.kanji k ON k.id = s.kanji_id;
      INSERT OR IGNORE INTO custom_lists (id, name, created_at)
      SELECT id, name, created_at FROM legacy.custom_lists;
    `);
    await txn.runAsync(
      `INSERT INTO custom_sentences (kanji_id, sentence_ja, sentence_en, created_at, updated_at)
       SELECT unicode(k.literal), c.sentence_ja, c.sentence_en, ?1, ?1
         FROM legacy.custom_sentences c JOIN legacy.kanji k ON k.id = c.kanji_id
        WHERE NOT EXISTS (SELECT 1 FROM custom_sentences e
                           WHERE e.kanji_id = unicode(k.literal) AND e.sentence_ja = c.sentence_ja)`,
      now,
    );
    await txn.runAsync(
      `INSERT OR IGNORE INTO kanji_list_items (list_id, kanji_id, added_at)
       SELECT i.list_id, unicode(k.literal), ?
         FROM legacy.kanji_list_items i JOIN legacy.kanji k ON k.id = i.kanji_id`,
      now,
    );
  });
}
