import type { FuriganaSegment, KanjiWord } from '@/types/kanji';

import { exampleWordsFor, isUsuallyKana } from './exampleWords';

export const MASK = '〇';

/**
 * A word to cue recall of `literal`: from `exampleWordsFor` (the learner's own words first, usually-kana words
 * and duplicate spellings left out), the first in which the kanji takes one of its listed readings, else the
 * first of all.
 */
export function pickExampleWord(words: KanjiWord[], literal: string): KanjiWord | null {
  const multi = exampleWordsFor(words, literal).filter((w) => w.furigana.length > 0);
  // Words usually written in kana last, then those where the kanji is read as one of its listed readings.
  const tier = (w: KanjiWord): number => (isUsuallyKana(w) ? 2 : 0) + (w.kanjiReading === null ? 1 : 0);
  for (const wanted of [0, 1, 2, 3]) {
    const hit = multi.find((w) => tier(w) === wanted);
    if (hit) return hit;
  }
  return null;
}

/** Readings of each type shown on (and said by) a writing review prompt. */
export const PROMPT_READINGS = 3;

/**
 * What a kanji's prompt or card back says aloud: its first on'yomi, then its first kun'yomi, in dictionary
 * notation separated by 、 so the voice pauses between them.
 */
export function spokenReadings(kanji: { onyomi: string[]; kunyomi: string[] }): string {
  return [kanji.onyomi[0], kanji.kunyomi[0]].filter(Boolean).join('、');
}

/** Furigana segments with `literal` replaced by a mask; readings stay, so the word is still recognisable. */
export function maskKanji(segments: FuriganaSegment[], literal: string): FuriganaSegment[] {
  return segments.map((segment) =>
    segment.text.includes(literal) ? { ...segment, text: segment.text.split(literal).join(MASK) } : segment,
  );
}
