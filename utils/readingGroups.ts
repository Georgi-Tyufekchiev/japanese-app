import type { KanjiWord, ReadingType } from '@/types/kanji';

export interface ReadingGroup {
  /** Dictionary reading (セイ, い.きる), or null for words whose reading is irregular (jukujikun etc.). */
  reading: string | null;
  type: ReadingType | 'special';
  words: KanjiWord[];
}

/**
 * Groups example words under the reading the kanji takes in them, in dictionary order
 * (on'yomi, then kun'yomi), so every reading is learned through real vocabulary:
 *   生 -> セイ [先生, 学生], ショウ [一生], い.きる [生きる], ... , special [弥生]
 * Readings without common words are kept (with no words) so the full reading list stays visible.
 * `words` should be ordered most common first; at most `perReading` are kept per group.
 */
export function groupWordsByReading(
  onyomi: string[],
  kunyomi: string[],
  words: KanjiWord[],
  perReading: number,
): ReadingGroup[] {
  const groups: ReadingGroup[] = [
    ...onyomi.map((reading) => ({ reading, type: 'on' as const, words: [] as KanjiWord[] })),
    ...kunyomi.map((reading) => ({ reading, type: 'kun' as const, words: [] as KanjiWord[] })),
  ];
  const special: ReadingGroup = { reading: null, type: 'special', words: [] };

  for (const word of words) {
    const group =
      word.readingType === null
        ? special
        : (groups.find((g) => g.type === word.readingType && g.reading === word.kanjiReading) ?? special);
    if (group.words.length < perReading) group.words.push(word);
  }
  return special.words.length > 0 ? [...groups, special] : groups;
}
