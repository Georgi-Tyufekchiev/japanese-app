import type { Spelled } from '@/utils/conjugation';
import { createRandom, type Random } from '@/utils/daily/seed';
import { alsoRightBefore, buildFormChoices, buildParticleChoices, drillPoints, followedByNoun, formPattern, isFitSentence, type Choices } from '@/utils/grammarDrill';
import { getPattern } from '@/utils/grammarPatterns';
import { cutIsSure } from '@/utils/learningEvidence';
import type { Piece } from '@/utils/sentence';

/**
 * One session of the lesson grammar drill (docs/grammar-drill.md, Session): which sentences, which point of each is
 * blanked, in which order. Pure and seeded: the service (services/db/grammarDrill.ts) brings the sentences broken down,
 * the misses and when each pattern was last practised.
 */

/** Items per session, with no setting; a short pool gives a short session, never padding. */
export const GRAMMAR_DRILL_LENGTH = 10;
/** Items per pattern in a session. */
export const GRAMMAR_DRILL_PER_PATTERN = 2;
/** Items that blank a missed pattern. */
export const GRAMMAR_DRILL_MISS_ITEMS = 3;
/** The share of items lesson N gets at least, when it has drillable patterns. */
export const GRAMMAR_DRILL_LESSON_SHARE = 0.3;
/** With fewer lesson-words sentences than this, a pattern takes the JLPT augmentation's too, or one sentence comes every time. */
export const GRAMMAR_DRILL_FEW = 5;
/** Positions between a pattern's two items, at least: never twice in a row, and at least two other items between. */
export const GRAMMAR_DRILL_PATTERN_GAP = 3;

/**
 * Where a sentence comes from, in the order the drill takes them for a pattern: the learner's lesson-notes lines, the
 * corpus with the lesson words of lessons 1..N, the corpus with the JLPT augmentation, the pattern's own example (✦).
 */
export type GrammarDrillSource = 'notes' | 'lesson' | 'jlpt' | 'example';

const TIER: Readonly<Record<GrammarDrillSource, number>> = { notes: 0, lesson: 1, jlpt: 2, example: 3 };

/** A sentence the session may use, broken down. */
export interface GrammarDrillSentence {
  /** `s:<sentence id>`, `n:<lesson-notes key>` or `e:<pattern id>`: what Again leaves out. */
  key: string;
  source: GrammarDrillSource;
  /** The sentence as shown (no bracket readings). */
  text: string;
  pieces: Piece[];
  /** The English line (the clue of a form item); null for a notes line. */
  english: string | null;
  /** Its grammar patterns (the pool's `p`, or detected): how rich it is. */
  patterns: readonly string[];
  /**
   * Per particle blank (its piece index), the particles the corpus attests in that slot instead of the answer (never
   * offered). A particle blank missing here is not asked (a stale pool entry: its index or answer moved).
   */
  attested: ReadonlyMap<number, readonly string[]>;
}

/** One question, with what the screen needs. */
export interface GrammarDrillItem {
  key: string;
  source: GrammarDrillSource;
  kind: 'particle' | 'form';
  /** The pattern the answer is recorded for (`recordPracticeAnswer({ format: 'grammar', patternId })`). */
  patternId: string;
  /** The whole sentence, for the audio and the sentence shown after the answer. */
  text: string;
  pieces: Piece[];
  /** The blanked pieces (`index` .. `index + count - 1`) and where they are in `text`. */
  blank: { index: number; count: number; start: number; end: number };
  answer: string;
  /** 3 or 4, the answer among them, in the order to show. */
  choices: string[];
  english: string | null;
  /** A form item's hint: the dictionary form (or the noun before a blanked copula); null for a particle item. */
  hint: Spelled | null;
  /** The pattern's own example, not a human sentence: shown with the amber ✦. */
  ai: boolean;
}

export interface GrammarDrillSessionInput {
  lesson: number;
  sentences: readonly GrammarDrillSentence[];
  /** Missed patterns, the newest miss first (`getGrammarMisses`). */
  misses: readonly string[];
  /** Each pattern's latest grammar answer, ISO (`getGrammarLastPractised`); a pattern missing was never practised. */
  lastPractised: ReadonlyMap<string, string>;
  seed: number;
  /** Sentence keys to leave out (Again: this session's). */
  exclude?: Iterable<string>;
  length?: number;
}

interface Point {
  kind: 'particle' | 'form';
  patternId: string;
  index: number;
  count: number;
  answer: string;
  choices: Choices;
  hint: Spelled | null;
}

interface Candidate {
  sentence: GrammarDrillSentence;
  points: Point[];
  score: number;
}

const lessonOf = (id: string): number | null => getPattern(id)?.mnn ?? null;

/** The points of a sentence that can be asked at lesson `lesson`, each with its choices (in sentence order). */
function pointsOf(sentence: GrammarDrillSentence, lesson: number, rng: Random): Point[] {
  const points: Point[] = [];
  const id = sentence.key.startsWith('s:') ? Number(sentence.key.slice(2)) : null;
  if (id !== null && !isFitSentence(id)) return [];
  for (const point of drillPoints(sentence.pieces, lesson, sentence.english)) {
    if (!cutIsSure(sentence.pieces, point.index - 1, point.index + (point.kind === 'form' ? point.count : 1))) continue;
    if (point.kind === 'particle') {
      if (id !== null && !isFitSentence(id, point.answer)) continue;
      const attested = sentence.attested.get(point.index);
      if (!attested) continue;
      const alsoRight = alsoRightBefore(sentence.pieces, point.index, point.answer);
      const choices = buildParticleChoices({
        answer: point.answer,
        upTo: lesson,
        rng,
        fromNotes: sentence.source === 'notes',
        attested: (p) => attested.includes(p) || alsoRight.includes(p),
        nounAfter: followedByNoun(sentence.pieces, point.index),
      });
      if (choices) points.push({ kind: 'particle', patternId: point.patternId, index: point.index, count: 1, answer: point.answer, choices, hint: null });
    } else if (sentence.source !== 'notes') {
      const choices = buildFormChoices(point, lesson, rng, sentence.english);
      if (choices) points.push({ kind: 'form', patternId: formPattern(point.form), index: point.index, count: point.count, answer: point.answer, choices, hint: point.hint });
    }
  }
  // An example only drills its own pattern.
  return sentence.source === 'example' ? points.filter((p) => `e:${p.patternId}` === sentence.key) : points;
}

/** More distinct grammar points (all taught by lesson N) first; one of lesson N's is worth one more. */
function richness(sentence: GrammarDrillSentence, lesson: number): number {
  const lessons = [...new Set(sentence.patterns)].map(lessonOf).filter((m): m is number => m !== null && m <= lesson);
  return lessons.length + (lessons.includes(lesson) ? 1 : 0);
}

function toItem(sentence: GrammarDrillSentence, point: Point): GrammarDrillItem {
  const first = sentence.pieces[point.index];
  const last = sentence.pieces[point.index + point.count - 1];
  return {
    key: sentence.key,
    source: sentence.source,
    kind: point.kind,
    patternId: point.patternId,
    text: sentence.text,
    pieces: sentence.pieces,
    blank: { index: point.index, count: point.count, start: first.start, end: last.start + last.text.length },
    answer: point.choices.answer,
    choices: point.choices.choices,
    english: sentence.english,
    hint: point.hint,
    ai: sentence.source === 'example',
  };
}

/**
 * The sentences and their askable points, each point kept only in the best source that has its pattern (notes lines,
 * then lesson words, then the JLPT augmentation, which also joins when the lesson words give too few; an example only
 * for a pattern none of them has), in the seed's order.
 */
function candidatesOf(input: GrammarDrillSessionInput, rng: Random): Candidate[] {
  const exclude = new Set(input.exclude ?? []);
  const all = input.sentences
    .filter((s) => !exclude.has(s.key))
    .map((sentence) => ({ sentence, points: pointsOf(sentence, input.lesson, rng), score: richness(sentence, input.lesson) }));
  const best = new Map<string, number>();
  const lessonSentences = new Map<string, number>();
  for (const { sentence, points } of all) {
    if (sentence.source === 'example') continue;
    for (const id of new Set(points.map((p) => p.patternId))) {
      best.set(id, Math.min(best.get(id) ?? Infinity, TIER[sentence.source]));
      if (sentence.source === 'lesson') lessonSentences.set(id, (lessonSentences.get(id) ?? 0) + 1);
    }
  }
  const usable = (source: GrammarDrillSource, id: string): boolean => {
    if (source === 'example') return !best.has(id);
    if (best.get(id) === TIER[source]) return true;
    return source === 'jlpt' && best.get(id) === TIER.lesson && (lessonSentences.get(id) as number) < GRAMMAR_DRILL_FEW;
  };
  const kept = all
    .map((c) => ({ ...c, points: c.points.filter((p) => usable(c.sentence.source, p.patternId)) }))
    .filter((c) => c.points.length > 0);
  return rng.shuffle(kept);
}

/** How many items lesson N's patterns could fill at most: two per pattern, one per sentence, one example. */
function lessonCapacity(candidates: readonly Candidate[], lesson: number): number {
  const perPattern = new Map<string, number>();
  let sentences = 0;
  let example = 0;
  for (const { sentence, points } of candidates) {
    const ids = new Set(points.filter((p) => lessonOf(p.patternId) === lesson).map((p) => p.patternId));
    if (ids.size === 0) continue;
    if (sentence.source === 'example') {
      example = 1;
      continue;
    }
    sentences += 1;
    for (const id of ids) perPattern.set(id, (perPattern.get(id) ?? 0) + 1);
  }
  let byPattern = 0;
  for (const count of perPattern.values()) byPattern += Math.min(GRAMMAR_DRILL_PER_PATTERN, count);
  return Math.min(byPattern, sentences) + example;
}

/** The lesson-N items a session of `length` items needs: 30%, or as many as lesson N can fill. */
const lessonQuota = (length: number, capacity: number): number => Math.min(Math.ceil(GRAMMAR_DRILL_LESSON_SHARE * length), capacity);

/** A seeded pick, the richer sentences more often (never always the same one, so sentences rotate between rounds). */
function weightedPick(candidates: readonly Candidate[], rng: Random): Candidate {
  const weights = candidates.map((c) => (c.score + 1) ** 2);
  let at = rng.next() * weights.reduce((sum, w) => sum + w, 0);
  return candidates.find((_, i) => (at -= weights[i]) < 0) ?? candidates[candidates.length - 1];
}

/**
 * A session: up to `length` (10) items. The pattern of each item is chosen first (a missed one, newest miss first,
 * while misses have items left; else the one asked longest ago, never = oldest, lesson N's on a tie, else by the seed),
 * then one of its sentences (the richer more often). Misses get at most 3 items; lesson N at least 30% (or what fits),
 * spread through the round; at most 2 items per pattern, never close together; a sentence at most once; at most one
 * pattern example (✦). The round is never made shorter to keep lesson N's share.
 */
export function buildGrammarDrillSession(input: GrammarDrillSessionInput): GrammarDrillItem[] {
  const { lesson } = input;
  const length = input.length ?? GRAMMAR_DRILL_LENGTH;
  const rng = createRandom(input.seed);
  const candidates = candidatesOf(input, rng);
  const quota = lessonQuota(length, lessonCapacity(candidates, lesson));
  const missRank = new Map(input.misses.map((id, i) => [id, i]));
  const last = new Map(input.lastPractised);
  // The seed's order among patterns that are otherwise equal.
  const tie = new Map(rng.shuffle([...new Set(candidates.flatMap((c) => c.points.map((p) => p.patternId)))]).map((id, i) => [id, i]));
  const count = new Map<string, number>();
  const position = new Map<string, number>();
  const used = new Set<string>();
  let missItems = 0;
  let lessonItems = 0;
  let examples = 0;
  const items: GrammarDrillItem[] = [];

  for (let at = 0; at < length; at += 1) {
    const eligible = (p: Point) =>
      (count.get(p.patternId) ?? 0) < GRAMMAR_DRILL_PER_PATTERN &&
      at - (position.get(p.patternId) ?? -Infinity) >= GRAMMAR_DRILL_PATTERN_GAP &&
      (!missRank.has(p.patternId) || missItems < GRAMMAR_DRILL_MISS_ITEMS);
    const open = candidates.filter((c) => !used.has(c.sentence.key) && (c.sentence.source !== 'example' || examples === 0));
    let patterns = [...new Set(open.flatMap((c) => c.points.filter(eligible).map((p) => p.patternId)))];
    // Lesson N's share falls due evenly, so its forced items are never left to the end, side by side.
    const ofLesson = patterns.filter((id) => lessonOf(id) === lesson);
    if (lessonItems < Math.floor(((at + 1) * quota) / length) && ofLesson.length > 0) patterns = ofLesson;
    // A missed pattern first, while missed patterns may have more items.
    const missed = patterns.filter((id) => missRank.has(id));
    if (missed.length > 0) patterns = missed;
    const patternId = patterns.sort(
      (a, b) =>
        (missRank.get(a) ?? Infinity) - (missRank.get(b) ?? Infinity) ||
        (last.get(a) ?? '').localeCompare(last.get(b) ?? '') ||
        Number(lessonOf(b) === lesson) - Number(lessonOf(a) === lesson) ||
        (tie.get(a) as number) - (tie.get(b) as number),
    )[0];
    if (patternId === undefined) break;

    let having = open.filter((c) => c.points.some((p) => p.patternId === patternId));
    // While lesson N is still owed, an older point doesn't use up a sentence lesson N could be asked in.
    if (lessonOf(patternId) !== lesson && lessonItems < quota) {
      const spare = having.filter((c) => c.points.every((p) => lessonOf(p.patternId) !== lesson));
      if (spare.length > 0) having = spare;
    }
    const chosen = weightedPick(having, rng);
    const points = chosen.points.filter((p) => p.patternId === patternId);
    const point = points[rng.int(points.length)];
    items.push(toItem(chosen.sentence, point));
    used.add(chosen.sentence.key);
    count.set(patternId, (count.get(patternId) ?? 0) + 1);
    position.set(patternId, at);
    // Practised now: after every earlier answer (ISO dates sort before '~').
    last.set(patternId, `~${String(at).padStart(3, '0')}`);
    if (missRank.has(patternId)) missItems += 1;
    if (lessonOf(patternId) === lesson) lessonItems += 1;
    if (chosen.sentence.source === 'example') examples += 1;
  }
  return items;
}
