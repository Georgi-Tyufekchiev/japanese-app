import { findPattern, type GrammarPattern } from '@/utils/grammarPatterns';

import { breakDownTexts, getBreakdownHistory, type SentenceBreakdown } from './breakdown';
import { getDatabase } from './connection';
import { escapeLike } from './search';

/** A sentence that uses a grammar pattern, with the pieces where it appears. */
export interface PatternExample {
  breakdown: SentenceBreakdown;
  /** Indexes into breakdown.pieces. */
  highlight: number[];
  english: string | null;
}

/** How many corpus sentences to break down per pattern: the shortest ones that contain its text. */
const CANDIDATES = 60;

/**
 * Example sentences from the corpus that really use the pattern (checked with the breakdown, not just
 * by text: たい also appears in 大変), shortest first.
 */
export async function getPatternExamples(pattern: GrammarPattern, limit = 5): Promise<PatternExample[]> {
  const where = pattern.search.map(() => "japanese LIKE ? ESCAPE '\\'").join(' OR ');
  const rows = await getDatabase().getAllAsync<{ japanese: string; english: string }>(
    `SELECT japanese, english FROM sentences WHERE ${where} ORDER BY length(japanese), id LIMIT ?`,
    ...pattern.search.map((s) => `%${escapeLike(s)}%`),
    CANDIDATES,
  );
  const breakdowns = await breakDownTexts(rows.map((r) => r.japanese));
  const examples: PatternExample[] = [];
  breakdowns.forEach((breakdown, i) => {
    if (examples.length >= limit) return;
    const highlight = findPattern(pattern, breakdown.pieces);
    if (highlight.length > 0) examples.push({ breakdown, highlight, english: rows[i].english });
  });
  return examples;
}

/** The learner's own broken-down sentences that use the pattern, most recent first. */
export async function getPatternInHistory(pattern: GrammarPattern, limit = 5): Promise<PatternExample[]> {
  const history = await getBreakdownHistory();
  const candidates = history.filter((h) => pattern.search.some((s) => h.text.includes(s)));
  const breakdowns = await breakDownTexts(candidates.map((h) => h.text));
  return breakdowns
    .map((breakdown) => ({ breakdown, highlight: findPattern(pattern, breakdown.pieces), english: null }))
    .filter((e) => e.highlight.length > 0)
    .slice(0, limit);
}
