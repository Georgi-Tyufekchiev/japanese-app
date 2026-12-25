import type { WordKnowledge } from '@/types/kanji';

import { clearFinds } from './clearPatterns';
import { canonicalPatternId } from './grammarPatterns';
import type { FeedLine } from './reelsFeed';
import { lineKey } from './songReach';

/**
 * What the lines of the learner's songs are made of, for Stats' "In your songs" (docs/stats.md): how many distinct lines
 * each kanji, word and grammar pattern is in, and how much of that the learner knows. Pure.
 */

export type MetKind = 'kanji' | 'words' | 'grammar';
export const MET_KINDS: readonly MetKind[] = ['kanji', 'words', 'grammar'];

/** The items named as not known yet, and what the tick counts in. */
export const NEXT_COUNT = 5;

/** One song: per item (a kanji, a word id, a pattern id, all as text), the distinct lines it is in. */
export type SongCounts = Record<MetKind, Map<string, number>>;

export interface MetCount {
  key: string;
  lines: number;
  songs: number;
}

export interface MetItem extends MetCount {
  state: WordKnowledge;
}

const KANJI = /\p{Script=Han}/gu;

export function countSong(lines: readonly FeedLine[]): SongCounts {
  const counts: SongCounts = { kanji: new Map(), words: new Map(), grammar: new Map() };
  const seen = new Set<string>();
  const add = (kind: MetKind, keys: Iterable<string>) => {
    for (const key of new Set(keys)) counts[kind].set(key, (counts[kind].get(key) ?? 0) + 1);
  };
  for (const line of lines) {
    if (!line.jp) continue;
    const text = lineKey(line.text);
    if (seen.has(text)) continue;
    seen.add(text);
    add('kanji', (text.match(KANJI) ?? []).filter((c) => c !== '々'));
    add(
      'words',
      line.pieces.flatMap((p) => (p.kind === 'word' && p.wordId !== null && !p.uncertain ? [String(p.wordId)] : [])),
    );
    const tagged = new Set(line.pieces.flatMap((p) => p.patterns ?? []));
    add('grammar', [...tagged].filter((id) => clearFinds(id, line.pieces).length > 0).map(canonicalPatternId));
  }
  return counts;
}

/** The songs together, the most met first; ties by songs, then by key, so the order never changes by itself. */
export function totalCounts(songs: readonly SongCounts[]): Record<MetKind, MetCount[]> {
  const total = (kind: MetKind): MetCount[] => {
    const items = new Map<string, MetCount>();
    for (const song of songs) {
      for (const [key, lines] of song[kind]) {
        const item = items.get(key);
        if (item) {
          item.lines += lines;
          item.songs++;
        } else items.set(key, { key, lines, songs: 1 });
      }
    }
    return [...items.values()].sort((a, b) => b.lines - a.lines || b.songs - a.songs || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  };
  return { kanji: total('kanji'), words: total('words'), grammar: total('grammar') };
}

export interface Coverage {
  /** Of all the times an item is met, the share that is known, 0-100, rounded down. */
  percent: number;
  /** The same if the next ones were known too. */
  withNext: number;
  /** The most met that aren't known. */
  next: MetItem[];
}

/** `items` in `totalCounts`' order. Null when nothing of the kind is met. */
export function coverage(items: readonly MetItem[]): Coverage | null {
  let total = 0;
  let known = 0;
  for (const item of items) {
    total += item.lines;
    if (item.state === 'known') known += item.lines;
  }
  if (total === 0) return null;
  const next = items.filter((item) => item.state !== 'known').slice(0, NEXT_COUNT);
  const added = next.reduce((sum, item) => sum + item.lines, 0);
  return { percent: Math.floor((100 * known) / total), withNext: Math.floor((100 * (known + added)) / total), next };
}
