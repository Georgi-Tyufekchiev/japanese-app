import type { Word, WordRow } from '@/types/kanji';
import { savedLineKey, type SavedLine, type SavedLineSource } from '@/utils/savedLines';

import { getDatabase } from './connection';
import { toWord } from './queries';
import { recordDeletion } from './tombstones';
import { knowledgeSql } from './wordStates';

/** Saved lines (docs/pc-reader.md 5.2): lines from videos kept with a word, saved in Onigi Reader. */
interface SavedLineRow {
  key: string;
  text: string;
  translation: string;
  translation_by: string | null;
  card: string | null;
  word_id: number | null;
  source_kind: SavedLineSource;
  source_ref: string;
  source_title: string;
  start_ms: number | null;
  end_ms: number | null;
  created_at: string;
  updated_at: string;
}

export const toSavedLine = (r: SavedLineRow): SavedLine => ({
  key: r.key,
  text: r.text,
  translation: r.translation,
  translationBy: r.translation_by,
  card: r.card,
  wordId: r.word_id,
  sourceKind: r.source_kind,
  sourceRef: r.source_ref,
  sourceTitle: r.source_title,
  startMs: r.start_ms,
  endMs: r.end_ms,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const COLUMNS = 'key, text, translation, translation_by, card, word_id, source_kind, source_ref, source_title, start_ms, end_ms, created_at, updated_at';

export type NewSavedLine = Omit<SavedLine, 'key' | 'createdAt' | 'updatedAt'>;

/** Saves a line (again: its translation and card are updated, it keeps when it was first saved). */
export async function saveLine(line: NewSavedLine, now: Date = new Date()): Promise<SavedLine> {
  const at = now.toISOString();
  const key = savedLineKey(line);
  const db = getDatabase();
  await db.runAsync(
    `INSERT INTO mined_sentences (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET translation = excluded.translation, translation_by = excluded.translation_by, card = COALESCE(excluded.card, card),
       source_title = excluded.source_title, end_ms = excluded.end_ms, updated_at = excluded.updated_at`,
    key,
    line.text,
    line.translation,
    line.translationBy ?? null,
    line.card,
    line.wordId,
    line.sourceKind,
    line.sourceRef,
    line.sourceTitle,
    line.startMs,
    line.endMs,
    at,
    at,
  );
  const row = await db.getFirstAsync<SavedLineRow>(`SELECT ${COLUMNS} FROM mined_sentences WHERE key = ?`, key);
  return toSavedLine(row!);
}

/** Saved lines, newest first: all of them, or those saved for one word. */
export async function getSavedLines(options: { wordId?: number; limit?: number } = {}): Promise<SavedLine[]> {
  const where = options.wordId === undefined ? '' : 'WHERE word_id = ?';
  const params = options.wordId === undefined ? [] : [options.wordId];
  const rows = await getDatabase().getAllAsync<SavedLineRow>(
    `SELECT ${COLUMNS} FROM mined_sentences ${where} ORDER BY created_at DESC, key LIMIT ?`,
    ...params,
    options.limit ?? -1,
  );
  return rows.map(toSavedLine);
}

/** One saved line by its key, or null when it is gone (deleted here or by a sync). */
export async function getSavedLine(key: string): Promise<SavedLine | null> {
  const row = await getDatabase().getFirstAsync<SavedLineRow>(`SELECT ${COLUMNS} FROM mined_sentences WHERE key = ?`, key);
  return row ? toSavedLine(row) : null;
}

/** The words lines were saved for, by id (Words → Saved lines shows each line's word). */
export async function getSavedLineWords(): Promise<Map<number, Word>> {
  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT w.*, ${knowledgeSql('w.id')} AS knowledge
       FROM words w
      WHERE w.id IN (SELECT word_id FROM mined_sentences WHERE word_id IS NOT NULL)`,
  );
  return new Map(rows.map((row) => [row.id, toWord(row)]));
}

export async function countSavedLines(): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM mined_sentences');
  return row?.count ?? 0;
}

/** Lines saved at or after `since` (an ISO time): Today's "N new this week". */
export async function countSavedLinesSince(since: string): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM mined_sentences WHERE created_at >= ?',
    since,
  );
  return row?.count ?? 0;
}

/** Deletes a saved line, with a tombstone so a sync doesn't bring it back. */
export async function deleteSavedLine(key: string): Promise<void> {
  const db = getDatabase();
  const { changes } = await db.runAsync('DELETE FROM mined_sentences WHERE key = ?', key);
  if (changes > 0) await recordDeletion(db, 'savedLine', key);
}
