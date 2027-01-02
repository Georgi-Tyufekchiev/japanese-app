/**
 * One short practice round (docs/pc-reader.md): up to three sentences, a missed one once more at the end. Plain data
 * and a pure reducer: nothing is graded, logged or stored, and the whole round can be kept in memory for Back.
 */
import { stripRuby } from '@/utils/ruby';
import type { GrammarPattern } from '@/utils/grammarPatterns';

import type { Example, Familiar } from './familiar';
import { canAsk } from './prompts';

export const ROUND_ITEMS = 3;
/** A longer sentence tests reading, not the pattern. */
const LONGEST = 45;

export interface Item {
  example: Example;
  /** The pattern's own example, written by the app's author tool: marked ✦. */
  own?: boolean;
  /** The line the learner came from. */
  origin?: boolean;
}

export type Verdict = 'got' | 'again' | 'skip';

export interface Round {
  patternId: string;
  items: Item[];
  /** Item numbers in the order they are asked; a missed one is added again at the end. */
  queue: number[];
  at: number;
  revealed: boolean;
  /** Each item's first answer. */
  verdicts: (Verdict | null)[];
}

export type RoundAction = { type: 'reveal' } | { type: Verdict } | { type: 'retry'; items: Item[] } | { type: 'leave' };

export const startRound = (patternId: string, items: readonly Item[]): Round => ({
  patternId,
  items: items.slice(0, ROUND_ITEMS),
  queue: items.slice(0, ROUND_ITEMS).map((_, i) => i),
  at: 0,
  revealed: false,
  verdicts: items.slice(0, ROUND_ITEMS).map(() => null),
});

/** The item being asked, or null at the end. */
export const currentItem = (round: Round): Item | null => round.items[round.queue[round.at]] ?? null;

export function roundReducer(round: Round, action: RoundAction): Round | null {
  if (action.type === 'leave') return null;
  if (action.type === 'retry') return startRound(round.patternId, action.items);
  const index = round.queue[round.at];
  if (index === undefined) return round;
  if (action.type === 'reveal') return { ...round, revealed: true };
  if (action.type !== 'skip' && !round.revealed) return round;
  const first = round.queue.indexOf(index) === round.at;
  const verdicts = first ? round.verdicts.map((v, i) => (i === index ? (action.type as Verdict) : v)) : round.verdicts;
  const queue = action.type === 'again' && first ? [...round.queue, index] : round.queue;
  return { ...round, queue, verdicts, at: round.at + 1, revealed: false };
}

export const countVerdicts = (round: Round): Record<Verdict, number> => ({
  got: round.verdicts.filter((v) => v === 'got').length,
  again: round.verdicts.filter((v) => v === 'again').length,
  skip: round.verdicts.filter((v) => v === 'skip').length,
});

/** "2 got it · 1 again". */
export function roundSummary(round: Round): string {
  const n = countVerdicts(round);
  return [n.got ? `${n.got} got it` : '', n.again ? `${n.again} again` : '', n.skip ? `${n.skip} skipped` : ''].filter(Boolean).join(' · ');
}

/**
 * The moment of this text whose English is a person's: a line's English is the answer, so never the AI's, and never
 * borrowed onto another moment's key.
 */
function answerable(example: Example): Example | null {
  if (example.english?.trim() && !example.englishAi) return example;
  const other = example.occurrences.find((m) => m.english?.trim() && !m.englishAi);
  if (!other) return null;
  return {
    ...example,
    english: other.english,
    englishAi: false,
    source: other.source,
    sourceId: other.sourceId,
    url: other.url,
    keys: other.keys,
    clipKey: other.keys[0],
    savedKey: other.keys[0],
  };
}

/** The words alone: case, punctuation and the kind of apostrophe make no other answer. */
const answerWords = (example: Example) =>
  (example.english ?? '').normalize('NFKC').toLowerCase().replace(/['’‘]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Whether two examples ask the same thing: one sentence, or two wordings with one English. */
const sameAsk = (a: Example, b: Example) => a.key === b.key || answerWords(a) === answerWords(b);

/**
 * The sentences of a round, at most three: ones not already on the page first, the learner's before the corpus's; the
 * pattern's own example only to fill a gap, and the line the learner came from last. No two ask the same thing, nor
 * what was `done` in the round before.
 */
export function chooseItems(pattern: GrammarPattern, found: Familiar, own: Example | null, done: readonly Example[] = []): Item[] {
  const usable = (example: Example | null): Example[] => {
    if (!example || example.uncertain || example.breakdown.text.length > LONGEST || !canAsk(pattern.id, example.breakdown.pieces, example.highlight)) return [];
    const ready = answerable(example);
    return ready && !done.some((e) => sameAsk(e, ready)) ? [ready] : [];
  };
  const unshown = found.more.flatMap(usable);
  const others: Item[] = [
    ...unshown.filter((e) => e.clipKey !== null),
    ...unshown.filter((e) => e.clipKey === null),
    ...found.mine.flatMap(usable),
    ...usable(found.other),
  ]
    .filter((e) => e.key !== found.origin?.key)
    .map((example) => ({ example }));
  const unique = others.filter(({ example }, i) => others.findIndex((o) => sameAsk(o.example, example)) === i).slice(0, ROUND_ITEMS);
  const asked = (example: Example) => [...done, ...unique.map((item) => item.example)].some((e) => sameAsk(e, example));
  const from = usable(found.origin).filter((example) => !asked(example));
  // The learner's own line before one the AI wrote, when both would ask the same.
  const ownRepeats = (example: Example) => asked(example) || example.key === found.origin?.key || from.some((e) => sameAsk(e, example));
  if (unique.length < ROUND_ITEMS && own && !ownRepeats(own) && canAsk(pattern.id, own.breakdown.pieces, own.highlight)) {
    unique.push({ example: own, own: true });
  }
  if (unique.length < ROUND_ITEMS) unique.push(...from.map((example) => ({ example, origin: true })));
  return unique;
}

/** What the opening button says, or null when there is nothing to ask. */
export const practiceLabel = (items: readonly Item[]): string | null =>
  items.length === 0 ? null : items.every((item) => item.origin) ? 'Try this line' : 'Try another example';

/** The pattern's own example as text, to break down. */
export const ownText = (pattern: GrammarPattern): string => stripRuby(pattern.example.ja);
