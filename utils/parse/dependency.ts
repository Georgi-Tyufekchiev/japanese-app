import type { Morpheme } from '@/utils/parse/lattice';

/**
 * The structure of a sentence from its morphemes (docs/breakdown.md 6.6): the phrases (bunsetsu) and which phrase each
 * depends on. Two small learned models, both averaged perceptrons trained on UD Japanese-GSD by
 * `npm run parser:train` (scripts/parser/):
 * - the splitter decides, before each morpheme, whether a new phrase starts;
 * - the attacher goes left to right over the phrases keeping a stack of those still waiting for their head, and for the
 *   phrase on top of the stack decides whether it depends on the phrase just read (then it leaves the stack, and the next
 *   one is asked) or not (the new phrase joins the stack). Everything attaches to the right and nothing crosses, as in
 *   Japanese.
 * Pure and shared; the weights come from morph.db (services/db/morph.ts), so only Onigi Reader has them for now.
 */

export interface StructureWeights {
  /** Feature -> weight of "a phrase starts here". */
  split: ReadonlyMap<string, number>;
  /** Feature -> weight of "the phrase on the stack depends on the new one". */
  attach: ReadonlyMap<string, number>;
}

/** A phrase: morphemes `first` to `last`, characters `start` to `end` (UTF-16 offsets in the text), and its head phrase. */
export interface Phrase {
  first: number;
  last: number;
  start: number;
  end: number;
  /** Index of the phrase this one depends on; -1 for the phrase that ends the sentence. */
  head: number;
}

const FUNCTION_POS = new Set(['助詞', '助動詞', '補助記号', '空白']);
const pos2 = (m: Morpheme | undefined): string => (m ? m.pos.slice(0, 2).join('-') : '^');
const pos1 = (m: Morpheme | undefined): string => (m ? (m.pos[0] ?? '') : '^');
const surface = (m: Morpheme | undefined): string => (m ? m.surface : '^');
const isPunctuation = (m: Morpheme): boolean => m.pos[0] === '補助記号';

/** Features of "a phrase starts before morpheme i" (i >= 1). */
export function splitFeatures(m: readonly Morpheme[], i: number): string[] {
  const b2 = m[i - 2];
  const b1 = m[i - 1];
  const c0 = m[i];
  const a1 = m[i + 1];
  const p = (x: Morpheme | undefined) => pos2(x);
  return [
    'bias',
    `p0=${p(c0)}`,
    `p-1=${p(b1)}`,
    `p+1=${p(a1)}`,
    `p-1,p0=${p(b1)},${p(c0)}`,
    `p-2,p-1,p0=${p(b2)},${p(b1)},${p(c0)}`,
    `p-1,p0,p+1=${p(b1)},${p(c0)},${p(a1)}`,
    `s0=${surface(c0)}`,
    `s-1=${surface(b1)}`,
    `s-1,s0=${surface(b1)},${surface(c0)}`,
    `s-1,p0=${surface(b1)},${p(c0)}`,
    `p-1,s0=${p(b1)},${surface(c0)}`,
    `l0=${c0.lemma}`,
    `l-1,l0=${b1?.lemma ?? '^'},${c0.lemma}`,
    `f-1,p0=${b1?.cForm ?? '^'},${p(c0)}`,
    `t-1,p0=${b1?.cType ?? '^'},${p(c0)}`,
    `p0,f0=${p(c0)},${c0.cForm}`,
    `p-1,p0,s+1=${p(b1)},${p(c0)},${surface(a1)}`,
    `s-1,s0,s+1=${surface(b1)},${surface(c0)},${surface(a1)}`,
    `s-2,s-1,s0=${surface(b2)},${surface(b1)},${surface(c0)}`,
    `s-1,l0,p+1=${surface(b1)},${c0.lemma},${p(a1)}`,
    `s-1,l0,s+1=${surface(b1)},${c0.lemma},${surface(a1)}`,
    `p-2,s-1,p0=${p(b2)},${surface(b1)},${p(c0)}`,
    `p-1,p0,p+1,p+2=${p(b1)},${p(c0)},${p(a1)},${p(m[i + 2])}`,
    `s0,s+1=${surface(c0)},${surface(a1)}`,
  ];
}

interface PhraseInfo {
  /** The morpheme that carries the meaning: the last one that is not a particle, auxiliary or punctuation. */
  head: Morpheme;
  /** The first morpheme (the verb of 食べている). */
  first: Morpheme;
  /** The last morpheme that is not punctuation: the particle or ending that says how the phrase attaches. */
  tail: Morpheme;
  /** The one before the tail. */
  beforeTail: Morpheme | undefined;
  /** The surfaces of the particles and endings after the head. */
  ending: string;
  comma: boolean;
  size: number;
}

function describe(m: readonly Morpheme[], first: number, last: number): PhraseInfo {
  let end = last;
  let comma = false;
  while (end > first && isPunctuation(m[end])) {
    if (/[、,，]/.test(m[end].surface)) comma = true;
    end -= 1;
  }
  let head = end;
  while (head > first && FUNCTION_POS.has(pos1(m[head]))) head -= 1;
  const ending = m
    .slice(head + 1, end + 1)
    .map((x) => x.surface)
    .join('');
  return { head: m[head], first: m[first], tail: m[end], beforeTail: end > first ? m[end - 1] : undefined, ending, comma, size: last - first + 1 };
}

/** Features of one phrase as the one that waits (`t`) or the one that is read (`k`). */
function phraseFeatures(prefix: 't' | 'k', info: PhraseInfo): string[] {
  const { head, first, tail, beforeTail, ending, comma, size } = info;
  return [
    `${prefix}.hp=${pos2(head)}`,
    `${prefix}.hl=${head.lemma}`,
    `${prefix}.hs=${head.surface}`,
    `${prefix}.fp=${pos2(first)}`,
    `${prefix}.fl=${first.lemma}`,
    `${prefix}.tail=${tail.surface}`,
    `${prefix}.tp=${pos2(tail)}`,
    `${prefix}.tf=${pos1(tail)},${tail.cForm}`,
    `${prefix}.bt=${surface(beforeTail)},${tail.surface}`,
    `${prefix}.end=${ending}`,
    `${prefix}.comma=${comma}`,
    `${prefix}.size=${Math.min(size, 6)}`,
  ];
}

/** Features of "the waiting phrase depends on the one just read". `between`: phrases still waiting above it. */
function attachFeatures(
  waiting: PhraseInfo,
  current: PhraseInfo,
  distance: number,
  waitingAbove: number,
  next: PhraseInfo | null,
  previous: PhraseInfo | null,
  givenEndings: readonly string[],
  waitingGiven: readonly string[],
  below: PhraseInfo | null,
): string[] {
  const d = Math.min(distance, 6);
  const tEnd = waiting.ending || '∅';
  const kEnd = current.ending || '∅';
  const out = [
    'bias',
    ...phraseFeatures('t', waiting),
    ...phraseFeatures('k', current),
    `d=${d}`,
    `above=${Math.min(waitingAbove, 4)}`,
    `d,tend=${d},${tEnd}`,
    `d,tp=${d},${pos2(waiting.tail)}`,
    `tend,khp=${tEnd},${pos2(current.head)}`,
    `tend,khl=${tEnd},${current.head.lemma}`,
    `tend,kend=${tEnd},${kEnd}`,
    `tend,kend,d=${tEnd},${kEnd},${d}`,
    `ttail,khp,ktail=${waiting.tail.surface},${pos2(current.head)},${pos2(current.tail)}`,
    `thl,tend,khl=${waiting.head.lemma},${tEnd},${current.head.lemma}`,
    `thp,tend,khp=${pos2(waiting.head)},${tEnd},${pos2(current.head)}`,
    `tcomma,khp=${waiting.comma},${pos2(current.head)}`,
    `tcomma,d=${waiting.comma},${d}`,
    `tend,kcf=${tEnd},${current.tail.cForm}`,
    `thl,khl=${waiting.head.lemma},${current.head.lemma}`,
    `tfp,kfp=${pos2(waiting.first)},${pos2(current.first)}`,
    `next=${pos2(next?.first)}`,
    `next,tend=${pos2(next?.first)},${tEnd}`,
    `prev,tend=${previous?.ending || '∅'},${tEnd}`,
  ];
  // The case particles this phrase already has as dependents: a second を or が is unlikely.
  out.push(`given=${givenEndings.length}`, `t.given=${waitingGiven.length}`);
  for (const e of waitingGiven.slice(-2)) out.push(`t.child=${e}`, `t.child,tend=${e},${tEnd}`);
  if (below) out.push(`below,tend=${below.ending || '∅'},${tEnd}`, `below,kend=${below.ending || '∅'},${kEnd}`, `below,khp=${below.ending || '∅'},${pos2(current.head)}`);
  else out.push('nobelow');
  if (givenEndings.includes(waiting.ending)) out.push(`again,tend=${tEnd}`);
  for (const e of givenEndings.slice(-3)) out.push(`k.given=${e}`, `k.given,tend=${e},${tEnd}`);
  return out;
}

const total = (weights: ReadonlyMap<string, number>, features: readonly string[]): number => {
  let sum = 0;
  for (const f of features) sum += weights.get(f) ?? 0;
  return sum;
};

/** Where each phrase starts: morpheme indexes, the first always 0. */
export function splitIntoPhrases(m: readonly Morpheme[], weights: StructureWeights): number[] {
  const starts = m.length > 0 ? [0] : [];
  for (let i = 1; i < m.length; i += 1) if (total(weights.split, splitFeatures(m, i)) > 0) starts.push(i);
  return starts;
}

/** The state the attacher sees at each step, used both to train it and to run it. */
export interface AttachStep {
  features: string[];
  /** The phrase waiting (top of the stack). */
  waiting: number;
  current: number;
}

/**
 * Runs the attacher over phrases that start at `starts` (morpheme indexes). `decide` answers each question (given the
 * features, the waiting and the current phrase): the learned model at runtime, the gold tree when training.
 */
export function attachPhrases(
  m: readonly Morpheme[],
  starts: readonly number[],
  decide: (step: AttachStep) => boolean,
): Phrase[] {
  const spans = starts.map((first, k) => ({ first, last: (starts[k + 1] ?? m.length) - 1 }));
  const infos = spans.map((s) => describe(m, s.first, s.last));
  const phrases: Phrase[] = spans.map((s) => ({
    first: s.first,
    last: s.last,
    start: m[s.first].start,
    end: m[s.last].start + m[s.last].surface.length,
    head: -1,
  }));
  const stack: number[] = [];
  const given: string[][] = spans.map(() => []);
  for (let k = 0; k < phrases.length; k += 1) {
    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      const last = k === phrases.length - 1;
      const features = attachFeatures(
        infos[top],
        infos[k],
        k - top,
        stack.length - 1,
        infos[k + 1] ?? null,
        infos[top - 1] ?? null,
        given[k],
        given[top],
        stack.length > 1 ? infos[stack[stack.length - 2]] : null,
      );
      // Whatever is still waiting when the sentence ends depends on its last phrase.
      if (!last && !decide({ features, waiting: top, current: k })) break;
      if (last) decide({ features, waiting: top, current: k });
      stack.pop();
      phrases[top].head = k;
      given[k].push(infos[top].ending);
    }
    stack.push(k);
  }
  return phrases;
}

/** The phrases of a sentence and their heads, from its morphemes. */
export function parsePhrases(m: readonly Morpheme[], weights: StructureWeights): Phrase[] {
  if (m.length === 0) return [];
  return attachPhrases(m, splitIntoPhrases(m, weights), ({ features }) => total(weights.attach, features) > 0);
}

/** A phrase of a broken-down sentence: where it is in the text (UTF-16 offsets) and the phrase it depends on (-1: the last). */
export interface SentencePhrase {
  start: number;
  end: number;
  head: number;
}

/**
 * The phrases as a breakdown shows them. A breakdown piece can reach across a phrase boundary (it folds helpers into the
 * verb: 食べ|て|いる is one word), so the phrases it touches are joined, and every arc is carried over to the joined ones.
 */
export function phrasesForPieces(phrases: readonly Phrase[], pieces: readonly { start: number; text: string }[]): SentencePhrase[] {
  const group = phrases.map((_, i) => i);
  const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i])));
  for (const piece of pieces) {
    const end = piece.start + piece.text.length;
    const touched = phrases.flatMap((p, i) => (p.start < end && p.end > piece.start ? [i] : []));
    for (const i of touched.slice(1)) group[find(i)] = find(touched[0]);
  }
  const roots = [...new Set(phrases.map((_, i) => find(i)))].sort((a, b) => a - b);
  const index = new Map(roots.map((root, at) => [root, at]));
  const merged: SentencePhrase[] = roots.map(() => ({ start: Infinity, end: -Infinity, head: -1 }));
  phrases.forEach((p, i) => {
    const mine = index.get(find(i)) ?? 0;
    merged[mine].start = Math.min(merged[mine].start, p.start);
    merged[mine].end = Math.max(merged[mine].end, p.end);
    const theirs = p.head < 0 ? -1 : (index.get(find(p.head)) ?? -1);
    if (theirs !== mine && theirs >= 0) merged[mine].head = theirs;
  });
  return merged;
}
