import { COURSE_PRESETS, type CoursePreset } from '@/utils/coursePresets';
import { createRandom, hashString, type Random } from '@/utils/daily/seed';
import {
  FORM_SHAPES,
  formPattern,
  formTaughtAt,
  PARTICLE_PATTERNS,
  particleBlanks,
  particleDistractorCandidates,
  particleSlot,
  type FormId,
} from '@/utils/grammarDrill';
import { buildGrammarDrillSession, GRAMMAR_DRILL_FEW, type GrammarDrillItem, type GrammarDrillSentence, type GrammarDrillSource } from '@/utils/grammarDrillSession';
import { getPattern, patternsInLine } from '@/utils/grammarPatterns';
import { lessonListName } from '@/utils/lessonPage';
import { pieceKey, type Piece } from '@/utils/sentence';

import { breakDownCorpus } from './breakdown';
import { getDatabase } from './connection';
import { readGrammarDrillPool, type GrammarDrillPoolEntry } from './grammarDrillPool';
import { getGrammarSettings } from './grammarSettings';
import { getLessonNoteLinesUpTo } from './lessonNotes';
import { getGrammarLastPractised, getGrammarMisses } from './practiceLog';
import { getCustomLists } from './queries';
import { findWordsFor } from './words';

/**
 * The lesson grammar drill's services (docs/grammar-drill.md, Session): the sentences of a lesson's drill, from the
 * learner's notes lines, the pool made offline (assets/grammar-drill-pool.json) and the patterns' own examples, broken
 * down and handed to the session builder (utils/grammarDrillSession.ts). Kept out of the services barrel, so Onigi
 * Reader never bundles the pool.
 */

/** Pool sentences broken down per session (the pool is filtered without breaking anything down). */
export const GRAMMAR_DRILL_POOL_PICKS = 22;
/** Notes lines broken down per session (they have no pool entry). */
export const GRAMMAR_DRILL_NOTES_PICKS = 8;

let pool: GrammarDrillPoolEntry[] | null = null;

/** The pool, read on first use (a lazy require: the JSON is only parsed when a drill starts). */
function poolEntries(): GrammarDrillPoolEntry[] {
  if (!pool) {
    pool = readGrammarDrillPool(require('../../assets/grammar-drill-pool.json')).entries;
  }
  return pool;
}

/**
 * The words of lessons 1..`upTo` as their lesson pages show them (the preset's words and expressions, the notes'
 * words, the linked lists' words): `getLessonWordsForList` of every lesson, in five statements.
 */
export async function getCourseVocabulary(upTo: number, preset: CoursePreset = COURSE_PRESETS[0]): Promise<Set<number>> {
  const db = getDatabase();
  const lessons = preset.lessons.filter((l) => l.lesson <= upTo);
  const entries = lessons.flatMap((l) => [...l.words, ...l.expressions]);
  const [found, notes, settings, lists] = await Promise.all([
    findWordsFor(entries),
    db.getAllAsync<{ id: number }>(
      `SELECT DISTINCT n.word_id AS id FROM lesson_notes n JOIN words w ON w.id = n.word_id
        WHERE n.preset = ? AND n.lesson <= ? AND n.kind = 'word'`,
      preset.id,
      upTo,
    ),
    getGrammarSettings(),
    getCustomLists(),
  ]);
  const ids = new Set<number>([...found.values()].map((w) => w.id));
  for (const { id } of notes) ids.add(id);
  // Each lesson's linked list (by name, ignoring case, as the lesson page finds it).
  const byName = new Map(lists.map((l) => [l.name.trim().toLowerCase(), l.id]));
  const listIds: number[] = [];
  for (let lesson = 1; lesson <= upTo; lesson += 1) {
    const name = settings.lessonLists[lesson] ?? lessonListName(preset, lesson);
    const id = byName.get(name.trim().toLowerCase());
    if (id !== undefined && !listIds.includes(id)) listIds.push(id);
  }
  if (listIds.length > 0) {
    const rows = await db.getAllAsync<{ id: number }>(
      `SELECT DISTINCT i.word_id AS id FROM word_list_items i JOIN words w ON w.id = i.word_id
        WHERE i.list_id IN (SELECT value FROM json_each(?))`,
      JSON.stringify(listIds),
    );
    for (const { id } of rows) ids.add(id);
  }
  return ids;
}

/** The JLPT augmentation of a lesson: `vocab_jlpt` 5 up to lesson 25, 4 or 5 after. */
async function getJlptWords(lesson: number): Promise<Set<number>> {
  const rows = await getDatabase().getAllAsync<{ id: number }>(
    'SELECT id FROM words WHERE vocab_jlpt IN (SELECT value FROM json_each(?))',
    JSON.stringify(lesson <= 25 ? [5] : [4, 5]),
  );
  return new Set(rows.map((r) => r.id));
}

interface PoolCandidate {
  entry: GrammarDrillPoolEntry;
  source: 'lesson' | 'jlpt';
}

/** The pool sentences of lesson `lesson`: grammar of lessons ≤ N, words of the lessons (else with the augmentation). */
function poolCandidates(lesson: number, vocabulary: ReadonlySet<number>, jlpt: ReadonlySet<number>, exclude: ReadonlySet<string>): PoolCandidate[] {
  const out: PoolCandidate[] = [];
  for (const entry of poolEntries()) {
    if (entry.m > lesson || exclude.has(`s:${entry.id}`)) continue;
    if (entry.w.every((w) => vocabulary.has(w))) out.push({ entry, source: 'lesson' });
    else if (entry.w.every((w) => vocabulary.has(w) || jlpt.has(w))) out.push({ entry, source: 'jlpt' });
  }
  return out;
}

const particlePattern = (particle: string): string | undefined => PARTICLE_PATTERNS.find((p) => p.particles.includes(particle))?.id;

/** The patterns a form item can practise at lesson `lesson` (a form's first teacher). */
function formPatternsUpTo(lesson: number): Set<string> {
  const ids = new Set<string>();
  for (const form of Object.keys(FORM_SHAPES) as FormId[]) {
    const at = formTaughtAt(form);
    if (at !== null && at <= lesson) ids.add(formPattern(form));
  }
  return ids;
}

/** The particle patterns of a pool entry that its evidence says can have choices at lesson `lesson`. */
function offerableParticles(entry: GrammarDrillPoolEntry, lesson: number): string[] {
  const ids: string[] = [];
  for (const [, answer, ...attested] of entry.e) {
    const id = particlePattern(String(answer));
    if (!id || (getPattern(id)?.mnn ?? Infinity) > lesson) continue;
    const left = particleDistractorCandidates(String(answer), lesson).filter((p) => !attested.includes(p));
    if (left.length >= 2 && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/**
 * Which pool sentences to break down: patterns in turn (missed, then lesson N's, then longest ago, the seed deciding
 * between equals), one sentence each and round again, lesson words first unless they give a pattern too few. Which sentence is the seed's,
 * the richer more often, so the next round brings others. Before the breakdown a pool entry's points are guessed: its
 * particle evidence, and its patterns that teach a form.
 */
function choosePoolSentences(
  candidates: readonly PoolCandidate[],
  lesson: number,
  misses: readonly string[],
  last: ReadonlyMap<string, string>,
  rng: Random,
): PoolCandidate[] {
  const forms = formPatternsUpTo(lesson);
  // A weighted random order: larger keys first, key = u^(1 / weight).
  const scored = candidates
    .map((c) => {
      const lessons = c.entry.p.map((id) => getPattern(id)?.mnn ?? 0);
      const points = [...new Set([...offerableParticles(c.entry, lesson), ...c.entry.p.filter((id) => forms.has(id))])];
      const score = new Set(c.entry.p).size + (lessons.includes(lesson) ? 1 : 0);
      return { c, points, key: rng.next() ** (1 / (score + 1) ** 2) };
    })
    .filter((s) => s.points.length > 0)
    .sort((a, b) => Number(b.c.source === 'lesson') - Number(a.c.source === 'lesson') || b.key - a.key);
  const byPattern = new Map<string, (typeof scored)[number][]>();
  for (const s of scored) {
    for (const id of s.points) {
      const list = byPattern.get(id);
      if (list) list.push(s);
      else byPattern.set(id, [s]);
    }
  }
  // Too few with the lesson words: the augmentation's take their turn among them.
  for (const list of byPattern.values()) {
    if (list.filter((s) => s.c.source === 'lesson').length < GRAMMAR_DRILL_FEW) list.sort((a, b) => b.key - a.key);
  }
  const missRank = new Map(misses.map((id, i) => [id, i]));
  const patterns = rng.shuffle([...byPattern.keys()]).sort(
    (a, b) =>
      (missRank.get(a) ?? Infinity) - (missRank.get(b) ?? Infinity) ||
      Number(getPattern(b)?.mnn === lesson) - Number(getPattern(a)?.mnn === lesson) ||
      (last.get(a) ?? '').localeCompare(last.get(b) ?? ''),
  );
  const picked = new Set<(typeof scored)[number]>();
  for (let grew = true; grew && picked.size < GRAMMAR_DRILL_POOL_PICKS; ) {
    grew = false;
    for (const id of patterns) {
      const next = byPattern.get(id)?.find((s) => !picked.has(s));
      if (!next || picked.size >= GRAMMAR_DRILL_POOL_PICKS) continue;
      picked.add(next);
      grew = true;
    }
  }
  return [...picked].map((s) => s.c);
}

/** The patterns lesson `lesson`'s drill can ask: particle patterns and the patterns that teach a form, all ≤ N. */
function drillablePatterns(lesson: number): string[] {
  const particles = PARTICLE_PATTERNS.map((p) => p.id).filter((id) => (getPattern(id)?.mnn ?? Infinity) <= lesson);
  return [...new Set([...particles, ...formPatternsUpTo(lesson)])];
}

/** Ids for the breakdown cache of lines that are no corpus sentence (negative: corpus ids are positive). */
const notesCacheId = (key: string): number => -1 - hashString(`n:${key}`);
const exampleCacheId = (id: string): number => -1 - hashString(`e:${id}`);

/** No detected pattern beyond lesson N (a pattern no lesson teaches is no reason to drop a line of the course). */
const withinLesson = (pieces: readonly Piece[], lesson: number): boolean => patternsInLine(pieces).every((p) => p.mnn === null || p.mnn <= lesson);

/**
 * The particles the corpus attests in each particle blank of these lines (notes lines and examples: the pool brings
 * its own): a word pair on both sides (a side at punctuation or the sentence's edge counts as attested), or the line
 * with that particle in the corpus. Two statements for all of them.
 */
async function attestedInLines(lines: readonly { text: string; pieces: Piece[]; fromNotes: boolean }[], lesson: number): Promise<Map<number, string[]>[]> {
  const slots = lines.map(({ text, pieces, fromNotes }) =>
    particleBlanks(pieces, lesson).map((b) => {
      const slot = particleSlot(text, pieces, b.index);
      return {
        index: b.index,
        before: slot.before ? pieceKey(slot.before) : null,
        after: slot.after ? pieceKey(slot.after) : null,
        texts: particleDistractorCandidates(b.answer, lesson, fromNotes).map((p) => ({ particle: p, text: slot.left + p + slot.right })),
      };
    }),
  );
  const all = slots.flat();
  if (all.length === 0) return lines.map(() => new Map());
  const keys = new Set<string>();
  const texts = new Set<string>();
  for (const s of all) {
    if (s.before) keys.add(s.before);
    if (s.after) keys.add(s.after);
    for (const t of s.texts) {
      keys.add(`g:${t.particle}`);
      texts.add(t.text);
    }
  }
  const db = getDatabase();
  const [pairRows, textRows] = await Promise.all([
    db.getAllAsync<{ prev: string; next: string }>(
      `SELECT prev, next FROM word_bigrams WHERE prev IN (SELECT value FROM json_each(?)) AND next IN (SELECT value FROM json_each(?))`,
      JSON.stringify([...keys]),
      JSON.stringify([...keys]),
    ),
    db.getAllAsync<{ japanese: string }>('SELECT japanese FROM sentences WHERE japanese IN (SELECT value FROM json_each(?))', JSON.stringify([...texts])),
  ]);
  const pairs = new Set(pairRows.map((r) => `${r.prev} ${r.next}`));
  const corpus = new Set(textRows.map((r) => r.japanese));
  return slots.map(
    (line) =>
      new Map(
        line.map((s) => [
          s.index,
          s.texts
            .filter(({ particle, text }) => {
              const key = `g:${particle}`;
              const both = (s.before === null || pairs.has(`${s.before} ${key}`)) && (s.after === null || pairs.has(`${key} ${s.after}`));
              return both || corpus.has(text);
            })
            .map((t) => t.particle),
        ]),
      ),
  );
}

export interface GrammarDrillOptions {
  seed: number;
  /** Sentence keys to leave out (Again: the items' `key`s of the session before). */
  exclude?: Iterable<string>;
  preset?: CoursePreset;
  now?: Date;
}

/**
 * Lesson `lesson`'s grammar drill: up to 10 items (utils/grammarDrillSession.ts). Only the 20-30 sentences it picks
 * are broken down and checked again (words, patterns ≤ N, the evidence's blanks), so a stale pool only loses items.
 */
export async function buildGrammarDrill(lesson: number, options: GrammarDrillOptions): Promise<GrammarDrillItem[]> {
  const preset = options.preset ?? COURSE_PRESETS[0];
  const exclude = new Set(options.exclude ?? []);
  const rng = createRandom(options.seed ^ 0x5bd1e995);
  const [vocabulary, jlpt, misses, last, notes] = await Promise.all([
    getCourseVocabulary(lesson, preset),
    getJlptWords(lesson),
    getGrammarMisses(options.now),
    getGrammarLastPractised(),
    getLessonNoteLinesUpTo(preset.id, lesson),
  ]);

  const picked = choosePoolSentences(poolCandidates(lesson, vocabulary, jlpt, exclude), lesson, misses, last, rng);
  const notesPicked = rng.shuffle(notes.filter((n) => !exclude.has(`n:${n.key}`))).slice(0, GRAMMAR_DRILL_NOTES_PICKS);
  const examples = drillablePatterns(lesson)
    .filter((id) => !exclude.has(`e:${id}`))
    .map((id) => getPattern(id))
    .filter((p) => p !== undefined);

  const rows =
    picked.length === 0
      ? []
      : await getDatabase().getAllAsync<{ id: number; japanese: string; english: string }>(
          'SELECT id, japanese, english FROM sentences WHERE id IN (SELECT value FROM json_each(?))',
          JSON.stringify(picked.map((p) => p.entry.id)),
        );
  const byId = new Map(rows.map((r) => [r.id, r]));
  const corpus = picked.filter((p) => byId.has(p.entry.id));
  const breakdowns = await breakDownCorpus(
    [
      ...corpus.map((p) => ({ id: p.entry.id, japanese: (byId.get(p.entry.id) as { japanese: string }).japanese })),
      ...notesPicked.map((n) => ({ id: notesCacheId(n.key), japanese: n.text })),
      ...examples.map((p) => ({ id: exampleCacheId(p.id), japanese: p.example.ja })),
    ],
    { kanjiBoxes: false },
  );

  const sentences: GrammarDrillSentence[] = [];
  corpus.forEach(({ entry, source }, i) => {
    const { text, pieces } = breakdowns[i];
    // Checked again: every word in the lesson's words (or the augmentation), no unknown piece, grammar ≤ N.
    const allowed = (id: number) => vocabulary.has(id) || (source === 'jlpt' && jlpt.has(id));
    if (pieces.some((p) => p.kind === 'unknown' || (p.kind === 'word' && !allowed(p.match.word.id)))) return;
    const patterns = patternsInLine(pieces);
    if (patterns.some((p) => p.mnn === null || p.mnn > lesson)) return;
    // The evidence of a blank counts only where the blank still is.
    const attested = new Map<number, string[]>();
    for (const [index, answer, ...rest] of entry.e) {
      if (pieces[Number(index)]?.text === answer) attested.set(Number(index), rest.map(String));
    }
    sentences.push({ key: `s:${entry.id}`, source, text, pieces, english: (byId.get(entry.id) as { english: string }).english, patterns: patterns.map((p) => p.id), attested });
  });

  const lines: { key: string; source: GrammarDrillSource; text: string; pieces: Piece[]; english: string | null }[] = [];
  notesPicked.forEach((n, i) => {
    const { text, pieces } = breakdowns[corpus.length + i];
    if (withinLesson(pieces, lesson)) lines.push({ key: `n:${n.key}`, source: 'notes', text, pieces, english: null });
  });
  examples.forEach((p, i) => {
    const { text, pieces } = breakdowns[corpus.length + notesPicked.length + i];
    if (withinLesson(pieces, lesson)) lines.push({ key: `e:${p.id}`, source: 'example', text, pieces, english: p.example.en });
  });
  const attested = await attestedInLines(
    lines.map((l) => ({ text: l.text, pieces: l.pieces, fromNotes: l.source === 'notes' })),
    lesson,
  );
  lines.forEach((l, i) => sentences.push({ ...l, patterns: patternsInLine(l.pieces).map((p) => p.id), attested: attested[i] }));

  return buildGrammarDrillSession({ lesson, sentences, misses, lastPractised: last, seed: options.seed, exclude });
}

/**
 * Whether lesson `lesson` has a drill (the lesson page's button): a pool sentence that fits the lesson and has a
 * particle blank with choices. Nothing is broken down.
 */
export async function getGrammarDrillReady(lesson: number, preset: CoursePreset = COURSE_PRESETS[0]): Promise<boolean> {
  const [vocabulary, jlpt] = await Promise.all([getCourseVocabulary(lesson, preset), getJlptWords(lesson)]);
  return poolCandidates(lesson, vocabulary, jlpt, new Set()).some((c) => offerableParticles(c.entry, lesson).length > 0);
}
