import { findPattern, type GrammarPattern } from '@/utils/grammarPatterns';

import { breakDownTexts, getBreakdownHistory, type SentenceBreakdown } from './breakdown';
import { getDatabase } from './connection';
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

/** The learner's saved lines (from videos and songs) that use the pattern, most recent first, with their English. */
export async function getPatternInSavedLines(pattern: GrammarPattern, limit = 5): Promise<PatternExample[]> {
  const lines = (await getSavedLines()).filter((line) => pattern.search.some((s) => line.text.includes(s)));
  const breakdowns = await breakDownTexts(lines.map((line) => line.text));
  return breakdowns
    .map((breakdown, i) => ({ breakdown, highlight: findPattern(pattern, breakdown.pieces), english: lines[i].translation }))
    .filter((e) => e.highlight.length > 0)
    .slice(0, limit);
}

/**
 * Words → Grammar's settings: the lesson of the learner's course (Minna no Nihongo) they are at, so later patterns
 * show as "not yet", and whether the list goes by JLPT level or by lesson. Synced and backed up like other settings.
 */
export interface GrammarSettings {
  lesson: number | null;
  view: 'level' | 'lesson';
}

const GRAMMAR_SETTINGS_KEY = 'grammar';

export async function getGrammarSettings(): Promise<GrammarSettings> {
  const stored = await readSettingObject(GRAMMAR_SETTINGS_KEY);
  const lesson = typeof stored.lesson === 'number' && Number.isInteger(stored.lesson) && stored.lesson >= 1 && stored.lesson <= 50 ? stored.lesson : null;
  return { lesson, view: stored.view === 'lesson' ? 'lesson' : 'level' };
}

export async function updateGrammarSettings(changes: Partial<GrammarSettings>): Promise<GrammarSettings> {
  const next = { ...(await getGrammarSettings()), ...changes };
  await writeSettingObject(GRAMMAR_SETTINGS_KEY, next);
  return next;
}
