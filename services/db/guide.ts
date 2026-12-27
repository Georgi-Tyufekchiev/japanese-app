import { localDateString } from '@/services/srs/dates';
import {
  choosePattern,
  GUIDE_BUDGETS,
  guideSeed,
  parseGuide,
  patternCandidates,
  patternKind,
  pickPrompts,
  pickQuestions,
  remember,
  reviewOrder,
  stepsFor,
  type GuideDay,
  type GuideLength,
  type GuideStored,
} from '@/utils/guide';
import { createRandom } from '@/utils/daily/seed';
import { COURSE_PRESETS } from '@/utils/coursePresets';
import { isFitSentence } from '@/utils/grammarDrill';
import { findPattern, getPattern, patternsInLine, type GrammarPattern } from '@/utils/grammarPatterns';
import { notAiSql } from '@/utils/exampleRanking';
import { prepareExercise, type WorkbookItem } from '@/utils/grammarWorkbook';
import type { GrammarDrillItem } from '@/utils/grammarDrillSession';
import { savedLineClip } from '@/utils/savedLines';
import { songPhrases } from '@/utils/reelsPhrases';
import { clipSpan } from '@/utils/reelsFeed';
import { offsetAt } from '@/utils/songTiming';
import { transformations } from '@/utils/transformations';
import { stripRuby } from '@/utils/ruby';
import { filledAnswer, SAY_SENTENCES, SAY_WORKBOOK, sayTask } from '@/utils/sayCues';
import type { Piece } from '@/utils/sentence';
import { workbook } from '@/utils/workbook';

import { breakDownCorpus } from './breakdown';
import { getDatabase } from './connection';
import { getPatternExamples, getPatternInSavedLines, type PatternExample } from './grammar';
import { buildGrammarDrill, getCourseVocabulary } from './grammarDrill';
import { readGrammarDrillPool, type GrammarDrillPoolEntry } from './grammarDrillPool';
import { getGrammarRetention } from './grammarRetention';
import { getGrammarSettings } from './grammarSettings';
import { getSavedLine } from './savedLines';
import { parseSettingObject, readSettingObject, writeSettingObjectIn } from './settings';
import { loadReelSong } from './songImport';
import { getSongPatternLines } from './songPatternLines';
import type { TodayPlan } from './today';
import { runInTransactionAsync } from './transaction';

/**
 * The guided session's data (docs/guided-session.md): the `guide` settings area and what each step asks. Kept out of
 * the services barrel, as the grammar drill it builds on is, so Onigi Reader never bundles the sentence pool.
 */

const GUIDE_KEY = 'guide';

export async function getGuide(): Promise<GuideStored> {
  return parseGuide(await readSettingObject(GUIDE_KEY));
}

/** Reads, changes and writes the area in one transaction, so quick answers never lose each other. */
export async function updateGuide(change: (stored: GuideStored) => GuideStored): Promise<GuideStored> {
  return runInTransactionAsync(getDatabase(), async (txn) => {
    const row = await txn.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', GUIDE_KEY);
    const before = parseGuide(parseSettingObject(row?.value ?? null));
    const after = change(before);
    if (after !== before) await writeSettingObjectIn(txn, GUIDE_KEY, after);
    return after;
  });
}

/** Changes the day's session; `keys` were shown. Without a session nothing happens. */
export const updateGuideDay = (change: (day: GuideDay) => GuideDay, keys: readonly string[] = []) =>
  updateGuide((s) => (s.day ? { ...s, day: change(s.day), shown: remember(s.shown, keys) } : s));

export interface GuideToday {
  /** The learner's lesson; without one there is no session. */
  lesson: number | null;
  /** Today's session once started. */
  day: GuideDay | null;
  /** Today's pattern: the started one, else what Start would take now. */
  pattern: string | null;
  length: GuideLength;
}

export async function getGuideToday(now: Date = new Date()): Promise<GuideToday> {
  const [{ lesson }, stored] = await Promise.all([getGrammarSettings(), getGuide()]);
  const today = localDateString(now);
  const day = stored.day?.date === today ? stored.day : null;
  const length = day?.length ?? stored.length;
  if (day) return { lesson, day, pattern: day.pattern, length };
  if (lesson === null) return { lesson, day, pattern: null, length };
  const retention = await getGrammarRetention(now);
  const pattern = choosePattern({ candidates: patternCandidates(lesson), lesson, retention, notYet: stored.notYet, today, last: stored.last });
  return { lesson, day, pattern, length };
}

export async function setGuideLength(length: GuideLength): Promise<void> {
  await updateGuide((s) => ({ ...s, length }));
}

/** Today's session: the one under way, else a new one of the chosen length. Null without a lesson or a pattern. */
export async function startGuide(plan: TodayPlan, now: Date = new Date()): Promise<GuideDay | null> {
  const { lesson, day, pattern, length } = await getGuideToday(now);
  if (day) return day;
  if (lesson === null || pattern === null) return null;
  const retention = await getGrammarRetention(now);
  const date = localDateString(now);
  const fresh: GuideDay = {
    date,
    length,
    lesson,
    pattern,
    writingSource: plan.writingSource,
    steps: stepsFor({ length, due: { writing: plan.writing.due, cards: plan.flashcards.due + plan.myWords.due } }),
    done: [],
    remembered: [],
    asked: [],
    onPattern: 0,
    sayKeys: [],
    said: [],
    ms: 0,
  };
  const stored = await updateGuide((s) => {
    if (s.day?.date === date) return s;
    // A "Not yet" has had its turn once its pattern comes up again.
    const { [pattern]: _taken, ...notYet } = s.notYet;
    return { ...s, day: fresh, notYet, last: { date, pattern, kind: patternKind(pattern, retention, s.notYet) } };
  });
  return stored.day;
}

/** What is left of Practise: workbook questions and the lesson's sentence drill. */
export async function buildGuideQuestions(day: GuideDay, now: Date = new Date()): Promise<(GrammarDrillItem | WorkbookItem)[]> {
  const budget = GUIDE_BUDGETS[day.length];
  const count = budget.questions - day.asked.length;
  if (count <= 0) return [];
  const { shown, notYet } = await getGuide();
  const seed = guideSeed(day.date, 'practise');
  const [retention, sentences] = await Promise.all([
    getGrammarRetention(now),
    buildGrammarDrill(day.lesson, { seed, exclude: [...shown, ...day.asked], now }).catch(() => []),
  ]);
  const exercises = workbook.filter((e) => e.lesson <= day.lesson);
  const picked = pickQuestions<(typeof exercises)[number] | GrammarDrillItem>({
    pool: [...exercises, ...sentences],
    pattern: day.pattern,
    others: reviewOrder({ candidates: patternCandidates(day.lesson), lesson: day.lesson, retention, notYet, today: localDateString(now), pattern: day.pattern }),
    count,
    onPattern: budget.onPattern - day.onPattern,
    shown,
    exclude: day.asked,
    seed,
  });
  const random = createRandom(seed);
  return picked.map((item) => ('choices' in item ? item : prepareExercise(item, random)));
}

export type GuidePrompt = { key: string; patternId: string } & (
  | { kind: 'change'; source: string; task: string; answer: string; why: string }
  | { kind: 'say'; task: string; answer: string; why: string }
  | { kind: 'cue'; english: string; japanese: string; pieces: Piece[]; highlight: number[] }
);

/** A cue the learner can say: about 4-14 characters is ideal, never over 25. */
const CUE_IDEAL = 14;
const CUE_MAX = 25;
const CUES = 12;

let pool: GrammarDrillPoolEntry[] | null = null;
function poolEntries(): GrammarDrillPoolEntry[] {
  pool ??= readGrammarDrillPool(require('../../assets/grammar-drill-pool.json')).entries;
  return pool;
}

interface Example {
  text: string;
  english: string;
  pieces: Piece[];
  highlight: number[];
}

/** Patterns of these lessons take their cues from the hand-picked lists (utils/sayCues.ts). */
const HAND_PICKED_UP_TO = 12;

/** The words a cue may use: the lessons', then the drill's own augmentation (the lesson's JLPT level). */
async function cueWords(lesson: number): Promise<{ vocabulary: Set<number>; allowed: Set<number> }> {
  const [vocabulary, jlpt] = await Promise.all([
    getCourseVocabulary(lesson, COURSE_PRESETS[0]),
    getDatabase().getAllAsync<{ id: number }>('SELECT id FROM words WHERE vocab_jlpt IN (SELECT value FROM json_each(?))', JSON.stringify(lesson <= 25 ? [5] : [4, 5])),
  ]);
  return { vocabulary, allowed: new Set([...vocabulary, ...jlpt.map((w) => w.id)]) };
}

/** The sentences that really have the pattern, with only words and grammar the learner has had. */
async function sayableSentences(
  rows: readonly { id: number; japanese: string; english: string }[],
  pattern: GrammarPattern,
  lesson: number,
  allowed: ReadonlySet<number>,
): Promise<Example[]> {
  const breakdowns = await breakDownCorpus(rows);
  return breakdowns.flatMap(({ text, pieces }, i) => {
    const highlight = findPattern(pattern, pieces);
    const fits =
      highlight.length > 0 &&
      pieces.every((p) => p.kind !== 'unknown' && (p.kind !== 'word' || allowed.has(p.match.word.id))) &&
      patternsInLine(pieces).every((p) => p.mnn !== null && p.mnn <= lesson);
    return fits ? [{ text, english: rows[i].english, pieces, highlight }] : [];
  });
}

/** The pattern's hand-picked sentences, in the list's order, as far as the learner's lesson covers them. */
async function handExamples(pattern: GrammarPattern, lesson: number): Promise<Example[]> {
  const ids = SAY_SENTENCES[pattern.id];
  if (!ids) return [];
  const rows = await getDatabase().getAllAsync<{ id: number; japanese: string; english: string }>(
    `SELECT s.id, s.japanese, s.english FROM json_each(?) j JOIN sentences s ON s.id = j.value WHERE ${notAiSql('s')} ORDER BY j.key`,
    JSON.stringify(ids),
  );
  return sayableSentences(rows, pattern, lesson, (await cueWords(lesson)).allowed);
}

/**
 * Drill-pool sentences with the pattern that the learner can say: the lessons' words first, then with the drill's own
 * augmentation (the lesson pages alone rarely make a sentence), short ones first.
 */
async function lessonExamples(pattern: GrammarPattern, lesson: number): Promise<Example[]> {
  const { vocabulary, allowed } = await cueWords(lesson);
  const entries = poolEntries().filter((e) => e.m <= lesson && e.p.includes(pattern.id) && isFitSentence(e.id) && e.w.every((w) => allowed.has(w)));
  if (entries.length === 0) return [];
  const rows = await getDatabase().getAllAsync<{ id: number; japanese: string; english: string }>(
    `SELECT id, japanese, english FROM sentences WHERE id IN (SELECT value FROM json_each(?)) AND length(japanese) <= ? AND ${notAiSql()}
      ORDER BY id IN (SELECT value FROM json_each(?)) DESC, length(japanese) > ?, quality DESC, length(japanese), id LIMIT ?`,
    JSON.stringify(entries.map((e) => e.id)),
    CUE_MAX,
    JSON.stringify(entries.filter((e) => e.w.every((w) => vocabulary.has(w))).map((e) => e.id)),
    CUE_IDEAL,
    CUES * 2,
  );
  // Checked again, as the drill does: a stale pool only loses sentences.
  return (await sayableSentences(rows, pattern, lesson, allowed)).slice(0, CUES);
}

/** The lessons' sentences with the pattern; only without any, the plain examples, shortest first. */
async function examplesFor(pattern: GrammarPattern, lesson: number): Promise<Example[]> {
  const own = await lessonExamples(pattern, lesson).catch(() => []);
  if (own.length > 0) return own;
  const plain = (await getPatternExamples(pattern, CUES).catch(() => []))
    .filter((e) => e.english?.trim() && !e.englishAi)
    .map((e) => ({ text: e.breakdown.text, english: e.english as string, pieces: e.breakdown.pieces, highlight: e.highlight }));
  const bad = await getDatabase().getAllAsync<{ id: number; japanese: string }>(
    'SELECT id, japanese FROM sentences WHERE japanese IN (SELECT value FROM json_each(?))',
    JSON.stringify(plain.map((e) => e.text)),
  );
  const unfit = new Set(bad.filter((r) => !isFitSentence(r.id)).map((r) => r.japanese));
  return plain.filter((e) => !unfit.has(e.text)).sort((a, b) => a.text.length - b.text.length);
}

const cue = (patternId: string, e: Example): GuidePrompt => ({
  key: `x:${e.text}`,
  patternId,
  kind: 'cue',
  english: e.english,
  japanese: e.text,
  pieces: e.pieces,
  highlight: e.highlight,
});

/**
 * A pattern's prompts: its "Change the sentence" items, and what to say. Lessons 1-12: the hand-picked sentences and
 * workbook items only. Later patterns: the lessons' sentences, never the plain examples.
 */
async function promptsFor(patternId: string, lesson: number): Promise<GuidePrompt[]> {
  const pattern = getPattern(patternId);
  if (!pattern) return [];
  const changes: GuidePrompt[] = (transformations[patternId] ?? []).map((t) => ({
    key: `t:${patternId}:${stripRuby(t.source)}>${stripRuby(t.answer)}`,
    patternId,
    kind: 'change',
    source: t.source,
    task: t.task,
    answer: t.answer,
    why: t.why,
  }));
  if ((pattern.mnn ?? Infinity) <= HAND_PICKED_UP_TO) {
    const says = (SAY_WORKBOOK[patternId] ?? []).flatMap((key): GuidePrompt[] => {
      const item = workbook.find((e) => e.key === key);
      return item && item.lesson <= lesson ? [{ key, patternId, kind: 'say', task: sayTask(item), answer: filledAnswer(item), why: item.why }] : [];
    });
    const picked = await handExamples(pattern, lesson).catch(() => []);
    return [...changes, ...says, ...picked.map((e) => cue(patternId, e))];
  }
  const sayable = await lessonExamples(pattern, lesson).catch(() => []);
  const short = sayable.filter((e) => e.text.length <= CUE_IDEAL);
  // The longer ones only when the short ones wouldn't fill a session.
  return [...changes, ...(short.length >= GUIDE_BUDGETS[30].say ? short : sayable).map((e) => cue(patternId, e))];
}

/** What is left of Say it. Too few of today's pattern: a pattern missed or practised this week makes up the count. */
export async function getGuidePrompts(day: GuideDay, now: Date = new Date()): Promise<GuidePrompt[]> {
  const count = GUIDE_BUDGETS[day.length].say - day.sayKeys.length;
  if (count <= 0) return [];
  const { shown } = await getGuide();
  const seed = guideSeed(day.date, 'say');
  const own = await promptsFor(day.pattern, day.lesson);
  const other: GuidePrompt[] = [];
  if (own.filter((p) => !day.sayKeys.includes(p.key) && !day.asked.includes(p.key)).length < count) {
    const weekAgo = localDateString(new Date(now.getTime() - 7 * 86_400_000));
    const near = [...(await getGrammarRetention(now))]
      .filter(([id, r]) => id !== day.pattern && (getPattern(id)?.mnn ?? Infinity) <= day.lesson && (!r.lastCorrect || r.lastDay >= weekAgo))
      .sort((a, b) => Number(a[1].lastCorrect) - Number(b[1].lastCorrect) || b[1].lastDay.localeCompare(a[1].lastDay));
    for (const [id] of near) {
      other.push(...(await promptsFor(id, day.lesson)));
      if (other.length >= count) break;
    }
  }
  return pickPrompts({ own, other, count, shown, exclude: day.sayKeys, held: day.asked, seed });
}

export interface GuideLine {
  key: string;
  japanese: string;
  english: string;
  /** Where it is from: a song's name, "Saved line" or the corpus. */
  from: string;
  /** Furigana and the pattern's place, from a song line. */
  segments?: { text: string; reading?: string }[];
  marks?: { start: number; end: number }[];
  /** A breakdown, from a saved or corpus sentence. */
  pieces?: Piece[];
  highlight?: number[];
  clip: { videoId: string; startMs: number; endMs: number } | null;
  reels: { songId: string; line: string } | null;
}

/** The clip of a song's line, when the song has a video and times. */
async function songClip(slug: string, i: number): Promise<GuideLine['clip']> {
  const song = await loadReelSong(Number(slug)).catch(() => null);
  if (!song?.videoId) return null;
  const at = song.lines.findIndex((l) => l.i === i);
  const phrase = songPhrases(song.lines).find((l) => l.i === i);
  const until = phrase?.until === undefined ? at : song.lines.findIndex((l) => l.i === phrase.until);
  const tMs = song.lines[at]?.tMs;
  if (at < 0 || tMs == null) return null;
  const shift = offsetAt({ baseMs: song.offsetMs ?? 0, marks: song.offsetMarks ?? [] }, tMs);
  const span = clipSpan(song.lines, at, shift, undefined, until);
  return span ? { videoId: song.videoId, ...span } : null;
}

/** One line with today's pattern: the learner's songs, else their saved lines, else the corpus; never AI English. */
export async function getGuideLine(day: GuideDay): Promise<GuideLine | null> {
  const pattern = getPattern(day.pattern);
  if (!pattern) return null;
  const { shown } = await getGuide();
  const at = new Map(shown.map((key, i) => [key, i]));
  const freshest = <T extends { key: string }>(items: readonly T[]): T | undefined =>
    [...items].sort((a, b) => (at.get(a.key) ?? -1) - (at.get(b.key) ?? -1))[0];

  const songs = (await getSongPatternLines([day.pattern], day.lesson).catch(() => []))
    .filter((l) => l.english && !l.machine)
    .map((l) => ({ key: `r:${l.text}`, line: l }));
  const saved = await getPatternInSavedLines(pattern).catch(() => []);
  const mine = saved.filter((e) => e.english?.trim() && !e.englishAi).map((e) => ({ key: `r:${e.breakdown.text}`, example: e }));
  const song = freshest(songs);
  const line = freshest(mine);
  // Unseen before seen, songs before saved lines.
  if (song && (!line || (at.get(song.key) ?? -1) <= (at.get(line.key) ?? -1))) {
    const l = song.line;
    return {
      key: song.key,
      japanese: l.text,
      english: l.english as string,
      from: [l.artist, l.title].filter(Boolean).join(' · '),
      segments: l.segments,
      marks: l.marks,
      clip: await songClip(l.slug, l.line),
      reels: { songId: l.slug, line: String(l.line) },
    };
  }
  let found: { key: string; example: PatternExample } | undefined = line;
  if (!found) {
    const picked = await handExamples(pattern, day.lesson).catch(() => []);
    // The hand-picked first; the rest keep the line changing once those were seen.
    const rest = (await examplesFor(pattern, day.lesson)).filter((e) => !picked.some((p) => p.text === e.text));
    const corpus = [...picked, ...rest].map((e) => ({
      key: `r:${e.text}`,
      example: { breakdown: { text: e.text, pieces: e.pieces }, english: e.english, highlight: e.highlight } as PatternExample,
    }));
    found = freshest(corpus);
  }
  if (!found) return null;
  const { example } = found;
  const stored = example.savedKey ? await getSavedLine(example.savedKey).catch(() => null) : null;
  return {
    key: found.key,
    japanese: example.breakdown.text,
    english: example.english as string,
    from: example.savedKey ? (example.sourceTitle ?? 'Saved line') : 'Tanaka Corpus / Tatoeba (CC BY)',
    pieces: example.breakdown.pieces,
    highlight: example.highlight,
    clip: stored ? savedLineClip(stored) : null,
    reels: null,
  };
}
