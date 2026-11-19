import { EXAMPLE_BAND, type ExampleCandidate } from '@/utils/exampleRanking';
import { findPattern, searchTerms, type GrammarPattern } from '@/utils/grammarPatterns';
import { findProbe, type TextProbe } from '@/utils/referenceProbe';
import { parseLessonLists } from '@/utils/lessonPage';
import type { Piece } from '@/utils/sentence';

import { breakDownTexts, getBreakdownHistory, hasDefaultAnalysis, type SentenceBreakdown } from './breakdown';
import { getDatabase } from './connection';
import { rankForLearner } from './examples';
import { getSavedLines } from './savedLines';
import { escapeLike } from './search';
import { readSettingObject, writeSettingObject } from './settings';

/** A sentence that uses a grammar pattern, with the pieces where it appears. */
export interface PatternExample {
  breakdown: SentenceBreakdown;
  /** Indexes into breakdown.pieces. */
  highlight: number[];
  english: string | null;
}

/** How many corpus sentences to break down per pattern (and per query): the best by quality that contain its text. */
const CANDIDATES = 60;

/**
 * Example sentences from the corpus that really use the pattern (checked with the breakdown, not just
 * by text: たい also appears in 大変), chosen by the shared rule (docs/example-sentences.md 5.1): in the 8-30
 * character band by quality, then for the learner the fewest unknown words and unstarted kanji.
 */
export async function getPatternExamples(pattern: GrammarPattern, limit = 5): Promise<PatternExample[]> {
  return corpusExamples(searchTerms(pattern, hasDefaultAnalysis()), (breakdown) => findPattern(pattern, breakdown.pieces), limit);
}

type Matcher = (breakdown: { text: string; pieces: Piece[] }) => number[];

interface CorpusCandidate extends ExampleCandidate {
  breakdown: SentenceBreakdown;
  highlight: number[];
  english: string;
}

/**
 * The corpus sentences that contain one of `search` and pass `match` (the pieces where the thing appears), by the
 * shared rule: the band first, by quality; a second query outside the band only when the band gives fewer matches
 * than `limit`; then ranked for the learner (`rankExamples`), near-duplicates dropped, the first `limit`.
 */
async function corpusExamples(search: string[], match: Matcher, limit: number, anchored = false): Promise<PatternExample[]> {
  const where = search.map(() => "japanese LIKE ? ESCAPE '\\'").join(' OR ');
  const patterns = search.map((s) => `${anchored ? '' : '%'}${escapeLike(s)}%`);
  const find = async (inBand: boolean): Promise<CorpusCandidate[]> => {
    const rows = await getDatabase().getAllAsync<{ id: number; japanese: string; english: string; quality: number }>(
      `SELECT id, japanese, english, quality FROM sentences
        WHERE (${where}) AND length(japanese) ${inBand ? '' : 'NOT '}BETWEEN ? AND ?
        ORDER BY quality DESC, abs(length(japanese) - ?), id
        LIMIT ?`,
      ...patterns,
      EXAMPLE_BAND.min,
      EXAMPLE_BAND.max,
      EXAMPLE_BAND.target,
      CANDIDATES,
    );
    const breakdowns = await breakDownTexts(rows.map((r) => r.japanese));
    return breakdowns.flatMap((breakdown, i) => {
      const highlight = match(breakdown);
      if (highlight.length === 0) return [];
      const { id, japanese, english, quality } = rows[i];
      return [{ id, japanese, quality, english, pieces: breakdown.pieces, breakdown, highlight }];
    });
  };
  let found = await find(true);
  if (found.length < limit) found = [...found, ...(await find(false))];
  const { ranked } = await rankForLearner(found);
  return ranked.slice(0, limit).map(({ breakdown, highlight, english }) => ({ breakdown, highlight, english }));
}

/** The learner's saved lines (from videos and songs) that contain one of `search` and pass `match`, most recent first. */
async function savedLineExamples(search: string[], match: Matcher, limit: number): Promise<PatternExample[]> {
  const lines = (await getSavedLines()).filter((line) => search.some((s) => line.text.includes(s)));
  const breakdowns = await breakDownTexts(lines.map((line) => line.text));
  return breakdowns
    .map((breakdown, i) => ({ breakdown, highlight: match(breakdown), english: lines[i].translation }))
    .filter((e) => e.highlight.length > 0)
    .slice(0, limit);
}

/** Corpus sentences with a word or phrase that is not a grammar pattern (a question word, a sentence starter: those that open the sentence). */
export function getProbeExamples(probe: TextProbe, limit = 5): Promise<PatternExample[]> {
  return corpusExamples(probe.search, (breakdown) => findProbe(breakdown, probe), limit, probe.at === 'start');
}

/** The learner's saved lines with that word or phrase, with their English. */
export function getProbeInSavedLines(probe: TextProbe, limit = 5): Promise<PatternExample[]> {
  return savedLineExamples(probe.search, (breakdown) => findProbe(breakdown, probe), limit);
}

/** The learner's own broken-down sentences that use the pattern, most recent first. */
export async function getPatternInHistory(pattern: GrammarPattern, limit = 5): Promise<PatternExample[]> {
  const history = await getBreakdownHistory();
  const search = searchTerms(pattern, hasDefaultAnalysis());
  const candidates = history.filter((h) => search.some((s) => h.text.includes(s)));
  const breakdowns = await breakDownTexts(candidates.map((h) => h.text));
  return breakdowns
    .map((breakdown) => ({ breakdown, highlight: findPattern(pattern, breakdown.pieces), english: null }))
    .filter((e) => e.highlight.length > 0)
    .slice(0, limit);
}

/** The learner's saved lines (from videos and songs) that use the pattern, most recent first, with their English. */
export async function getPatternInSavedLines(pattern: GrammarPattern, limit = 5): Promise<PatternExample[]> {
  return savedLineExamples(searchTerms(pattern, hasDefaultAnalysis()), (breakdown) => findPattern(pattern, breakdown.pieces), limit);
}

/**
 * Words → Grammar's settings: the lesson of the learner's course (Minna no Nihongo) they are at, so later patterns
 * show as "not yet", and whether the list goes by JLPT level or by lesson. Synced and backed up like other settings.
 */
export interface GrammarSettings {
  lesson: number | null;
  view: 'level' | 'lesson';
  /**
   * The list the learner keeps each lesson's words in (the lesson page, 2.15.0), by lesson. The list's *name*, because
   * a sync matches lists by name, not id. A name with no list of that name (renamed, deleted) is simply not linked.
   */
  lessonLists: Record<number, string>;
}

const GRAMMAR_SETTINGS_KEY = 'grammar';

export async function getGrammarSettings(): Promise<GrammarSettings> {
  const stored = await readSettingObject(GRAMMAR_SETTINGS_KEY);
  const lesson = typeof stored.lesson === 'number' && Number.isInteger(stored.lesson) && stored.lesson >= 1 && stored.lesson <= 50 ? stored.lesson : null;
  return { lesson, view: stored.view === 'lesson' ? 'lesson' : 'level', lessonLists: parseLessonLists(stored.lessonLists) };
}

export async function updateGrammarSettings(changes: Partial<GrammarSettings>): Promise<GrammarSettings> {
  const next = { ...(await getGrammarSettings()), ...changes };
  await writeSettingObject(GRAMMAR_SETTINGS_KEY, next);
  return next;
}
