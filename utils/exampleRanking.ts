import type { WordKnowledge } from '@/types/kanji';

import type { Piece } from './sentence';
import { dayIndex } from './today';

/**
 * The choice of example sentences for a word, a pattern or a probe (docs/example-sentences.md 5): pure, so the phone,
 * the tests and Onigi Reader share it. The database side (what the learner knows, the candidates) is
 * `services/db/examples.ts`.
 *
 * Saved lines come first on every page (they have their own row or their own query); this ranks the corpus lines:
 * those in the length band, then the fewest words the learner can't read yet, then the fewest unstarted kanji, then
 * the higher `quality`, then the length closest to the target, then the lower id. Near-duplicates are dropped.
 */

/** The length band the ETL keeps and the pages prefer, in characters (`BAND` in `scripts/etl/sentenceScore.js`). */
export const EXAMPLE_BAND = { min: 8, max: 30, target: 16 } as const;

/** A known word's card back picks among this many of the best lines, by day (5.4). */
export const CARD_ROTATION = 3;

/** `sentences.flags` bit for a proverb or saying (the ETL's `FLAGS.proverb`); also set on a few fragments, so only a quiet tag. */
export const FLAG_PROVERB = 1;

/** Whether a sentence's stored flags say proverb. */
export function isProverb(flags: number | undefined): boolean {
  return flags !== undefined && (flags & FLAG_PROVERB) !== 0;
}

/**
 * `sentences.flags` bit for a line written by an AI for a word the corpus has no sentence for (the ETL's `FLAGS.ai`,
 * `scripts/etl/aiSentences.js`; docs/tatoeba.md 8.6). Such a line is only ever that word's example (word page, word
 * pane, card back), shown with an amber ✦; every other sentence query leaves it out with `NOT_AI_SQL`.
 */
export const FLAG_AI = 256;

/** Whether a sentence's stored flags say it was written by an AI. */
export function isAiExample(flags: number | undefined): boolean {
  return flags !== undefined && (flags & FLAG_AI) !== 0;
}

/** The SQL condition that leaves AI-written lines out, for a `sentences` table under `alias` (or none). */
export function notAiSql(alias?: string): string {
  return `(${alias ? `${alias}.` : ''}flags & ${FLAG_AI}) = 0`;
}

/** What an AI-written example says to a screen reader, before the English. */
export const AI_EXAMPLE_LABEL = 'AI-written example';

/** What the ranking needs to know about the learner. */
export interface LearnerView {
  /** The knowledge of the words in the candidates (a word not in the map counts as new). */
  knowledge: ReadonlyMap<number, WordKnowledge>;
  /** Kanji ids (code points) the learner has started writing. */
  startedKanji: ReadonlySet<number>;
}

/** A corpus line with its breakdown, ready to rank. */
export interface ExampleCandidate {
  id: number;
  japanese: string;
  /** `sentences.quality`, 0-100 (a line without one counts as 0). */
  quality?: number;
  pieces: readonly Piece[];
}

const KANJI = /\p{Script=Han}/u;

/**
 * Two lines with the same key are one sentence for the learner (誰かいる？ and 誰かいるの？). The same rule as the ETL's
 * (`nearDuplicateKey` in `scripts/etl/sentenceScore.js`; a test checks the two agree).
 */
export function nearDuplicateKey(japanese: string): string {
  return japanese
    .normalize('NFKC')
    .replace(/[。、！？!?「」『』\s・…]/g, '')
    .replace(/(よね|かな|よ|ね|の|わ|な|ぞ|さ)+$/, '');
}

/** Whether a line is inside the length band (in characters), optionally with a narrower top. */
export function inExampleBand(japanese: string, max: number = EXAMPLE_BAND.max): boolean {
  const length = japanese.length;
  return length >= EXAMPLE_BAND.min && length <= max;
}

/** How many kanji of `text` the learner has not started. */
export function unstartedKanji(text: string, started: ReadonlySet<number>): number {
  let count = 0;
  for (const ch of text) if (KANJI.test(ch) && !started.has(ch.codePointAt(0) ?? 0)) count += 1;
  return count;
}

/** The ids of the words in `pieces` that are written with a kanji: the only ones that can be unknown (see `unknownWords`). */
export function kanjiWordIds(pieces: readonly Piece[], exceptWordId?: number): number[] {
  return pieces.flatMap((p) => (p.kind === 'word' && p.match.word.id !== exceptWordId && KANJI.test(p.text) ? [p.match.word.id] : []));
}

/**
 * How many words of a line the learner can't read yet: words other than `exceptWordId` that are new (not learning,
 * not known) and written with a kanji they haven't started.
 */
export function unknownWords(pieces: readonly Piece[], view: LearnerView, exceptWordId?: number): number {
  let count = 0;
  for (const p of pieces) {
    if (p.kind !== 'word' || p.match.word.id === exceptWordId) continue;
    if (unstartedKanji(p.text, view.startedKanji) > 0 && (view.knowledge.get(p.match.word.id) ?? 'new') === 'new') count += 1;
  }
  return count;
}

export interface RankOptions {
  /** The word the lines are for: not counted among the unknown ones. */
  exceptWordId?: number;
  /** Keys (`nearDuplicateKey`) already shown, such as the learner's saved lines on the same page. */
  seenKeys?: Iterable<string>;
  /** The top of the band (a drill may allow fewer characters than the band's 30). */
  bandMax?: number;
}

/**
 * Orders the candidates for the learner and drops near-duplicates (the better one stays). Stable: the same candidates
 * and the same learner give the same order. Returns all of them; the caller takes the first few.
 */
export function rankExamples<T extends ExampleCandidate>(candidates: readonly T[], view: LearnerView, options: RankOptions = {}): T[] {
  const bandMax = options.bandMax ?? EXAMPLE_BAND.max;
  const scored = candidates.map((candidate) => ({
    candidate,
    band: inExampleBand(candidate.japanese, bandMax) ? 0 : 1,
    unknown: unknownWords(candidate.pieces, view, options.exceptWordId),
    unstarted: unstartedKanji(candidate.japanese, view.startedKanji),
    quality: candidate.quality ?? 0,
    distance: Math.abs(candidate.japanese.length - EXAMPLE_BAND.target),
  }));
  scored.sort(
    (a, b) =>
      a.band - b.band ||
      a.unknown - b.unknown ||
      a.unstarted - b.unstarted ||
      b.quality - a.quality ||
      a.distance - b.distance ||
      a.candidate.id - b.candidate.id,
  );
  const seen = new Set(options.seenKeys ?? []);
  const kept: T[] = [];
  for (const { candidate } of scored) {
    const key = nearDuplicateKey(candidate.japanese);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(candidate);
  }
  return kept;
}

/**
 * The line for a card back from the ranked ones: the best while the word is not known; once it is, the day picks one
 * of the best `CARD_ROTATION` (a known word is seen in more than one sentence), the same all day for that word.
 */
export function pickForCard<T>(ranked: readonly T[], wordId: number | undefined, known: boolean, today: string): T | null {
  if (ranked.length === 0) return null;
  if (!known || wordId === undefined) return ranked[0];
  const among = Math.min(CARD_ROTATION, ranked.length);
  return ranked[dayIndex(`${today}#${wordId}`, among)];
}
