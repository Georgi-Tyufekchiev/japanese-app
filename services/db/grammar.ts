import { EXAMPLE_BAND, kanjiWordIds, notAiSql, rankExamples, type ExampleCandidate } from '@/utils/exampleRanking';
import { findPattern, searchTerms, type GrammarPattern } from '@/utils/grammarPatterns';
import { coveringChars } from '@/utils/corpusPrefilter';
import { findProbe, type TextProbe } from '@/utils/referenceProbe';
import { parseLessonLists } from '@/utils/lessonPage';
import type { Piece } from '@/utils/sentence';

import {
  breakDownCorpus,
  breakDownTexts,
  clearCorpusBreakdowns,
  getBreakdownHistory,
  hasDefaultAnalysis,
  type SentenceBreakdown,
} from './breakdown';
import { getDatabase } from './connection';
import { getLearnerView } from './examples';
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

/** One thing to find in the corpus or the saved lines: its text, the check on the breakdown, how many to keep. */
interface Search {
  search: string[];
  match: Matcher;
  limit: number;
  /** Only sentences that start with the text. */
  anchored?: boolean;
}

interface CandidateRow {
  id: number;
  japanese: string;
  english: string;
  quality: number;
}

/**
 * The candidates of a search depend on the dictionary and the search text alone, so a database keeps them once found
 * (stepping back to a lesson, or a pattern's page, doesn't scan the corpus again). A new database is a new cache.
 */
const candidateCache = new WeakMap<object, Map<string, CandidateRow[]>>();

/** Forgets the candidates found so far and their breakdowns (the statement budget measures the cold path). */
export function clearCorpusCandidates(): void {
  candidateCache.delete(getDatabase());
  clearCorpusBreakdowns();
}

/** Most bound values one statement carries (SQLite's old default limit is 999). */
const MAX_PARAMS = 900;

/** From this many texts a search tests a few characters first (`coveringChars`): the long lists are the slow ones. */
const PREFILTER_FROM = 6;

const likeAny = (count: number) => Array.from({ length: count }, () => "japanese LIKE ? ESCAPE '\\'").join(' OR ');

/** One search's select: its candidates ranked and limited, tagged with `q`; the bound values in the order of its `?`. */
function candidateArm(s: Search, q: number, inBand: boolean): { sql: string; values: (string | number)[] } {
  const like = (text: string) => `${s.anchored ? '' : '%'}${escapeLike(text)}%`;
  const cover = s.search.length >= PREFILTER_FROM ? coveringChars(s.search) : null;
  return {
    sql: `SELECT ? AS q, id, japanese, english, quality FROM (
          SELECT id, japanese, english, quality FROM sentences
           WHERE ${cover ? `(${likeAny(cover.length)}) AND ` : ''}(${likeAny(s.search.length)})
             AND length(japanese) ${inBand ? '' : 'NOT '}BETWEEN ? AND ? AND ${notAiSql()}
           ORDER BY quality DESC, abs(length(japanese) - ?), id
           LIMIT ?)`,
    values: [
      q,
      ...(cover ?? []).map((char) => `%${escapeLike(char)}%`),
      ...s.search.map(like),
      EXAMPLE_BAND.min,
      EXAMPLE_BAND.max,
      EXAMPLE_BAND.target,
      CANDIDATES,
    ],
  };
}

/**
 * The candidates of each search (the best `CANDIDATES` by quality that contain one of its texts), inside or outside
 * the 8-30 character band. The ones not found before come in as few statements as the parameter limit allows: one
 * `UNION ALL` of a ranked, limited select per search.
 */
async function candidatesFor(searches: readonly Search[], inBand: boolean): Promise<CandidateRow[][]> {
  const db = getDatabase();
  let cache = candidateCache.get(db);
  if (!cache) {
    cache = new Map();
    candidateCache.set(db, cache);
  }
  const keys = searches.map((s) => `${inBand ? 'in' : 'out'}${s.anchored ? '^' : '*'}${s.search.join('\n')}`);
  const missing = [...new Set(keys.filter((key) => !cache.has(key)))];
  const pending = missing.map((key) => searches[keys.indexOf(key)]);
  const arms = pending.map((s, i) => candidateArm(s, i, inBand));
  for (let from = 0; from < arms.length; ) {
    let to = from;
    let params = 0;
    while (to < arms.length && (to === from || params + arms[to].values.length <= MAX_PARAMS)) {
      params += arms[to].values.length;
      to += 1;
    }
    const chunk = arms.slice(from, to);
    const rows = await db.getAllAsync<CandidateRow & { q: number }>(
      chunk.map((arm) => arm.sql).join(' UNION ALL '),
      ...chunk.flatMap((arm) => arm.values),
    );
    for (let i = from; i < to; i += 1) {
      cache.set(
        missing[i],
        rows.filter((r) => r.q === i).map(({ id, japanese, english, quality }) => ({ id, japanese, english, quality })),
      );
    }
    from = to;
  }
  return keys.map((key) => cache.get(key) ?? []);
}

/**
 * The corpus sentences that contain one of each search's texts and pass its `match` (the pieces where the thing
 * appears), by the shared rule: the band first, by quality; a second query outside the band only when the band gives
 * fewer matches than the search's `limit`; then ranked for the learner (`rankExamples`), near-duplicates dropped, the
 * first `limit`. Many searches at once share their statements: the candidates of all of them in one, one dictionary
 * query for all the breakdowns, one look at what the learner knows.
 */
async function corpusExamplesFor(searches: readonly Search[]): Promise<PatternExample[][]> {
  const broken = new Map<string, SentenceBreakdown>();
  const find = async (which: readonly number[], inBand: boolean): Promise<Map<number, CorpusCandidate[]>> => {
    const candidates = await candidatesFor(
      which.map((i) => searches[i]),
      inBand,
    );
    // Each text once, by the first sentence that has it; kept breakdowns come from the database's cache.
    const rows = [...new Map(candidates.flat().map((r) => [r.japanese, r] as const)).values()].filter((r) => !broken.has(r.japanese));
    if (rows.length > 0) (await breakDownCorpus(rows)).forEach((breakdown, i) => broken.set(rows[i].japanese, breakdown));
    const found = new Map<number, CorpusCandidate[]>();
    which.forEach((searchIndex, k) => {
      found.set(
        searchIndex,
        candidates[k].flatMap(({ id, japanese, english, quality }) => {
          const breakdown = broken.get(japanese);
          if (!breakdown) return [];
          const highlight = searches[searchIndex].match(breakdown);
          return highlight.length === 0 ? [] : [{ id, japanese, quality, english, pieces: breakdown.pieces, breakdown, highlight }];
        }),
      );
    });
    return found;
  };
  const all = searches.map((_, i) => i);
  const found = await find(all, true);
  const short = all.filter((i) => (found.get(i)?.length ?? 0) < searches[i].limit);
  if (short.length > 0) {
    const outside = await find(short, false);
    for (const i of short) found.set(i, [...(found.get(i) ?? []), ...(outside.get(i) ?? [])]);
  }
  const lists = all.map((i) => found.get(i) ?? []);
  if (lists.every((list) => list.length === 0)) return lists.map(() => []);
  const view = await getLearnerView(lists.flatMap((list) => list.flatMap((line) => kanjiWordIds(line.pieces))));
  return lists.map((list, i) =>
    rankExamples(list, view)
      .slice(0, searches[i].limit)
      .map(({ breakdown, highlight, english }) => ({ breakdown, highlight, english })),
  );
}

async function corpusExamples(search: string[], match: Matcher, limit: number, anchored = false): Promise<PatternExample[]> {
  return (await corpusExamplesFor([{ search, match, limit, anchored }]))[0];
}

/** The learner's saved lines (from videos and songs) that contain one of each search's texts and pass its `match`, most recent first. */
async function savedLineExamplesFor(searches: readonly Search[]): Promise<PatternExample[][]> {
  const saved = await getSavedLines();
  const lines = searches.map((s) => saved.filter((line) => s.search.some((text) => line.text.includes(text))));
  const texts = [...new Set(lines.flat().map((line) => line.text))];
  const broken = new Map<string, SentenceBreakdown>();
  if (texts.length > 0) (await breakDownTexts(texts)).forEach((breakdown, i) => broken.set(texts[i], breakdown));
  return searches.map((s, i) =>
    lines[i]
      .map((line) => {
        const breakdown = broken.get(line.text) as SentenceBreakdown;
        return { breakdown, highlight: s.match(breakdown), english: line.translation };
      })
      .filter((e) => e.highlight.length > 0)
      .slice(0, s.limit),
  );
}

async function savedLineExamples(search: string[], match: Matcher, limit: number): Promise<PatternExample[]> {
  return (await savedLineExamplesFor([{ search, match, limit }]))[0];
}

/** A pattern's lines: the learner's saved ones and corpus sentences. */
export interface PatternLines {
  saved: PatternExample[];
  corpus: PatternExample[];
}

/**
 * The saved lines and the corpus sentences of several patterns at once (the lesson page): what
 * `getPatternInSavedLines` and `getPatternExamples` give for each, in far fewer statements.
 */
export async function getPatternLines(
  patterns: readonly GrammarPattern[],
  savedLimit: number,
  corpusLimit: number,
): Promise<PatternLines[]> {
  const withRoles = hasDefaultAnalysis();
  const searches = (limit: number): Search[] =>
    patterns.map((pattern) => ({
      search: searchTerms(pattern, withRoles),
      match: (breakdown) => findPattern(pattern, breakdown.pieces),
      limit,
    }));
  const [saved, corpus] = await Promise.all([savedLineExamplesFor(searches(savedLimit)), corpusExamplesFor(searches(corpusLimit))]);
  return patterns.map((_, i) => ({ saved: saved[i], corpus: corpus[i] }));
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
