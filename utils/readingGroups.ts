import type { KanjiWord, ReadingType } from '@/types/kanji';

export interface ReadingGroup {
  /** Dictionary reading (セイ, い.きる), or null for words whose reading is irregular (jukujikun etc.). */
  reading: string | null;
  type: ReadingType | 'special';
  words: KanjiWord[];
}

/**
 * KANJIDIC sometimes lists one reading in two notations (う.まれる and うま.れる, -ゆ.き and -ゆき): the same
 * sounds without the okurigana dot and the leading or trailing hyphen.
 */
const sounds = (reading: string): string => reading.replace(/[.-]/g, '');

/**
 * Groups example words under the reading the kanji takes in them, in dictionary order
 * (on'yomi, then kun'yomi), so every reading is learned through real vocabulary:
 *   生 -> セイ [先生, 学生], ショウ [一生], い.きる [生きる], ... , special [弥生]
 * A reading listed in two notations is one group (the first, or the one the words are bound to). Readings
 * without common words are kept, with no words: `splitReadingGroups` takes them out for the "Also read" line.
 * `words` should be ordered most useful first; at most `perReading` are kept per group.
 */
export function groupWordsByReading(
  onyomi: string[],
  kunyomi: string[],
  words: KanjiWord[],
  perReading: number,
): ReadingGroup[] {
  const groups: ReadingGroup[] = [];
  const byKey = new Map<string, ReadingGroup>();
  const add = (reading: string, type: ReadingType) => {
    const key = `${type}:${sounds(reading)}`;
    if (!byKey.has(key)) {
      const group: ReadingGroup = { reading, type, words: [] };
      byKey.set(key, group);
      groups.push(group);
    }
  };
  onyomi.forEach((reading) => add(reading, 'on'));
  kunyomi.forEach((reading) => add(reading, 'kun'));
  const special: ReadingGroup = { reading: null, type: 'special', words: [] };

  for (const word of words) {
    const group =
      word.readingType === null || word.kanjiReading === null
        ? special
        : (byKey.get(`${word.readingType}:${sounds(word.kanjiReading)}`) ?? special);
    if (group.words.length < perReading) group.words.push(word);
    // The notation the words are bound to is the one shown.
    if (group !== special && group.words.length === 1) group.reading = word.kanjiReading;
  }
  return special.words.length > 0 ? [...groups, special] : groups;
}

/** Groups with words (rows) and the readings with no common word (one quiet "Also read" line). */
export function splitReadingGroups(groups: ReadingGroup[]): { rows: ReadingGroup[]; alsoRead: ReadingGroup[] } {
  return {
    rows: groups.filter((g) => g.words.length > 0),
    alsoRead: groups.filter((g) => g.words.length === 0),
  };
}

/** A reading as shown: 〜 for the hyphen and ・ for the okurigana dot (い.く -> い・く, -ゆき -> 〜ゆき). */
export function readingLabel(reading: string): string {
  return reading.replace(/\./g, '・').replace(/-/g, '〜');
}
