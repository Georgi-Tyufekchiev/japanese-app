import type { Word, WordRow } from '@/types/kanji';

import { getDatabase } from './connection';
import { toWord } from './queries';

/** The words a game ended on (docs/daily-games.md 5), in the order asked; ids the dictionary lacks are left out. */
export async function getWordsByIds(ids: readonly number[]): Promise<Word[]> {
  if (ids.length === 0) return [];
  const rows = await getDatabase().getAllAsync<WordRow>(
    'SELECT * FROM words WHERE id IN (SELECT value FROM json_each(?))',
    JSON.stringify([...new Set(ids)]),
  );
  const byId = new Map(rows.map((row) => [row.id, toWord(row)]));
  return ids.flatMap((id) => {
    const word = byId.get(id);
    return word ? [word] : [];
  });
}

/**
 * The JLPT level of each kanji (5 easiest … 1 hardest); null for a kanji on no list, and missing for a character the
 * dictionary lacks. Narabekae shows readings over the kanji above the puzzle's level (docs/daily-games.md 4.1).
 */
export async function getKanjiLevels(literals: readonly string[]): Promise<Map<string, number | null>> {
  if (literals.length === 0) return new Map();
  const rows = await getDatabase().getAllAsync<{ literal: string; jlpt: number | null }>(
    'SELECT literal, jlpt FROM kanji WHERE literal IN (SELECT value FROM json_each(?))',
    JSON.stringify([...new Set(literals)]),
  );
  return new Map(rows.map((r) => [r.literal, r.jlpt]));
}
