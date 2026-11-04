import type { DailyLevel } from '@/types/daily';

import { isBlockedWord } from './blocklist';
import {
  byReading,
  foldKana,
  inKanjiGamePool,
  isExpression,
  isFragment,
  isKanaChar,
  isKanaOnly,
  isKanjiChar,
  isUsuallyKana,
  kanjiOf,
  type DailyKanji,
  type DailyWord,
} from './levels';
import { rotationPick } from './rotation';
import { createRandom, dailySeed } from './seed';

/**
 * 巣 Hive (docs/daily-games.md 3.3): seven kanji in a honeycomb; find the words that use the centre one and no kanji
 * outside the seven (hiragana are allowed, so 生まれる counts with 生; katakana loanword compounds are not). Ranks by the share of the level's words found.
 *
 * The plan asked for words of kanji only and 12–40 of them. Measured on the dictionary that can't be had: almost every
 * compound is two kanji, so each of the six others adds at most about two words with the centre (a median of 4–5
 * words, 12 at best). With okurigana allowed the hive keeps its centre and reaches the range below.
 */

/** Fewest and most words of the level a hive may have. */
export const HIVE_MIN_WORDS = 6;
export const HIVE_MAX_WORDS = 40;
/** Words at exactly the level a hive needs, so a hive at N3 isn't all N5 words. */
export const HIVE_MIN_AT_LEVEL = 2;
/** A word using this many of the seven kanji is marked as a wide word. */
export const HIVE_WIDE_KANJI = 3;

/** 見習い → 一人前 → 達人 → 名人 by the share of the level's words found (名人 = all of them). */
export const HIVE_RANKS = [
  { name: '見習い', reading: 'みならい', share: 0 },
  { name: '一人前', reading: 'いちにんまえ', share: 0.3 },
  { name: '達人', reading: 'たつじん', share: 0.6 },
  { name: '名人', reading: 'めいじん', share: 1 },
] as const;

export interface HiveWord {
  wordId: number;
  word: string;
  reading: string;
  gloss: string;
  usage: number;
  jlpt: number | null;
  /** Uses at least `HIVE_WIDE_KANJI` of the seven. */
  wide: boolean;
}

export interface HivePuzzle {
  day: string;
  level: DailyLevel;
  centre: string;
  centreId: number;
  centreMeanings: string[];
  /** The six around the centre, in the order they are drawn. */
  outer: string[];
  /** The level's words: they count toward the ranks. In あいうえお order. */
  answers: HiveWord[];
  /** Rarer words (below the usage floor, less common, or nothing the pool takes) that are accepted as ✦. */
  bonus: HiveWord[];
}

const isHiragana = (ch: string) => isKanaChar(ch) && foldKana(ch) === ch && ch !== 'ー';

/** May be in a hive at all (as an answer or a bonus word): written with kanji (kana around them allowed), 2+ characters. */
function hiveShaped(w: DailyWord): boolean {
  const chars = [...w.word];
  if (chars.length < 2 || isKanaOnly(w) || isUsuallyKana(w) || isExpression(w) || isFragment(w)) return false;
  if (isBlockedWord(w.word)) return false;
  return chars.every((ch) => isKanjiChar(ch) || isHiragana(ch)) && chars.some(isKanjiChar);
}

const toHiveWord = (w: DailyWord, wide: boolean): HiveWord => ({
  wordId: w.id,
  word: w.word,
  reading: w.reading,
  gloss: w.gloss,
  usage: w.usage,
  jlpt: w.jlpt,
  wide,
});

const fits = (w: DailyWord, set: ReadonlySet<string>) => kanjiOf(w.word).every((k) => set.has(k));

export interface HiveIndex {
  level: DailyLevel;
  kanji: Map<string, DailyKanji>;
  /** The centres with a hive, by code point: the rotation's list. */
  centres: string[];
  /** Each centre's six others (deterministic per level and centre). */
  outer: Map<string, string[]>;
  /** The level's hive-shaped words by kanji. */
  wordsByKanji: Map<string, DailyWord[]>;
}

/** The six kanji that give a centre the most words, picked greedily; null when it can't have six. */
export function chooseOuter(centre: string, words: readonly DailyWord[]): string[] | null {
  const set = new Set([centre]);
  const outer: string[] = [];
  const withCentre = words.filter((w) => kanjiOf(w.word).includes(centre));
  for (let i = 0; i < 6; i += 1) {
    const candidates = [...new Set(withCentre.flatMap((w) => kanjiOf(w.word)))].filter((k) => !set.has(k)).sort();
    let best: string | null = null;
    let bestScore: [number, number, number] = [-1, -1, -1];
    for (const k of candidates) {
      const next = new Set(set).add(k);
      const covered = withCentre.filter((w) => fits(w, next));
      // Most words, then the most corpus usage, then the kanji in the most of the centre's words (toward 3-kanji ones).
      const score: [number, number, number] = [
        covered.length,
        covered.reduce((t, w) => t + w.usage, 0),
        withCentre.filter((w) => kanjiOf(w.word).includes(k)).length,
      ];
      if (score[0] > bestScore[0] || (score[0] === bestScore[0] && (score[1] > bestScore[1] || (score[1] === bestScore[1] && score[2] > bestScore[2])))) {
        best = k;
        bestScore = score;
      }
    }
    if (best === null) return null;
    set.add(best);
    outer.push(best);
  }
  return outer;
}

/** The level's answers for a hive: its hive-shaped words that use the centre and only the seven kanji. */
function answersFor(centre: string, outer: readonly string[], index: Pick<HiveIndex, 'wordsByKanji'>): DailyWord[] {
  const set = new Set([centre, ...outer]);
  return (index.wordsByKanji.get(centre) ?? []).filter((w) => fits(w, set));
}

/**
 * The generator's index for a level from all common words and the JLPT kanji. A centre is any kanji at the level or
 * easier whose hive has `HIVE_MIN_WORDS`–`HIVE_MAX_WORDS` words with at least `HIVE_MIN_AT_LEVEL` at the level itself.
 */
export function buildHiveIndex(words: readonly DailyWord[], kanji: readonly DailyKanji[], level: DailyLevel): HiveIndex {
  const kanjiByLiteral = new Map(kanji.map((k) => [k.literal, k]));
  const wordsByKanji = new Map<string, DailyWord[]>();
  for (const w of words) {
    if (!hiveShaped(w) || !inKanjiGamePool(w, level)) continue;
    for (const k of kanjiOf(w.word)) {
      let list = wordsByKanji.get(k);
      if (!list) wordsByKanji.set(k, (list = []));
      list.push(w);
    }
  }
  const centres: string[] = [];
  const outerByCentre = new Map<string, string[]>();
  const candidates = kanji.filter((k) => k.jlpt >= level).sort((a, b) => a.id - b.id);
  for (const k of candidates) {
    const own = wordsByKanji.get(k.literal) ?? [];
    if (own.length < HIVE_MIN_WORDS) continue;
    const outer = chooseOuter(k.literal, own);
    if (!outer) continue;
    const answers = answersFor(k.literal, outer, { wordsByKanji });
    const atLevel = answers.filter((w) => w.jlpt === level).length;
    if (answers.length < HIVE_MIN_WORDS || answers.length > HIVE_MAX_WORDS || atLevel < HIVE_MIN_AT_LEVEL) continue;
    centres.push(k.literal);
    outerByCentre.set(k.literal, outer);
  }
  return { level, kanji: kanjiByLiteral, centres, outer: outerByCentre, wordsByKanji };
}

const wideIn = (w: DailyWord, set: ReadonlySet<string>) =>
  kanjiOf(w.word).filter((k) => set.has(k)).length >= HIVE_WIDE_KANJI;

/** The day's centre kanji at the index's level (the rotation over its centres). */
export function hiveCentre(index: HiveIndex, day: string): string | null {
  return index.centres.length === 0 ? null : rotationPick(index.centres, day, `hive|${index.level}`);
}

/**
 * The day's hive at the index's level. `bonusWords` are the words (any, less common ones included) that contain the
 * centre, from `services/db/dailyPools.ts`; those that fit the hive and aren't answers become ✦ bonus words.
 */
export function generateHive(index: HiveIndex, day: string, bonusWords: readonly DailyWord[] = []): HivePuzzle | null {
  const centre = hiveCentre(index, day);
  if (centre === null) return null;
  const { level } = index;
  const outer = createRandom(dailySeed(day, 'hive', level)).shuffle(index.outer.get(centre)!);
  const set = new Set([centre, ...outer]);
  const answers = answersFor(centre, outer, index);
  // A rarer reading of an answer's spelling (飲料 のみりょう beside いんりょう) would show the word twice.
  const answerSpellings = new Set(answers.map((w) => w.word));
  const bonus = bonusWords.filter(
    (w) => !answerSpellings.has(w.word) && hiveShaped(w) && kanjiOf(w.word).includes(centre) && fits(w, set),
  );
  const k = index.kanji.get(centre)!;
  const toWords = (list: DailyWord[]) => [...list].sort(byReading).map((w) => toHiveWord(w, wideIn(w, set)));
  return {
    day,
    level,
    centre,
    centreId: k.id,
    centreMeanings: k.meanings,
    outer,
    answers: toWords(answers),
    bonus: toWords([...new Map(bonus.map((w) => [w.id, w])).values()]),
  };
}

/** Problems with a hive; empty when it is fair. */
export function checkHive(puzzle: HivePuzzle): string[] {
  const problems: string[] = [];
  const set = new Set([puzzle.centre, ...puzzle.outer]);
  if (puzzle.outer.length !== 6 || set.size !== 7) problems.push('not seven different kanji');
  const ids = new Set<number>();
  for (const w of [...puzzle.answers, ...puzzle.bonus]) {
    if (ids.has(w.wordId)) problems.push(`${w.word} twice`);
    ids.add(w.wordId);
    const kanji = kanjiOf(w.word);
    if (!kanji.includes(puzzle.centre)) problems.push(`${w.word} doesn't use ${puzzle.centre}`);
    const outside = kanji.filter((k) => !set.has(k));
    if (outside.length > 0) problems.push(`${w.word} uses ${outside.join('')}, not in the hive`);
  }
  const n = puzzle.answers.length;
  if (n < HIVE_MIN_WORDS || n > HIVE_MAX_WORDS) problems.push(`${n} words, outside ${HIVE_MIN_WORDS}–${HIVE_MAX_WORDS}`);
  return problems;
}

/** The answers and bonus words a typed reading (kana) finds. */
export function hiveMatches(puzzle: HivePuzzle, kana: string): HiveWord[] {
  const target = foldKana(kana.trim());
  if (target === '') return [];
  return [...puzzle.answers, ...puzzle.bonus].filter((w) => foldKana(w.reading) === target);
}

/** The rank for `found` of the level's `total` words. */
export function hiveRank(found: number, total: number): (typeof HIVE_RANKS)[number] {
  const share = total === 0 ? 0 : found / total;
  let rank: (typeof HIVE_RANKS)[number] = HIVE_RANKS[0];
  for (const r of HIVE_RANKS) if (share >= r.share) rank = r;
  return rank;
}
