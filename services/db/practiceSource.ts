import type { PracticeSource } from '@/types/review';

import { getDatabase } from './connection';

/**
 * Where practice draws from (docs/practice.md 3.1): the SQL scope each data function adds for a source. List ids are
 * checked integers (`isPracticeSource`), so they go into the SQL as numbers.
 */

/** The source's list ids as an SQL list, e.g. `(3, 7)`; `(NULL)` when there are none (matches nothing). */
function listIdsSql(listIds: readonly number[]): string {
  const ids = listIds.filter((id) => Number.isInteger(id));
  return ids.length > 0 ? `(${ids.join(', ')})` : '(NULL)';
}

/**
 * SQL condition on a word id expression: the word belongs to the source. `started` adds nothing here: its words are
 * the started-kanji pool, whose own rules (every kanji started, common words without rare readings) the drills apply.
 */
export function sourceWordsSql(source: PracticeSource, wordId: string): string {
  switch (source.kind) {
    case 'mine':
      return `${wordId} IN (SELECT word_id FROM my_words)`;
    case 'lists':
      return `${wordId} IN (SELECT word_id FROM word_list_items WHERE list_id IN ${listIdsSql(source.listIds)})`;
    default:
      return '1';
  }
}

/**
 * SQL condition on a kanji id expression: the kanji's card belongs to the source. Started kanji: every kanji card
 * (only started kanji get one); My words: none; lists: the lists' kanji.
 */
export function sourceKanjiSql(source: PracticeSource, kanjiId: string): string {
  switch (source.kind) {
    case 'mine':
      return '0';
    case 'lists':
      return `${kanjiId} IN (SELECT kanji_id FROM kanji_list_items WHERE list_id IN ${listIdsSql(source.listIds)})`;
    default:
      return '1';
  }
}

/** Whether a source is one of the learner's own word collections (My words, lists): less common words may come in. */
export const isOwnSource = (source: PracticeSource): boolean => source.kind !== 'started';

/**
 * The source as it can be used now: lists that were deleted or have no words left are dropped (each list once, in
 * order); with no list left, My words.
 */
export async function usablePracticeSource(source: PracticeSource): Promise<PracticeSource> {
  if (source.kind !== 'lists') return source;
  const rows = await getDatabase().getAllAsync<{ list_id: number }>(
    `SELECT DISTINCT i.list_id FROM word_list_items i JOIN custom_lists l ON l.id = i.list_id
      WHERE i.list_id IN ${listIdsSql(source.listIds)}`,
  );
  const withWords = new Set(rows.map((row) => row.list_id));
  const listIds = [...new Set(source.listIds)].filter((id) => withWords.has(id));
  return listIds.length > 0 ? { kind: 'lists', listIds } : { kind: 'mine' };
}
