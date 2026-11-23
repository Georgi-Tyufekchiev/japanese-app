import type { FuriganaSegment } from '@/types/kanji';
import type { DrillDifficulty } from '@/types/review';

import { katakanaToHiragana } from './kana';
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

/**
 * How hard a drill item is from its kanji's writing box (0 or null: New): New, Starting and Familiar are easy,
 * Confident is normal, Strong and Mastered are hard. The challenge follows the learner's own strength.
 */
export function levelForBox(box: number | null | undefined): DrillDifficulty {
  if (box == null || box <= 2) return 'easy';
  return box === 3 ? 'normal' : 'hard';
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

/** A kanji's dictionary readings, as stored (on'yomi in katakana, kun'yomi with okurigana dots). */
export interface KanjiReadings {
  onyomi: readonly string[];
  kunyomi: readonly string[];
}

/**
 * Kana a kanji can stand for inside a word: on'yomi in hiragana and kun'yomi stems (た.べる -> た),
 * without affix dashes, deduplicated.
 */
export function kanjiReadingForms(readings: KanjiReadings): string[] {
  const forms = [...readings.onyomi.map(katakanaToHiragana), ...readings.kunyomi.map((r) => r.split('.')[0])]
    .map((r) => r.replace(/[-－]/g, ''))
    .filter(Boolean);
  return [...new Set(forms)];
}

/**
 * Wrong but plausible readings of a word, for the reading drill: one kanji at a time read another
 * way (学生 がくせい -> がくしょう, まなせい). Only segments that are a single kanji with its own
 * reading are varied, so jukujikun such as 今日 stay as they are.
 */
export function alternativeReadings(
  furigana: readonly FuriganaSegment[],
  readings: ReadonlyMap<string, KanjiReadings>,
  correct: string,
): string[] {
  const parts = furigana.map((segment) => segment.reading ?? segment.text);
  const out = new Set<string>();
  furigana.forEach((segment, i) => {
    const kanji = segment.reading ? readings.get(segment.text) : undefined;
    if (!kanji) return;
    for (const alt of kanjiReadingForms(kanji)) {
      if (alt === segment.reading) continue;
      const candidate = parts.map((part, j) => (j === i ? alt : part)).join('');
      if (candidate !== correct) out.add(candidate);
    }
  });
  return [...out];
}

/** A sentence with `literal` masked inside the first occurrence of the word's surface form. */
export function maskInSentence(japanese: string, surface: string, literal: string): string | null {
  const at = japanese.indexOf(surface);
  if (at < 0 || !surface.includes(literal)) return null;
  return japanese.slice(0, at) + surface.split(literal).join(MASK) + japanese.slice(at + surface.length);
}
