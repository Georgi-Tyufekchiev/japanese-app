import type { DailyLevel } from '@/types/daily';

import { isBlockedWord } from './blocklist';
import { inKanjiGamePool, isKanjiChar, type DailyKanji, type DailyWord } from './levels';
import { rotationIndex, dayNumber } from './rotation';
import { createRandom, dailySeed, MAX_ATTEMPTS } from './seed';

/**
 * 和同開珎 Wadō (docs/daily-games.md 3.2): four kanji around an empty square, each arrow saying whether the missing kanji
 * comes before or after it; one kanji makes all four compounds. Three a day, easy to hard.
 */

export const WADO_PER_DAY = 3;
/** The compounds the easy and middle puzzles choose from: the centre's most used ones. The hard one takes any. */
const WINDOWS = [6, 10, Infinity] as const;
/** How many sets of four a centre is searched for before it is left out of the rotation. */
const MAX_COMBINATIONS = 4000;

export interface WadoCompound {
  wordId: number;
  word: string;
  reading: string;
  gloss: string;
  usage: number;
  /** The kanji shown around the square. */
  partner: string;
  /** The missing kanji comes first (□学 for 学ぶ's 学), else after the partner (大□). */
  centreFirst: boolean;
}

export interface WadoPuzzle {
  /** The answer. */
  centre: string;
  centreId: number;
  meanings: string[];
  onyomi: string[];
  kunyomi: string[];
  /** Four compounds with four different partners. */
  compounds: WadoCompound[];
}

export interface WadoDay {
  day: string;
  level: DailyLevel;
  /** Easy to hard. */
  puzzles: WadoPuzzle[];
}

/** Which kanji make a common word before and after each kanji. */
export interface WadoLinks {
  /** X → every K such that the spelling K X is a common word. */
  leading: Map<string, Set<string>>;
  /** X → every K such that the spelling X K is a common word. */
  trailing: Map<string, Set<string>>;
}

/** The links of every common two-kanji spelling, for the uniqueness check (any usage or level: any real answer counts). */
export function buildWadoLinks(spellings: Iterable<string>): WadoLinks {
  const leading = new Map<string, Set<string>>();
  const trailing = new Map<string, Set<string>>();
  const add = (map: Map<string, Set<string>>, key: string, value: string) => {
    let set = map.get(key);
    if (!set) map.set(key, (set = new Set()));
    set.add(value);
  };
  for (const spelling of spellings) {
    const chars = [...spelling];
    if (chars.length !== 2 || !chars.every(isKanjiChar)) continue;
    add(leading, chars[1], chars[0]);
    add(trailing, chars[0], chars[1]);
  }
  return { leading, trailing };
}

/** Kanji other than the centre that would make all four compounds in the same directions. */
export function wadoAlternatives(
  centre: string,
  arrows: readonly Pick<WadoCompound, 'partner' | 'centreFirst'>[],
  links: WadoLinks,
): string[] {
  let candidates: string[] | null = null;
  for (const { partner, centreFirst } of arrows) {
    const fits = (centreFirst ? links.leading : links.trailing).get(partner) ?? new Set<string>();
    candidates = candidates === null ? [...fits] : candidates.filter((k) => fits.has(k));
    if (candidates.length === 0) break;
  }
  return (candidates ?? []).filter((k) => k !== centre).sort();
}

/** Problems with a puzzle; empty when it has exactly one answer. */
export function checkWado(puzzle: WadoPuzzle, links: WadoLinks): string[] {
  const problems: string[] = [];
  if (puzzle.compounds.length !== 4) problems.push(`${puzzle.compounds.length} compounds, not 4`);
  const partners = new Set(puzzle.compounds.map((c) => c.partner));
  if (partners.size !== puzzle.compounds.length) problems.push('a partner kanji appears twice');
  if (partners.has(puzzle.centre)) problems.push('the centre is one of its own partners');
  for (const c of puzzle.compounds) {
    const expected = c.centreFirst ? puzzle.centre + c.partner : c.partner + puzzle.centre;
    if (c.word !== expected) problems.push(`${c.word} is not ${expected}`);
  }
  const others = wadoAlternatives(puzzle.centre, puzzle.compounds, links);
  if (others.length > 0) problems.push(`also solved by ${others.join(' ')}`);
  return problems;
}

/** What the generator needs for one level. Built once per level (`buildWadoIndex`), then any day is quick. */
export interface WadoIndex {
  level: DailyLevel;
  links: WadoLinks;
  /** The pool's two-kanji compounds containing each kanji, most used first. */
  compounds: Map<string, WadoCompound[]>;
  kanji: Map<string, DailyKanji>;
  /** The centres that have a puzzle, by code point: the rotation's list. */
  centres: string[];
  /** For each centre, its most used set of four with one answer (the fallback when random sets fail). */
  fallback: Map<string, WadoCompound[]>;
}

function compoundsFor(centre: string, pool: readonly DailyWord[]): WadoCompound[] {
  const found: WadoCompound[] = [];
  for (const w of pool) {
    const [a, b] = [...w.word];
    if (a === b || (a !== centre && b !== centre)) continue;
    const centreFirst = a === centre;
    found.push({
      wordId: w.id,
      word: w.word,
      reading: w.reading,
      gloss: w.gloss,
      usage: w.usage,
      partner: centreFirst ? b : a,
      centreFirst,
    });
  }
  return found;
}

/** Sets of four compounds with different partners, in the order of `compounds`, up to `limit` of them. */
function* fourSets(compounds: readonly WadoCompound[], limit: number): Generator<WadoCompound[]> {
  let yielded = 0;
  const n = compounds.length;
  for (let a = 0; a < n; a += 1)
    for (let b = a + 1; b < n; b += 1)
      for (let c = b + 1; c < n; c += 1)
        for (let d = c + 1; d < n; d += 1) {
          const set = [compounds[a], compounds[b], compounds[c], compounds[d]];
          if (new Set(set.map((x) => x.partner)).size < 4) continue;
          yield set;
          yielded += 1;
          if (yielded >= limit) return;
        }
}

/**
 * The generator's index for a level: `words` are all common words (the uniqueness check uses every one of them),
 * `kanji` the JLPT kanji. A centre is a kanji at the level with a set of four compounds that only it solves.
 */
export function buildWadoIndex(words: readonly DailyWord[], kanji: readonly DailyKanji[], level: DailyLevel): WadoIndex {
  const links = buildWadoLinks(words.map((w) => w.word));
  const kanjiByLiteral = new Map(kanji.map((k) => [k.literal, k]));
  // One compound per spelling: the most used entry.
  const bySpelling = new Map<string, DailyWord>();
  for (const w of words) {
    const chars = [...w.word];
    if (chars.length !== 2 || !chars.every((ch) => kanjiByLiteral.has(ch))) continue;
    if (!inKanjiGamePool(w, level) || isBlockedWord(w.word)) continue;
    const seen = bySpelling.get(w.word);
    if (!seen || w.usage > seen.usage || (w.usage === seen.usage && w.id < seen.id)) bySpelling.set(w.word, w);
  }
  const pool = [...bySpelling.values()].sort((a, b) => b.usage - a.usage || a.id - b.id);

  const compounds = new Map<string, WadoCompound[]>();
  const fallback = new Map<string, WadoCompound[]>();
  const centres: string[] = [];
  const atLevel = kanji.filter((k) => k.jlpt === level).sort((a, b) => a.id - b.id);
  for (const k of atLevel) {
    const list = compoundsFor(k.literal, pool);
    if (new Set(list.map((c) => c.partner)).size < 4) continue;
    compounds.set(k.literal, list);
    for (const set of fourSets(list, MAX_COMBINATIONS)) {
      if (wadoAlternatives(k.literal, set, links).length === 0) {
        fallback.set(k.literal, set);
        centres.push(k.literal);
        break;
      }
    }
  }
  return { level, links, compounds, kanji: kanjiByLiteral, centres, fallback };
}

const difficulty = (p: WadoPuzzle) =>
  p.compounds.reduce((total, c) => total + Math.log(1 + c.usage), 0) / p.compounds.length;

function makePuzzle(index: WadoIndex, centre: string, compounds: WadoCompound[]): WadoPuzzle {
  const k = index.kanji.get(centre)!;
  return { centre, centreId: k.id, meanings: k.meanings, onyomi: k.onyomi, kunyomi: k.kunyomi, compounds };
}

/** A random set of four from the centre's `window` most used compounds, with one answer, or null. */
function randomSet(index: WadoIndex, centre: string, window: number, seed: number): WadoCompound[] | null {
  const all = index.compounds.get(centre) ?? [];
  let pool = all.slice(0, window);
  if (new Set(pool.map((c) => c.partner)).size < 4) pool = all;
  const bothWays = new Set(pool.map((c) => c.centreFirst)).size === 2;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const random = createRandom(seed + attempt);
    const set: WadoCompound[] = [];
    for (const c of random.shuffle(pool)) {
      if (set.some((s) => s.partner === c.partner)) continue;
      set.push(c);
      if (set.length === 4) break;
    }
    if (set.length < 4) return null;
    // Both directions when the centre has them, for the first half of the tries.
    if (bothWays && attempt < MAX_ATTEMPTS / 2 && new Set(set.map((c) => c.centreFirst)).size < 2) continue;
    if (wadoAlternatives(centre, set, index.links).length === 0) return set;
  }
  return null;
}

/** The day's three puzzles at the index's level, easy to hard. */
export function generateWado(index: WadoIndex, day: string): WadoDay {
  const { level, centres } = index;
  const puzzles: WadoPuzzle[] = [];
  if (centres.length === 0) return { day, level, puzzles };
  // Each day takes the next three centres of the rotation (three different ones, as the list has more than three).
  const perDay = Math.min(WADO_PER_DAY, centres.length);
  for (let slot = 0; slot < perDay; slot += 1) {
    const centre = centres[rotationIndex(centres.length, dayNumber(day) * WADO_PER_DAY + slot, `wado|${level}`)];
    const seed = dailySeed(day, 'wado', level, 0, slot);
    const set = randomSet(index, centre, WINDOWS[slot], seed) ?? index.fallback.get(centre)!;
    // Arrows in a seeded order, so the before and after ones mix.
    puzzles.push(makePuzzle(index, centre, createRandom(seed ^ 0x5bd1e995).shuffle(set)));
  }
  puzzles.sort((a, b) => difficulty(b) - difficulty(a));
  return { day, level, puzzles };
}

/** How many days the rotation takes before a centre comes back at this level. */
export const wadoCycleDays = (index: WadoIndex): number => Math.floor(index.centres.length / WADO_PER_DAY);
