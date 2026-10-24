import type { Word, WordRow } from '@/types/kanji';
import type { ImportRow } from '@/utils/wordImport';

import { getDatabase } from './database';
import { addMyWords } from './myWords';
import { createCustomList, toWord } from './queries';
import { runInTransactionAsync } from './transaction';

export interface ImportMatch {
  row: ImportRow;
  /** The dictionary word, or null when nothing matches. */
  word: Word | null;
  /** Shown under another spelling than the export's (彼処 -> あそこ), or picked among several entries. */
  check: boolean;
}

interface CandidateRow extends WordRow {
  form: string;
}

/**
 * Finds the dictionary word for each exported row, through `word_forms` (every spelling and reading of each
 * entry): an entry that has the row's spelling and one of its readings. Among several, the one spelled as
 * in the export wins, then common words, then the more frequent.
 */
export async function matchImportRows(rows: readonly ImportRow[]): Promise<ImportMatch[]> {
  const forms = [...new Set(rows.flatMap((r) => [r.spelling, ...r.readings]).filter(Boolean))];
  const found = await getDatabase().getAllAsync<CandidateRow>(
    `SELECT f.form, w.* FROM word_forms f JOIN words w ON w.id = f.word_id
      WHERE f.form IN (SELECT value FROM json_each(?))`,
    JSON.stringify(forms),
  );
  const entryOf = (id: number) => Math.floor(id / 100);
  const byForm = new Map<string, CandidateRow[]>();
  for (const row of found) byForm.set(row.form, [...(byForm.get(row.form) ?? []), row]);

  return rows.map((row) => {
    const readingEntries = new Set(row.readings.flatMap((r) => byForm.get(r) ?? []).map((w) => entryOf(w.id)));
    const candidates = row.spelling
      ? (byForm.get(row.spelling) ?? []).filter((w) => readingEntries.size === 0 || readingEntries.has(entryOf(w.id)))
      : row.readings.flatMap((r) => byForm.get(r) ?? []);
    if (candidates.length === 0) return { row, word: null, check: false };
    const target = row.spelling || row.readings[0];
    const best = [...candidates].sort(
      (a, b) =>
        Number(b.word === target) - Number(a.word === target) ||
        (b.common ?? 1) - (a.common ?? 1) ||
        a.rank - b.rank ||
        b.usage - a.usage ||
        a.id - b.id,
    )[0];
    const entries = new Set(candidates.map((w) => entryOf(w.id)));
    return { row, word: toWord(best), check: best.word !== target || entries.size > 1 };
  });
}

/**
 * Puts the matched words in a list (created if no list has that name) in the export's order, and into My
 * words if asked. Returns the list id and how many words were new to the list and to My words.
 */
export async function importWords(
  listName: string,
  wordIds: readonly number[],
  options: { myWords: boolean },
  now: Date = new Date(),
): Promise<{ listId: number; addedToList: number; addedToMyWords: number }> {
  const listId = await createCustomList(listName);
  const ids = [...new Set(wordIds)];
  let addedToList = 0;
  await runInTransactionAsync(getDatabase(), async (txn) => {
    // Distinct times keep the export's order, which is the list's order.
    for (const [i, wordId] of ids.entries()) {
      const { changes } = await txn.runAsync(
        `INSERT OR IGNORE INTO word_list_items (list_id, word_id, added_at)
         SELECT ?, id, ? FROM words WHERE id = ?`,
        listId,
        new Date(now.getTime() + i).toISOString(),
        wordId,
      );
      addedToList += changes;
    }
  });
  const addedToMyWords = options.myWords ? await addMyWords(ids, now) : 0;
  return { listId, addedToList, addedToMyWords };
}
