import type { PracticeSource, PriorityLists } from '@/types/review';

import { getDatabase } from './connection';
import { readSettingObject } from './settings';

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

/** The stored `priorityLists` setting, checked: `'all'` unless it is a list of names (each once). */
export function priorityListsSetting(value: unknown): PriorityLists {
  if (!Array.isArray(value)) return 'all';
  return [...new Set(value.filter((name): name is string => typeof name === 'string' && name.length > 0))];
}

/** The lists reviews take first (the `flashcards` setting `priorityLists`; writing reads it too). */
export async function getPriorityLists(): Promise<PriorityLists> {
  return priorityListsSetting((await readSettingObject('flashcards')).priorityLists);
}

/** SQL: the ids of the priority lists (names matched in any case, as sync matches them). */
function priorityListIdsSql(lists: PriorityLists): string {
  if (!Array.isArray(lists)) return 'SELECT id FROM custom_lists';
  const names = JSON.stringify(lists.map((name) => name.toLowerCase())).replace(/'/g, "''");
  return `SELECT id FROM custom_lists WHERE lower(name) IN (SELECT value FROM json_each('${names}'))`;
}

/** Whether any list is among the priority lists (a note can say "lists first" only then). */
export async function hasPriorityLists(lists: PriorityLists): Promise<boolean> {
  if (Array.isArray(lists) && lists.length === 0) return false;
  const row = await getDatabase().getFirstAsync<{ found: number }>(
    `SELECT EXISTS (${priorityListIdsSql(lists)}) AS found`,
  );
  return row?.found === 1;
}

/** SQL that is false and, unlike a bare `0`, safe in ORDER BY (where an integer names a column). */
const NEVER = '(1 = 0)';

/** SQL condition on a kanji id expression: the kanji is in one of the priority lists (reviews take these first). */
export function inPriorityKanjiSql(kanjiId: string, lists: PriorityLists): string {
  // Settings built by hand (older callers) may leave it out: every list, the default.
  if (Array.isArray(lists) && lists.length === 0) return NEVER;
  return `EXISTS (SELECT 1 FROM kanji_list_items li WHERE li.kanji_id = ${kanjiId} AND li.list_id IN (${priorityListIdsSql(lists)}))`;
}

/** SQL condition on a word id expression: the word is in one of the priority lists (reviews take these first). */
export function inPriorityWordSql(wordId: string, lists: PriorityLists): string {
  if (Array.isArray(lists) && lists.length === 0) return NEVER;
  return `EXISTS (SELECT 1 FROM word_list_items li WHERE li.word_id = ${wordId} AND li.list_id IN (${priorityListIdsSql(lists)}))`;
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
