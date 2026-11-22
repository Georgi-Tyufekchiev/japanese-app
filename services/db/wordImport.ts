import type { Word, WordRow } from '@/types/kanji';
import { usuallyKana } from '@/utils/grammarNotes';
import { IMPORT_KINDS, wordKind, type ImportKind, type ImportRow } from '@/utils/wordImport';

import { getDatabase } from './connection';
import { addMyWordsIn } from './myWords';
import { createCustomList, toWord } from './queries';
import { runInTransactionAsync } from './transaction';

export interface ImportMatch {
  row: ImportRow;
  /** The dictionary word, or null when nothing matches. */
  word: Word | null;
  /** Shown under another spelling than the export's (彼処 -> あそこ), or picked among several entries. */
  check: boolean;
  /** The list it goes into when an import is split: the file's fourth column, else the word's kind. */
  kind: ImportKind;
}

interface CandidateRow extends WordRow {
  form: string;
}

/**
 * Finds the dictionary word for each exported row, through `word_forms` (every spelling and reading of each
 * entry): an entry that has the row's spelling and one of its readings. Among several, the one spelled as
 * in the export wins, then common words, then the more frequent.
 *
 * A row in kana only (no spelling) says nothing of the kanji, so any entry read that way would do (よく is also
 * 翼's reading): the entry with more of the row's readings wins (くらい／ぐらい), then one written in that kana
 * (a kana word, or marked usually kana) that is also common, then common words, then kana ones, then usage.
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
      : [...new Map(row.readings.flatMap((r) => byForm.get(r) ?? []).map((w) => [w.id, w])).values()];
    if (candidates.length === 0) return { row, word: null, check: false, kind: row.kind ?? 'nouns' };
    const target = row.spelling || row.readings[0];
    const best = row.spelling
      ? [...candidates].sort(
          (a, b) =>
            Number(b.word === target) - Number(a.word === target) ||
            (b.common ?? 1) - (a.common ?? 1) ||
            a.rank - b.rank ||
            b.usage - a.usage ||
            a.id - b.id,
        )[0]
      : bestForKana(candidates, row.readings, byForm);
    const entries = new Set(candidates.map((w) => entryOf(w.id)));
    const word = toWord(best);
    return { row, word, check: best.word !== target || entries.size > 1, kind: row.kind ?? wordKind(word) };
  });
}

/** The entry a row written in kana only means: see `matchImportRows`. */
function bestForKana(
  candidates: readonly CandidateRow[],
  readings: readonly string[],
  byForm: ReadonlyMap<string, readonly CandidateRow[]>,
): CandidateRow {
  const entryOf = (id: number) => Math.floor(id / 100);
  const keyed = candidates.map((w) => {
    const entry = entryOf(w.id);
    const kana = readings.includes(w.word) || usuallyKana(toWord(w).senses);
    const common = (w.common ?? 1) === 1;
    return {
      w,
      keys: [
        readings.filter((r) => (byForm.get(r) ?? []).some((c) => entryOf(c.id) === entry)).length,
        Number(kana && common),
        Number(common),
        Number(kana),
        w.usage,
        -w.id,
      ],
    };
  });
  keyed.sort((a, b) => {
    for (let i = 0; i < a.keys.length; i++) if (a.keys[i] !== b.keys[i]) return b.keys[i] - a.keys[i];
    return 0;
  });
  return keyed[0].w;
}

/** A list's name when an import is split by kind: "MNN 1-8 · verbs". */
export function splitListName(listName: string, kind: ImportKind): string {
  return `${listName.trim()} · ${kind}`;
}

export interface ImportedList {
  listId: number;
  name: string;
  /** Words new to the list. */
  added: number;
}

/**
 * Puts the matched words in a list (created if no list has that name) in the export's order, or with
 * `split` in one list per kind ("MNN 1-8 · verbs", "· nouns" ...). The words new to a list join My words in the
 * same transaction, as every word put in a list does (`options.myWords`, from before that, is ignored). Returns the
 * lists (in kind order) and how many words were new to My words.
 */
export async function importWords(
  listName: string,
  items: readonly { wordId: number; kind: ImportKind }[],
  options: { myWords?: boolean; split: boolean },
  now: Date = new Date(),
): Promise<{ lists: ImportedList[]; addedToMyWords: number }> {
  const seen = new Set<number>();
  const unique = items.filter((item) => !seen.has(item.wordId) && seen.add(item.wordId));
  const groups = options.split
    ? IMPORT_KINDS.map((kind) => ({ name: splitListName(listName, kind), ids: unique.filter((i) => i.kind === kind) }))
    : [{ name: listName.trim(), ids: unique }];
  const lists: ImportedList[] = [];
  let addedToMyWords = 0;
  for (const group of groups.filter((g) => g.ids.length > 0)) {
    const listId = await createCustomList(group.name);
    let added = 0;
    await runInTransactionAsync(getDatabase(), async (txn) => {
      const newToList: number[] = [];
      // Distinct times keep the export's order, which is the list's order.
      for (const [i, { wordId }] of group.ids.entries()) {
        const { changes } = await txn.runAsync(
          `INSERT OR IGNORE INTO word_list_items (list_id, word_id, added_at)
           SELECT ?, id, ? FROM words WHERE id = ?`,
          listId,
          new Date(now.getTime() + i).toISOString(),
          wordId,
        );
        added += changes;
        if (changes > 0) newToList.push(wordId);
      }
      addedToMyWords += await addMyWordsIn(txn, newToList, now);
    });
    // An existing list may differ in case ("agora1-1" for "Agora1-1"): report its real name.
    const existing = await getDatabase().getFirstAsync<{ name: string }>('SELECT name FROM custom_lists WHERE id = ?', listId);
    lists.push({ listId, name: existing?.name ?? group.name, added });
  }
  return { lists, addedToMyWords };
}
