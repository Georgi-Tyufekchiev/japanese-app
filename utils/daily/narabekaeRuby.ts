import type { DailyLevel } from '@/types/daily';
import type { FuriganaSegment } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';

import { FUNCTION_POS } from './levels';
import { NARABEKAE_CHUNKS, type NarabekaeItem } from './narabekae';

/**
 * Narabekae's readings while playing (the learner's choice, 13 November 2026): furigana only over kanji above the
 * puzzle's level, on the sentence around the blanks and on each chunk; the reveal shows them all. Pure: the breakdown's
 * pieces give the readings, `kanjiLevels` (services/db/dailyWords.ts `getKanjiLevels`) the levels.
 */

const KANJI = /[㐀-鿿豈-﫿々]/u;

/** A segment keeps its reading when it holds a kanji harder than the level, or one on no list (null) or unknown. */
function aboveLevel(text: string, level: DailyLevel, kanjiLevels: ReadonlyMap<string, number | null>): boolean {
  for (const ch of text) {
    if (!KANJI.test(ch)) continue;
    const jlpt = kanjiLevels.get(ch);
    if (jlpt === undefined || jlpt === null || jlpt < level) return true;
  }
  return false;
}

/** Every character of the text with its segment: the pieces' furigana laid over `text`, plain where no piece reaches. */
function cover(text: string, pieces: readonly Piece[]): { from: number; to: number; reading?: string }[] {
  const out: { from: number; to: number; reading?: string }[] = [];
  let at = 0;
  const plain = (to: number) => {
    if (to > at) out.push({ from: at, to });
    at = Math.max(at, to);
  };
  for (const piece of pieces) {
    if (piece.kind === 'punctuation') continue;
    let pos = piece.start;
    if (pos < at) continue;
    plain(pos);
    for (const seg of piece.furigana) {
      const end = pos + seg.text.length;
      if (end > text.length || text.slice(pos, end) !== seg.text) break;
      out.push({ from: pos, to: end, reading: seg.reading });
      at = end;
      pos = end;
    }
  }
  plain(text.length);
  return out;
}

/** The segments for text[from, to) with readings kept only over kanji above the level; a cut segment loses its reading. */
function slice(
  text: string,
  covering: ReturnType<typeof cover>,
  from: number,
  to: number,
  level: DailyLevel,
  kanjiLevels: ReadonlyMap<string, number | null>,
): FuriganaSegment[] {
  const out: FuriganaSegment[] = [];
  for (const c of covering) {
    const a = Math.max(c.from, from);
    const b = Math.min(c.to, to);
    if (a >= b) continue;
    const whole = a === c.from && b === c.to;
    const part = text.slice(a, b);
    out.push(whole && c.reading && aboveLevel(part, level, kanjiLevels) ? { text: part, reading: c.reading } : { text: part });
  }
  return out;
}

export interface NarabekaeRuby {
  before: FuriganaSegment[];
  /** In shown order, as `item.chunks`. */
  chunks: FuriganaSegment[][];
  after: FuriganaSegment[];
}

/** The item's `before`, chunks and `after` as ruby segments. */
export function narabekaeRuby(
  item: Pick<NarabekaeItem, 'text' | 'before' | 'after' | 'chunks' | 'answer'>,
  pieces: readonly Piece[],
  level: DailyLevel,
  kanjiLevels: ReadonlyMap<string, number | null>,
): NarabekaeRuby {
  const { text } = item;
  const covering = cover(text, pieces);
  const starts: number[] = Array(NARABEKAE_CHUNKS).fill(0);
  let at = item.before.length;
  for (const shown of item.answer) {
    starts[shown] = at;
    at += item.chunks[shown].length;
  }
  return {
    before: slice(text, covering, 0, item.before.length, level, kanjiLevels),
    chunks: item.chunks.map((c, i) => slice(text, covering, starts[i], starts[i] + c.length, level, kanjiLevels)),
    after: slice(text, covering, text.length - item.after.length, text.length, level, kanjiLevels),
  };
}

/** The kanji of the items, for `getKanjiLevels`. */
export const itemKanji = (items: readonly Pick<NarabekaeItem, 'text'>[]): string[] => [
  ...new Set(items.flatMap((i) => [...i.text].filter((ch) => KANJI.test(ch)))),
];

export interface NarabekaeWord {
  id: number;
  /** The sentence numbers (1-based) it appears in. */
  sentences: number[];
}

/**
 * The words of the five sentences for the list after the game: word pieces only (grammar pieces carry most particles
 * and endings), without a word whose first sense is a particle, auxiliary, copula or conjunction, each once, in the
 * order of the sentences.
 */
export function narabekaeWords(sentences: readonly (readonly Piece[])[]): NarabekaeWord[] {
  const found = new Map<number, number[]>();
  sentences.forEach((pieces, n) => {
    for (const piece of pieces) {
      if (piece.kind !== 'word') continue;
      const word = piece.match.word;
      if (FUNCTION_POS.has(word.senses[0]?.pos[0] ?? '')) continue;
      const list = found.get(word.id);
      if (!list) found.set(word.id, [n + 1]);
      else if (!list.includes(n + 1)) list.push(n + 1);
    }
  });
  return [...found].map(([id, list]) => ({ id, sentences: list }));
}
