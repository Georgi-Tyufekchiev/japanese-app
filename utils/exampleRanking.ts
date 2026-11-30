import type { Word, WordKnowledge } from '@/types/kanji';

import { usuallyKana } from './grammarNotes';
import { findPattern, GRAMMAR_PATTERNS, type GrammarPattern } from './grammarPatterns';
import { kanaShare, type Piece } from './sentence';
import { dayIndex } from './today';

/**
 * The choice of example sentences for a word, a pattern or a probe (docs/example-sentences.md 5): pure, so the phone,
 * the tests and Onigi Reader share it. The database side (what the learner knows, the candidates) is
 * `services/db/examples.ts`.
 *
 * Saved lines come first on every page (they have their own row or their own query); this ranks the corpus lines:
 * those in the length band, then (for a word) those that write it in kanji as its card shows it, then the fewest hurdles
 * (words the learner can't read yet plus grammar beyond their lesson), then the fewest unstarted kanji, then the higher
 * `quality`, then the length closest to the target, then the lower id. Near-duplicates are dropped.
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
  /** The Minna no Nihongo lesson the learner is at (the `grammar` setting), or null when they haven't set one. */
  lesson: number | null;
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

/**
 * A word written in hiragana this common is easy for a beginner even when it is new: on Waller's N5 list, or among the
 * `EASY_CORE_RANK` most used words of everyday sentences (`core_rank`, scripts/etl/core.js). The 300 most used
 * written in kana are a beginner's words (もし, ずっと, すぐ, どんな, いっぱい, だから); past them come そんなに (371),
 * かなり (386), きっと (443), まま (449), ゆっくり (603), mostly N4 and N3, which a learner at lesson 10 has not met
 * (docs/example-sentences.md 5.1).
 */
export const EASY_CORE_RANK = 300;

/**
 * JMdict parts of speech (a word's first sense's first) of the small grammar words: particles (な, わ), prefixes and
 * suffixes (お, さん, たち), auxiliaries and the copula (なんです, ようだ). Never an unknown word: what is grammar in
 * them the patterns count (`unseenGrammar`). Set phrases and conjunctions (`exp`, `conj`: として, となると, について)
 * are not among them: the course's patterns name only some of those.
 */
const GRAMMAR_POS: ReadonlySet<string> = new Set(['prt', 'pref', 'suf', 'n-suf', 'aux', 'aux-v', 'aux-adj', 'cop']);

const HIRAGANA = /^[\p{Script=Hiragana}ー]+$/u;

/**
 * Whether a new word written in hiragana can still be read by a beginner: a common one (`EASY_CORE_RANK`) or a small
 * grammar word (`GRAMMAR_POS`).
 */
export function isEasyKanaWord(word: Pick<Word, 'vocabJlpt' | 'coreRank' | 'senses'>): boolean {
  if (word.vocabJlpt === 5 || (word.coreRank !== undefined && word.coreRank <= EASY_CORE_RANK)) return true;
  return GRAMMAR_POS.has(word.senses[0]?.pos[0] ?? '');
}

/** The grammar patterns a line uses, and the indexes of the pieces they cover. */
export interface LineGrammar {
  patterns: readonly GrammarPattern[];
  covered: ReadonlySet<number>;
}

/** The patterns of a line (as `patternsInLine`, not in course order) with the pieces they cover. */
export function lineGrammar(pieces: readonly Piece[]): LineGrammar {
  const patterns: GrammarPattern[] = [];
  const covered = new Set<number>();
  for (const pattern of GRAMMAR_PATTERNS) {
    const at = findPattern(pattern, pieces);
    if (at.length === 0) continue;
    patterns.push(pattern);
    for (const index of at) covered.add(index);
  }
  return { patterns, covered };
}

/**
 * The ids of the words in `pieces` that can be unknown (see `unknownWords`): those the knowledge query must cover. A
 * word not asked for counts as new.
 */
export function lookupWordIds(pieces: readonly Piece[], exceptWordId?: number): number[] {
  return pieces.flatMap((p) =>
    p.kind === 'word' && p.match.word.id !== exceptWordId && (KANJI.test(p.text) || (HIRAGANA.test(p.text) && !isEasyKanaWord(p.match.word)))
      ? [p.match.word.id]
      : [],
  );
}

/** The indexes of the pieces `unknownWords` counts. */
function unknownWordPieces(pieces: readonly Piece[], view: LearnerView, exceptWordId?: number, grammar?: LineGrammar): number[] {
  const found: number[] = [];
  let lines = grammar;
  pieces.forEach((p, index) => {
    if (p.kind !== 'word' || p.match.word.id === exceptWordId) return;
    if ((view.knowledge.get(p.match.word.id) ?? 'new') !== 'new') return;
    if (KANJI.test(p.text)) {
      if (unstartedKanji(p.text, view.startedKanji) > 0) found.push(index);
      return;
    }
    if (!HIRAGANA.test(p.text) || isEasyKanaWord(p.match.word)) return;
    // A word a grammar pattern covers (ために, らしい, かもしれない) is that pattern's to count.
    lines ??= lineGrammar(pieces);
    if (!lines.covered.has(index)) found.push(index);
  });
  return found;
}

/**
 * How many words of a line the learner can't read yet: words other than `exceptWordId` that are new (not learning,
 * not known) and either written with a kanji they haven't started, or written in hiragana and not easy (かなわない:
 * a learner can sound it out but not understand it; `isEasyKanaWord`) that no grammar pattern of the line covers.
 * Katakana words (loanwords, places) and numbers can be sounded out and mostly understood, so they never count.
 * `grammar` is the line's (`lineGrammar`), when the caller has it.
 */
export function unknownWords(pieces: readonly Piece[], view: LearnerView, exceptWordId?: number, grammar?: LineGrammar): number {
  return unknownWordPieces(pieces, view, exceptWordId, grammar).length;
}

/**
 * Whether the learner has met a grammar pattern: taught by their lesson or an earlier one; a pattern the book doesn't
 * teach (`mnn` null) only when it is N5. Without a lesson set, the N5 patterns.
 */
export function grammarMet(pattern: Pick<GrammarPattern, 'mnn' | 'level'>, lesson: number | null): boolean {
  if (lesson === null || pattern.mnn === null) return pattern.level === 5;
  return pattern.mnn <= lesson;
}

/**
 * How many of the grammar patterns a line uses (`patternsInLine`) the learner hasn't met yet (`grammarMet`). `grammar`
 * is the line's (`lineGrammar`), when the caller has it.
 */
export function unseenGrammar(pieces: readonly Piece[], view: Pick<LearnerView, 'lesson'>, grammar: LineGrammar = lineGrammar(pieces)): number {
  return grammar.patterns.filter((pattern) => !grammarMet(pattern, view.lesson)).length;
}

/**
 * What stands between the learner and a line, named: the words they can't read yet (`unknownWords`, by their text)
 * and the grammar beyond their lesson (`unseenGrammar`, by pattern id). For the eval and for checking a choice.
 */
export function hurdleList(pieces: readonly Piece[], view: LearnerView, exceptWordId?: number): string[] {
  const grammar = lineGrammar(pieces);
  return [
    ...unknownWordPieces(pieces, view, exceptWordId, grammar).map((index) => pieces[index].text),
    ...grammar.patterns.filter((pattern) => !grammarMet(pattern, view.lesson)).map((pattern) => pattern.id),
  ];
}

/** How many hurdles a line holds (`hurdleList`): each unknown word and each unmet pattern is one. */
export function hurdles(pieces: readonly Piece[], view: LearnerView, exceptWordId?: number): number {
  return hurdleList(pieces, view, exceptWordId).length;
}

/** Whether the breakdown found the word `wordId` in a line: as a piece's word, or one of its alternatives. */
export function hasWord(pieces: readonly Piece[], wordId: number): boolean {
  return pieces.some((p) => p.kind === 'word' && (p.match.word.id === wordId || p.alternatives.some((a) => a.word.id === wordId)));
}

/** The corpus's share of kana writing (`kanaShare`) from which a word counts as written in kana as often as not. */
const MOSTLY_KANA = 0.5;

/**
 * Whether a line writes the word `wordId` in kanji, as its card and page show it: a piece the breakdown matched to the
 * word (or has it among its alternatives: お願いします as お願い + ます) is written with kanji in the word's own spelling
 * (昨日, not きのう; 猫, not ネコ; 鍵, not its entry's 鉤, which the breakdown marks less common, services/db/breakdown.ts).
 * A word usually written in kana (`uk`: うるさい), or that the corpus writes in kana at least as often as not (`kanaShare`:
 * ところ, あげる, たぶん), is as natural either way, so for it every line counts as written its way. A less common word's own
 * spelling can't be told from its entry's others here, so for it no line does: the key leaves its order as it was.
 */
export function writtenAsShown(pieces: readonly Piece[], wordId: number): boolean {
  const own = pieces.flatMap((p) =>
    p.kind === 'word' ? [p.match, ...p.alternatives].filter((m) => m.word.id === wordId).map((m) => ({ text: p.text, word: m.word })) : [],
  );
  if (own.some(({ word }) => usuallyKana(word.senses) || kanaShare(word) >= MOSTLY_KANA)) return true;
  return own.some(({ text, word }) => KANJI.test(text) && word.common !== false);
}

export interface RankOptions {
  /** The word the lines are for: not counted among the unknown ones, and lines the breakdown doesn't find it in go last. */
  exceptWordId?: number;
  /** Keys (`nearDuplicateKey`) already shown, such as the learner's saved lines on the same page. */
  seenKeys?: Iterable<string>;
  /** The top of the band (a drill may allow fewer characters than the band's 30). */
  bandMax?: number;
}

/**
 * Orders the candidates for the learner and drops near-duplicates (the better one stays). Stable: the same candidates
 * and the same learner give the same order. Returns all of them; the caller takes the first few.
 *
 * The order: in the band, then (with `exceptWordId`) the lines the breakdown finds the word in (`hasWord`; a corpus
 * link can be wrong, and such a line has no hurdle of its own word), then those that write the word in kanji as the
 * card shows it (`writtenAsShown`: 猫, not ネコ), then the fewest hurdles, then the fewest unstarted kanji, then
 * `quality`, then the length closest to the target, then the id. Hurdles are the words the learner can't read yet
 * (`unknownWords`) plus the grammar beyond their lesson (`unseenGrammar`), counted together: a pattern they haven't met (〜となると, 〜として) stops them as surely as an unknown word, and a line full of it is
 * as hard to learn a word from.
 */
export function rankExamples<T extends ExampleCandidate>(candidates: readonly T[], view: LearnerView, options: RankOptions = {}): T[] {
  const bandMax = options.bandMax ?? EXAMPLE_BAND.max;
  const scored = candidates.map((candidate) => ({
    candidate,
    band: inExampleBand(candidate.japanese, bandMax) ? 0 : 1,
    absent: options.exceptWordId === undefined || hasWord(candidate.pieces, options.exceptWordId) ? 0 : 1,
    spelling: options.exceptWordId === undefined || writtenAsShown(candidate.pieces, options.exceptWordId) ? 0 : 1,
    hurdles: hurdles(candidate.pieces, view, options.exceptWordId),
    unstarted: unstartedKanji(candidate.japanese, view.startedKanji),
    quality: candidate.quality ?? 0,
    distance: Math.abs(candidate.japanese.length - EXAMPLE_BAND.target),
  }));
  scored.sort(
    (a, b) =>
      a.band - b.band ||
      a.absent - b.absent ||
      a.spelling - b.spelling ||
      a.hurdles - b.hurdles ||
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
