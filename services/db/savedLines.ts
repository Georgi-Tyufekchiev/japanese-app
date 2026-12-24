import type { Word, WordRow } from '@/types/kanji';
import { savedLineGroupId, savedLineKey, type SavedLine, type SavedLineSource } from '@/utils/savedLines';

import { getDatabase } from './connection';
import type { Database } from './dbTypes';
import { toWord } from './queries';
import { recordDeletion } from './tombstones';
import { runInTransactionAsync } from './transaction';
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

/**
 * Saves a line. Saving it again updates its translation (only when the new one has English: an empty one keeps the
 * English and its author already there) and card, and it keeps when it was first saved. `created` says whether the
 * line is new, so an Undo takes back only a line this save made.
 */
export async function saveLine(line: NewSavedLine, now: Date = new Date()): Promise<SavedLine & { created: boolean }> {
  return saveLineIn(getDatabase(), line, now);
}

/** `saveLine` inside a transaction the caller runs (a song's Save puts the word, the list and the line in one). */
export async function saveLineIn(db: Database, line: NewSavedLine, now: Date = new Date()): Promise<SavedLine & { created: boolean }> {
  const at = now.toISOString();
  const key = savedLineKey(line);
  const { changes } = await db.runAsync(
    `INSERT INTO mined_sentences (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (key) DO NOTHING`,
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
  const created = changes > 0;
  if (!created) {
    // Who wrote the English goes with it: kept together, replaced together.
    const english = line.translation.trim() !== '';
    await db.runAsync(
      `UPDATE mined_sentences
          SET translation = CASE WHEN ? THEN ? ELSE translation END,
              translation_by = CASE WHEN ? THEN ? ELSE translation_by END,
              card = COALESCE(?, card), source_title = ?, end_ms = ?, updated_at = ?
        WHERE key = ?`,
      english ? 1 : 0,
      line.translation,
      english ? 1 : 0,
      line.translationBy ?? null,
      line.card,
      line.sourceTitle,
      line.endMs,
      at,
      key,
    );
  }
  const row = await db.getFirstAsync<SavedLineRow>(`SELECT ${COLUMNS} FROM mined_sentences WHERE key = ?`, key);
  return { ...toSavedLine(row!), created };
}

/** The keys of the lines mined on their own (no word) from one video, song or text: which of its lines are saved. */
export async function getMinedLineKeys(sourceKind: SavedLineSource, sourceRef: string): Promise<string[]> {
  const rows = await getDatabase().getAllAsync<{ key: string }>(
    'SELECT key FROM mined_sentences WHERE source_kind = ? AND source_ref = ? AND word_id IS NULL',
    sourceKind,
    sourceRef,
  );
  return rows.map((r) => r.key);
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

/** The words saved from songs of these list names, with the line each was saved from, the latest save first. */
export async function getSongSavedWords(sourceTitles: readonly string[]): Promise<{ wordId: number; text: string; sourceTitle: string }[]> {
  const rows = await getDatabase().getAllAsync<{ word_id: number; text: string; source_title: string }>(
    `SELECT word_id, text, source_title FROM mined_sentences
      WHERE source_kind IN ('youtube', 'song') AND word_id IS NOT NULL AND source_title IN (SELECT value FROM json_each(?))
      ORDER BY updated_at DESC, key`,
    JSON.stringify(sourceTitles),
  );
  return rows.map((r) => ({ wordId: r.word_id, text: r.text, sourceTitle: r.source_title }));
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

/** One word with what the learner knows of it (`knowledgeSql`), for a line's page: `getSavedLineWords` for a single line. */
export async function getSavedLineWord(wordId: number): Promise<Word | null> {
  const row = await getDatabase().getFirstAsync<WordRow>(
    `SELECT w.*, ${knowledgeSql('w.id')} AS knowledge FROM words w WHERE w.id = ?`,
    wordId,
  );
  return row ? toWord(row) : null;
}

/** How many entries Words → Saved lines lists (`groupSavedLines`), not how many records there are. */
export async function countSavedLines(): Promise<number> {
  const rows = await getDatabase().getAllAsync<Pick<SavedLineRow, 'source_kind' | 'source_ref' | 'text'>>(
    'SELECT source_kind, source_ref, text FROM mined_sentences',
  );
  return new Set(rows.map((r) => savedLineGroupId({ sourceKind: r.source_kind, sourceRef: r.source_ref, text: r.text }))).size;
}

/** Deletes a saved line, with a tombstone so a sync doesn't bring it back. */
export async function deleteSavedLine(key: string): Promise<void> {
  await runInTransactionAsync(getDatabase(), async (txn) => {
    const { changes } = await txn.runAsync('DELETE FROM mined_sentences WHERE key = ?', key);
    if (changes > 0) await recordDeletion(txn, 'savedLine', key);
  });
}
