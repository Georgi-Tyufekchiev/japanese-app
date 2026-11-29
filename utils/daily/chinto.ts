import type { DailyLevel } from '@/types/daily';
import { romajiToHiragana } from '@/utils/kana';

import { isBlockedWord } from './blocklist';
import {
  foldKana,
  inWordPool,
  isExpression,
  isKanaOnly,
  isUsuallyKana,
  kanjiOf,
  type DailyKanji,
  type DailyWord,
} from './levels';
import { PART_NAMES, type WordKanjiReading } from './nakama';
import { dayNumber, rotationIndex } from './rotation';
import { hashString } from './seed';

/**
 * 珍答 Chintō (docs/daily-games.md 3.4): seven prompts, one answer each; the rarer a correct answer (corpus usage among
 * the prompt's valid answers at the level), the more it scores, from 10 (the most common) to 100 (the rarest).
 *
 * The plan's "an い-adjective about feelings (WordNet)" needs WordNet's lexicographer files, which dict.db doesn't have;
 * "an い-adjective" stands in for it.
 */

export const CHINTO_PROMPTS = 7;
/** Seconds per prompt (the Relaxed switch turns the timer off). */
export const CHINTO_SECONDS = 25;
/**
 * A prompt needs this many valid answers at the level: 20, but 12 at N5, whose small vocabulary gives only 15 prompts
 * with 20 (each back every two days) and 49 with 12.
 */
export const chintoMinAnswers = (level: DailyLevel): number => (level === 5 ? 12 : 20);
export const CHINTO_MIN_SCORE = 10;
export const CHINTO_MAX_SCORE = 100;

export type ChintoKind = 'kanji' | 'reading' | 'verb' | 'adjI' | 'startsWith' | 'part' | 'adjNa' | 'contains';

const KINDS: readonly ChintoKind[] = ['kanji', 'reading', 'verb', 'adjI', 'startsWith', 'part', 'adjNa', 'contains'];

/** Verb classes for "a godan verb ending in -く" (and the ichidan verbs). */
const VERB_CLASSES: Readonly<Record<string, { codes: string[]; text: string }>> = {
  v5k: { codes: ['v5k', 'v5k-s'], text: 'a godan verb ending in -く' },
  v5s: { codes: ['v5s'], text: 'a godan verb ending in -す' },
  v5m: { codes: ['v5m'], text: 'a godan verb ending in -む' },
  v5r: { codes: ['v5r', 'v5r-i'], text: 'a godan verb ending in -る' },
  v5u: { codes: ['v5u', 'v5u-s'], text: 'a godan verb ending in -う' },
  v5t: { codes: ['v5t'], text: 'a godan verb ending in -つ' },
  v5g: { codes: ['v5g'], text: 'a godan verb ending in -ぐ' },
  v5b: { codes: ['v5b'], text: 'a godan verb ending in -ぶ' },
  v1: { codes: ['v1', 'v1-s'], text: 'an ichidan (る) verb' },
};

/** Contracted sounds for "a word with ぎゃ in it". */
/**
 * Left out of "an い-adjective": the negative and "want to" endings, which JMdict lists as adjectives and would be
 * the most common (lowest scoring, but free) answer at every level.
 */
const NOT_ADJECTIVE_ANSWERS: ReadonlySet<string> = new Set(['無い', 'ない', 'したい']);

const YOON = [
  'きゃ', 'きゅ', 'きょ', 'しゃ', 'しゅ', 'しょ', 'ちゃ', 'ちゅ', 'ちょ', 'にゃ', 'にゅ', 'にょ', 'ひゃ', 'ひゅ', 'ひょ',
  'みゃ', 'みゅ', 'みょ', 'りゃ', 'りゅ', 'りょ', 'ぎゃ', 'ぎゅ', 'ぎょ', 'じゃ', 'じゅ', 'じょ', 'びゃ', 'びゅ', 'びょ',
  'ぴゃ', 'ぴゅ', 'ぴょ',
];

export interface ChintoAnswer {
  wordId: number;
  word: string;
  reading: string;
  /** As shown (kana when usually written in kana). */
  text: string;
  gloss: string;
  usage: number;
  score: number;
  /** Every spelling and reading that finds this word (word_forms), folded to hiragana. */
  forms: string[];
}

export interface ChintoPrompt {
  kind: ChintoKind;
  /** Stable key of the prompt (kind and its subject). */
  key: string;
  /** "a word with 生". */
  text: string;
  /** Every valid answer at the level, most common first. */
  answers: ChintoAnswer[];
}

export interface ChintoPuzzle {
  day: string;
  level: DailyLevel;
  prompts: ChintoPrompt[];
}

export interface ChintoData {
  words: readonly DailyWord[];
  kanji: readonly DailyKanji[];
  readings: ReadonlyMap<number, readonly WordKanjiReading[]>;
  /** word_forms by word id. */
  forms: ReadonlyMap<number, readonly string[]>;
}

export interface ChintoIndex {
  level: DailyLevel;
  kinds: ChintoKind[];
  /** Each kind's prompts at the level, by key. */
  prompts: Map<ChintoKind, ChintoPrompt[]>;
}

const shownText = (w: DailyWord) => (isUsuallyKana(w) || isKanaOnly(w) ? w.reading : w.word);

/** Scores from 10 (the most common answer) to 100 (the rarest), by how many valid answers are more common. */
export function scoreAnswers(words: readonly DailyWord[], forms: ChintoData['forms']): ChintoAnswer[] {
  const sorted = [...words].sort((a, b) => b.usage - a.usage || a.id - b.id);
  const n = sorted.length;
  let moreCommon = 0;
  return sorted.map((w, i) => {
    if (i > 0 && sorted[i - 1].usage > w.usage) moreCommon = i;
    const share = n <= 1 ? 1 : moreCommon / (n - 1);
    const own = new Set([foldKana(w.word), foldKana(w.reading), ...(forms.get(w.id) ?? []).map(foldKana)]);
    return {
      wordId: w.id,
      word: w.word,
      reading: w.reading,
      text: shownText(w),
      gloss: w.gloss,
      usage: w.usage,
      score: Math.round(CHINTO_MIN_SCORE + (CHINTO_MAX_SCORE - CHINTO_MIN_SCORE) * share),
      forms: [...own].sort(),
    };
  });
}

/** The generator's index for a level: every prompt with enough answers. Built once (`services/db/dailyPools.ts`). */
export function buildChintoIndex(data: ChintoData, level: DailyLevel): ChintoIndex {
  const kanjiByLiteral = new Map(data.kanji.map((k) => [k.literal, k]));
  const pool = data.words.filter((w) => inWordPool(w, level) && !isExpression(w) && !isBlockedWord(w.word));
  const groups = new Map<string, { kind: ChintoKind; text: string; words: DailyWord[] }>();
  const add = (kind: ChintoKind, subject: string, text: string, w: DailyWord) => {
    const key = `${kind}:${subject}`;
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { kind, text, words: [] }));
    if (!group.words.includes(w)) group.words.push(w);
  };
  const within = (k: string) => (kanjiByLiteral.get(k)?.jlpt ?? 0) >= level;

  for (const w of pool) {
    const text = shownText(w);
    const reading = foldKana(w.reading);
    const kanji = kanjiOf(text);
    for (const k of kanji) if (within(k)) add('kanji', k, `a word with ${k}`, w);
    for (const r of data.readings.get(w.id) ?? []) {
      if (r.type !== 'on' || r.reading === null || !kanji.includes(r.kanji) || !within(r.kanji)) continue;
      const on = foldKana(r.reading);
      add('reading', `${r.kanji}:${on}`, `a word where ${r.kanji} is read ${on}`, w);
    }
    for (const [cls, { codes, text: prompt }] of Object.entries(VERB_CLASSES))
      if (w.conjugation !== null && codes.includes(w.conjugation)) add('verb', cls, prompt, w);
    if (w.conjugation === 'adj-i' && w.firstPos.includes('adj-i') && !NOT_ADJECTIVE_ANSWERS.has(w.word))
      add('adjI', 'adj-i', 'an い-adjective', w);
    // The word's class, as its type line reads it (utils/partOfSpeech.ts): 暇 is a な-adjective, 普通 (の) is not.
    if (w.conjugation === 'adj-na') add('adjNa', 'adj-na', 'a な-adjective', w);
    if ([...reading].length === 3 && /^[ぁ-ゖ]+$/.test(reading))
      add('startsWith', reading[0], `a three-kana word starting with ${reading[0]}`, w);
    const parts = new Set(kanji.flatMap((k) => kanjiByLiteral.get(k)?.parts ?? []));
    for (const p of parts) if (p in PART_NAMES) add('part', p, `a word with the ${p} (${PART_NAMES[p]}) part`, w);
    for (const y of YOON) if (reading.includes(y)) add('contains', y, `a word with ${y} in it`, w);
  }

  const prompts = new Map<ChintoKind, ChintoPrompt[]>();
  for (const [key, group] of [...groups].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (group.words.length < chintoMinAnswers(level)) continue;
    let list = prompts.get(group.kind);
    if (!list) prompts.set(group.kind, (list = []));
    list.push({ kind: group.kind, key, text: group.text, answers: scoreAnswers(group.words, data.forms) });
  }
  return { level, kinds: KINDS.filter((k) => prompts.has(k)), prompts };
}

/** A kind with one prompt (an い-adjective, a な-adjective) comes every third day, not daily. */
function allowedToday(index: ChintoIndex, kind: ChintoKind, day: string): boolean {
  if ((index.prompts.get(kind)?.length ?? 0) > 1) return true;
  return (dayNumber(day) + hashString(`chinto|${kind}|${index.level}`)) % 3 === 0;
}

/**
 * The day's seven prompts at the index's level: kinds taken in turn from a fixed order, each kind's prompts from its
 * own fixed order, so a prompt only returns once its kind's list is used up. A kind comes a second (third…) time only
 * when the level has too few kinds for seven.
 */
export function generateChinto(index: ChintoIndex, day: string): ChintoPuzzle {
  const prompts: ChintoPrompt[] = [];
  const kinds = index.kinds.filter((k) => allowedToday(index, k, day));
  const uses = new Map<ChintoKind, number>();
  const start = dayNumber(day) * CHINTO_PROMPTS;
  // A kind steps through its prompts by the most it can be used in a day, so one day's prompts never reach into the next.
  const multi = index.kinds.filter((k) => index.prompts.get(k)!.length > 1).length;
  const stride = (list: readonly ChintoPrompt[]) => Math.min(list.length, Math.ceil(CHINTO_PROMPTS / Math.max(1, multi)));
  for (let j = 0; prompts.length < CHINTO_PROMPTS && j < kinds.length * CHINTO_PROMPTS; j += 1) {
    const kind = kinds[rotationIndex(kinds.length, start + j, `chinto-kinds|${index.level}`)];
    const used = uses.get(kind) ?? 0;
    const list = index.prompts.get(kind)!;
    if (used >= list.length || used > Math.floor(j / kinds.length)) continue;
    uses.set(kind, used + 1);
    prompts.push(list[rotationIndex(list.length, dayNumber(day) * stride(list) + used, `chinto|${index.level}|${kind}`)]);
    if (new Set(prompts.map((p) => p.key)).size < prompts.length) prompts.pop();
  }
  return { day, level: index.level, prompts };
}

/** Problems with a day's prompts; empty when they are fair. */
export function checkChinto(puzzle: ChintoPuzzle): string[] {
  const problems: string[] = [];
  if (puzzle.prompts.length !== CHINTO_PROMPTS) problems.push(`${puzzle.prompts.length} prompts`);
  if (new Set(puzzle.prompts.map((p) => p.key)).size !== puzzle.prompts.length) problems.push('a prompt twice');
  for (const p of puzzle.prompts) {
    if (p.answers.length < chintoMinAnswers(puzzle.level)) problems.push(`${p.text}: ${p.answers.length} answers`);
    const scores = p.answers.map((a) => a.score);
    if (scores[0] !== CHINTO_MIN_SCORE) problems.push(`${p.text}: the most common scores ${scores[0]}`);
    if (scores.some((s, i) => i > 0 && s < scores[i - 1])) problems.push(`${p.text}: scores out of order`);
  }
  return problems;
}

/** What a typed answer becomes: romaji to hiragana, katakana folded. */
export function normalizeAnswer(input: string): string {
  const text = input.trim().replace(/\s+/g, '');
  if (/^[a-zA-Z'-]+$/.test(text)) return romajiToHiragana(text) ?? text.toLowerCase();
  return foldKana(text);
}

export interface ChintoMatch {
  /** The answer scored: the most common word the input finds. */
  answer: ChintoAnswer;
  /** Other valid words the same input finds (かんしん: 関心, 感心), for "Did you mean…". */
  others: ChintoAnswer[];
}

/** The valid answers a typed spelling or reading finds; null when it finds none. */
export function matchChinto(prompt: ChintoPrompt, input: string): ChintoMatch | null {
  const target = normalizeAnswer(input);
  if (target === '') return null;
  const found = prompt.answers.filter((a) => a.forms.includes(target));
  if (found.length === 0) return null;
  // answers are most common first, so the first is the one scored.
  return { answer: found[0], others: found.slice(1) };
}

/** The most common and the rarest answers of a prompt, for after the round. */
export function chintoExtremes(prompt: ChintoPrompt): { common: ChintoAnswer; rarest: ChintoAnswer } {
  return { common: prompt.answers[0], rarest: prompt.answers[prompt.answers.length - 1] };
}
