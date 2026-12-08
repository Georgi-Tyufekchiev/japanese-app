import type { ReadingType } from '@/types/kanji';

/** A word's binding to a kanji, as `KanjiWord` carries it. */
export interface ReadingUse {
  kanjiReading: string | null;
  readingType: ReadingType | null;
}

export interface ReadingSource {
  onyomi: string[];
  kunyomi: string[];
  /** The kanji's example words (most useful first): the readings they use are preferred. */
  words?: readonly ReadingUse[];
}

/** KANJIDIC lists prefixes (おお-) and suffixes (-だか) beside the readings of whole words. */
export function isAffixReading(reading: string): boolean {
  return reading.startsWith('-') || reading.endsWith('-');
}

const sounds = (reading: string): string => reading.replace(/[.-]/g, '');

/**
 * The part of a reading that the kanji itself carries, without the okurigana (あたら.しい -> あたら, おお.きい ->
 * おお) and without hyphens (-ゆき -> ゆき). It is what sits over the kanji in 新しい.
 */
export function boundReading(reading: string): string {
  return (reading.split('.')[0] ?? '').replace(/-/g, '');
}

function pick(list: string[], type: ReadingType, words: readonly ReadingUse[] | undefined): string | null {
  const whole = list.filter((reading) => !isAffixReading(reading));
  const candidates = whole.length > 0 ? whole : list;
  const used = new Set((words ?? []).filter((w) => w.readingType === type && w.kanjiReading).map((w) => sounds(w.kanjiReading!)));
  return candidates.find((reading) => used.has(sounds(reading))) ?? candidates[0] ?? null;
}

/**
 * A reading written as the learner says it, for a short line with no room to mark the okurigana: KANJIDIC's dot goes
 * (おお.きい -> おおきい) and an affix's hyphen becomes a wave dash (-ゆき -> 〜ゆき). Pages with room keep the
 * okurigana visible (the kanji page's readings).
 */
export function spokenReading(reading: string): string {
  return reading.replace(/\./g, '').replace(/-/g, '〜');
}

/**
 * The on'yomi and kun'yomi to show for a kanji where there is room for one of each: skips prefix and suffix
 * entries (大 lists おお- before おお.きい) and prefers a reading its example words really use.
 */
export function shownReadings(kanji: ReadingSource): { on: string | null; kun: string | null } {
  return { on: pick(kanji.onyomi, 'on', kanji.words), kun: pick(kanji.kunyomi, 'kun', kanji.words) };
}

/**
 * Up to `max` readings of one type for a line that lists them: the shown reading first, then the other whole
 * readings in dictionary order, affixes last.
 */
export function listedReadings(kanji: ReadingSource, type: ReadingType, max: number): string[] {
  const list = type === 'on' ? kanji.onyomi : kanji.kunyomi;
  const first = shownReadings(kanji)[type === 'on' ? 'on' : 'kun'];
  const rest = list.filter((r) => r !== first);
  return [...(first ? [first] : []), ...rest.filter((r) => !isAffixReading(r)), ...rest.filter(isAffixReading)].slice(0, max);
}
