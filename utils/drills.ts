import type { FuriganaSegment } from '@/types/kanji';

import { MASK } from './reviewPrompt';

/** CJK ideographs (unified, extension A and B+, compatibility); not the iteration mark 々. */
const KANJI = /[㐀-䶿一-鿿豈-﫿\u{20000}-\u{2fa1f}]/u;

export function isKanjiChar(ch: string): boolean {
  return KANJI.test(ch);
}

/** Distinct kanji in `text`, in order of first appearance. */
export function extractKanji(text: string): string[] {
  return [...new Set(Array.from(text.normalize('NFC')).filter(isKanjiChar))];
}

/** Fisher-Yates shuffle into a new array. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Multiple-choice options: the answer plus distractors, lookalikes first (they make the question
 * worth asking), then fillers, without duplicates, shuffled.
 */
export function buildChoices(
  answer: string,
  lookalikes: readonly string[],
  fillers: readonly string[],
  count = 4,
  random: () => number = Math.random,
): string[] {
  const distractors = [...new Set([...lookalikes, ...fillers])].filter((k) => k !== answer).slice(0, count - 1);
  return shuffle([answer, ...distractors], random);
}

export interface CompoundStep {
  char: string;
  /** Kanji the learner writes; other characters (kana, 々) are shown as they are. */
  write: boolean;
}

/** Characters of a word to drill, or null if it contains a kanji outside the dictionary. */
export function compoundSteps(word: string, known: ReadonlySet<string>): CompoundStep[] | null {
  const steps = Array.from(word).map((char) => ({ char, write: isKanjiChar(char) }));
  return steps.every((s) => !s.write || known.has(s.char)) ? steps : null;
}

/**
 * Reading of one kanji within a word, from its furigana (学生: がく for 学); null when the kanji
 * shares a reading with others (今日 read きょう), so it has no reading of its own.
 */
export function kanjiReadingInWord(furigana: readonly FuriganaSegment[], literal: string): string | null {
  return furigana.find((segment) => segment.text === literal)?.reading ?? null;
}

/** A sentence with `literal` masked inside the first occurrence of the word's surface form. */
export function maskInSentence(japanese: string, surface: string, literal: string): string | null {
  const at = japanese.indexOf(surface);
  if (at < 0 || !surface.includes(literal)) return null;
  return japanese.slice(0, at) + surface.split(literal).join(MASK) + japanese.slice(at + surface.length);
}
