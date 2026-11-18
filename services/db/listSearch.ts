import type { KanjiSummary, KanjiSummaryRow, Word, WordRow } from '@/types/kanji';

import { getDatabase } from './connection';
import { KANJI_WITH_PROGRESS, SUMMARY_COLUMNS, toKanjiSummary, toWord } from './queries';
import { escapeLike, ftsLiteralMatch, ftsPrefixMatch, parseSearchQuery } from './search';
import { knowledgeSql } from './wordStates';

/**
 * "Is it in one of my lists?": finds the words and kanji the learner has put in a list (or in My words)
 * that match a search, with the lists each is in. Less common words count, since lists and My words can
 * hold them.
 */

/** A list a word or kanji is in. */
export interface ListMembership {
  id: number;
  name: string;
}

export interface ListedWord {
  word: Word;
  /** The custom lists that hold it, by name. */
  lists: ListMembership[];
  /** In My words (the `my_words` table: the words with a card in the `mine` deck). */
  inMyWords: boolean;
}

export interface ListedKanji {
  kanji: KanjiSummary;
  lists: ListMembership[];
}

export interface ListSearchResults {
  words: ListedWord[];
  kanji: ListedKanji[];
}

const DEFAULT_LIMIT = 60;

/** Words that are in a list or in My words. */
const LISTED_WORD = 'w.id IN (SELECT word_id FROM word_list_items UNION SELECT word_id FROM my_words)';

/** Memberships of the given ids, by list name. */
async function listsOf(table: 'word_list_items' | 'kanji_list_items', column: 'word_id' | 'kanji_id', ids: number[]) {
  const byItem = new Map<number, ListMembership[]>();
  if (ids.length === 0) return byItem;
  const rows = await getDatabase().getAllAsync<{
    item_id: number;
    id: number;
    name: string;
  }>(
    `SELECT i.${column} AS item_id, l.id, l.name
       FROM ${table} i JOIN custom_lists l ON l.id = i.list_id
      WHERE i.${column} IN (SELECT value FROM json_each(?))
      ORDER BY l.name COLLATE NOCASE, l.id`,
    JSON.stringify(ids),
  );
  for (const row of rows) byItem.set(row.item_id, [...(byItem.get(row.item_id) ?? []), { id: row.id, name: row.name }]);
  return byItem;
}

async function findWords(query: string, limit: number): Promise<ListedWord[]> {
  const { kanji, readingTokens, meaningTokens } = parseSearchQuery(query);
  const alternatives: { sql: string; params: string[] }[] = [];
  if (kanji.length > 0) {
    // Any spelling of the entry: a list may hold 食べる while the search says 喰べる.
    alternatives.push({
      sql: `EXISTS (SELECT 1 FROM words s
                     WHERE s.id >= (w.id / 100) * 100 AND s.id < (w.id / 100) * 100 + 100
                       AND s.word LIKE ? ESCAPE '\\')`,
      params: [`%${escapeLike(query)}%`],
    });
  } else {
    for (const [columns, tokens] of [
      [['reading'], readingTokens],
      [['meanings'], meaningTokens],
    ] as const) {
      const match = ftsPrefixMatch([...columns], [...tokens]);
      if (match)
        alternatives.push({
          sql: 'w.id IN (SELECT rowid FROM words_fts WHERE words_fts MATCH ?)',
          params: [match],
        });
    }
  }
  if (alternatives.length === 0) return [];

  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT w.*, ${knowledgeSql('w.id')} AS knowledge
       FROM words w
      WHERE ${LISTED_WORD} AND (${alternatives.map((a) => a.sql).join(' OR ')})
      ORDER BY w.rank, w.id
      LIMIT ?`,
    ...alternatives.flatMap((a) => a.params),
    limit,
  );
  const ids = rows.map((row) => row.id);
  const [lists, mine] = await Promise.all([
    listsOf('word_list_items', 'word_id', ids),
    ids.length === 0
      ? []
      : getDatabase().getAllAsync<{ word_id: number }>(
          'SELECT word_id FROM my_words WHERE word_id IN (SELECT value FROM json_each(?))',
          JSON.stringify(ids),
        ),
  ]);
  const mineIds = new Set(mine.map((row) => row.word_id));
  return rows.map((row) => ({
    word: toWord(row),
    lists: lists.get(row.id) ?? [],
    inMyWords: mineIds.has(row.id),
  }));
}

async function findKanji(query: string, limit: number): Promise<ListedKanji[]> {
  const { kanji, readingTokens, meaningTokens } = parseSearchQuery(query);
  const matches = [
    ftsLiteralMatch(kanji),
    ftsPrefixMatch(['meanings'], meaningTokens),
    ftsPrefixMatch(['onyomi', 'kunyomi'], readingTokens),
  ].filter((match): match is string => match !== null);
  if (matches.length === 0) return [];

  const rows = await getDatabase().getAllAsync<KanjiSummaryRow>(
    `SELECT ${SUMMARY_COLUMNS}
       FROM ${KANJI_WITH_PROGRESS}
      WHERE k.id IN (SELECT kanji_id FROM kanji_list_items)
        AND (${matches.map(() => 'k.id IN (SELECT rowid FROM kanji_fts WHERE kanji_fts MATCH ?)').join(' OR ')})
      ORDER BY k.frequency IS NULL, k.frequency, k.id
      LIMIT ?`,
    ...matches,
    limit,
  );
  const lists = await listsOf(
    'kanji_list_items',
    'kanji_id',
    rows.map((row) => row.id),
  );
  return rows.map((row) => ({
    kanji: toKanjiSummary(row),
    lists: lists.get(row.id) ?? [],
  }));
}

/**
 * The words and kanji in the learner's lists or My words that match `query` (kanji, kana, romaji or
 * English, as the Words and Kanji tabs search), each with the lists that hold it. Empty for an empty query.
 */
export async function findInLists(query: string, limit = DEFAULT_LIMIT): Promise<ListSearchResults> {
  const text = query.normalize('NFC').trim();
  if (!text) return { words: [], kanji: [] };
  const [words, kanji] = await Promise.all([findWords(text, limit), findKanji(text, limit)]);
  return { words, kanji };
}
