import type { GrammarRetention } from '@/services/db/grammarRetention';
import { createRandom, hashString, type Random } from '@/utils/daily/seed';
import { formPattern, formTaughtAt, FORM_SHAPES, PARTICLE_PATTERNS, type FormId } from '@/utils/grammarDrill';
import { GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';
import { transformations } from '@/utils/transformations';
import { workbook } from '@/utils/workbook';

/**
 * The guided session (docs/guided-session.md): one Start on Today that runs today's pattern through Remember, Practise,
 * Say it and For real. Pure: what is planned, which pattern, which questions; services/db/guide.ts brings the data.
 */

export const GUIDE_LENGTHS = [5, 15, 30] as const;
export type GuideLength = (typeof GUIDE_LENGTHS)[number];
export const DEFAULT_GUIDE_LENGTH: GuideLength = 15;

export type GuideStep = 'remember' | 'practise' | 'say' | 'real';
export const STEP_NAMES: Record<GuideStep, string> = { remember: 'Remember', practise: 'Practise', say: 'Say it', real: 'For real' };

export interface GuideBudget {
  writing: number;
  cards: number;
  questions: number;
  /** Questions on today's pattern, while there are that many. */
  onPattern: number;
  say: number;
}

export const GUIDE_BUDGETS: Record<GuideLength, GuideBudget> = {
  5: { writing: 0, cards: 6, questions: 3, onPattern: 3, say: 0 },
  15: { writing: 3, cards: 10, questions: 5, onPattern: 3, say: 3 },
  30: { writing: 6, cards: 20, questions: 10, onPattern: 4, say: 5 },
};

/** The day's session, kept from Start to the next day. */
export interface GuideDay {
  /** Local date YYYY-MM-DD. */
  date: string;
  length: GuideLength;
  lesson: number;
  pattern: string;
  /** The writing route's source, as Today had it at Start. */
  writingSource: string;
  steps: GuideStep[];
  done: GuideStep[];
  /** Answered in Remember: `w:<kanji id>`, `c:<card key>`. */
  remembered: string[];
  /** Questions answered in Practise, and how many of them were on the pattern. */
  asked: string[];
  onPattern: number;
  /** Prompts answered in Say it, and the Japanese of each. */
  sayKeys: string[];
  said: string[];
  /** Time spent in the steps. */
  ms: number;
}

/** What the `guide` settings area holds: synced, so a restore or a new device carries it (the newer device's wins). */
export interface GuideStored {
  day: GuideDay | null;
  length: GuideLength;
  /** Keys of questions, prompts and lines shown lately, oldest first. */
  shown: string[];
  /** Patterns answered "Not yet", by the day of it: due again from the next day. */
  notYet: Record<string, string>;
  /** The last session's pattern; `kind` is missing in older values. */
  last: { date: string; pattern: string; kind?: PatternKind } | null;
}

/** New: never practised when it was taken. */
export type PatternKind = 'new' | 'old';

export const SHOWN_MAX = 400;

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const isLength = (value: unknown): value is GuideLength => GUIDE_LENGTHS.includes(value as GuideLength);
const isStep = (value: string): value is GuideStep => Object.hasOwn(STEP_NAMES, value);

function parseDay(value: unknown): GuideDay | null {
  const d = record(value);
  const steps = strings(d.steps).filter(isStep);
  if (typeof d.date !== 'string' || typeof d.pattern !== 'string' || typeof d.lesson !== 'number' || !isLength(d.length) || steps.length === 0) return null;
  return {
    date: d.date,
    length: d.length,
    lesson: d.lesson,
    pattern: d.pattern,
    writingSource: typeof d.writingSource === 'string' ? d.writingSource : 'all',
    steps,
    done: strings(d.done).filter(isStep),
    remembered: strings(d.remembered),
    asked: strings(d.asked),
    onPattern: typeof d.onPattern === 'number' ? d.onPattern : 0,
    sayKeys: strings(d.sayKeys),
    said: strings(d.said),
    ms: typeof d.ms === 'number' && d.ms > 0 ? d.ms : 0,
  };
}

/** A stored value of any age or shape, read defensively. */
export function parseGuide(value: unknown): GuideStored {
  const s = record(value);
  const last = record(s.last);
  return {
    day: parseDay(s.day),
    length: isLength(s.length) ? s.length : DEFAULT_GUIDE_LENGTH,
    shown: strings(s.shown).slice(-SHOWN_MAX),
    notYet: Object.fromEntries(Object.entries(record(s.notYet)).filter((e): e is [string, string] => typeof e[1] === 'string')),
    last:
      typeof last.date === 'string' && typeof last.pattern === 'string'
        ? { date: last.date, pattern: last.pattern, ...(last.kind === 'new' || last.kind === 'old' ? { kind: last.kind } : {}) }
        : null,
  };
}

/** `shown` with these keys newest, bounded. */
export function remember(shown: readonly string[], keys: readonly string[]): string[] {
  const fresh = new Set(keys);
  return [...shown.filter((k) => !fresh.has(k)), ...fresh].slice(-SHOWN_MAX);
}

export function stepsFor({ length, due }: { length: GuideLength; due: { writing: number; cards: number } }): GuideStep[] {
  const budget = GUIDE_BUDGETS[length];
  const steps: GuideStep[] = [];
  if ((budget.writing > 0 && due.writing > 0) || (budget.cards > 0 && due.cards > 0)) steps.push('remember');
  steps.push('practise');
  if (budget.say > 0) steps.push('say');
  steps.push('real');
  return steps;
}

/** The first step not done, or null when the session is over. */
export const nextStep = (day: GuideDay): GuideStep | null => day.steps.find((s) => !day.done.includes(s)) ?? null;

/** "2 of 4". */
export const stepPosition = (day: GuideDay, step: GuideStep): { position: number; total: number } => ({
  position: day.steps.indexOf(step) + 1,
  total: day.steps.length,
});

// ---- the pattern of the day ----

export interface PatternCandidate {
  id: string;
  lesson: number;
  /** Has "Change the sentence" items. */
  sayable: boolean;
}

/** The patterns up to `lesson` that Practise can ask, in course order. */
export function patternCandidates(lesson: number): PatternCandidate[] {
  const ids = new Set<string>(workbook.filter((e) => e.lesson <= lesson).map((e) => e.patternId));
  for (const p of PARTICLE_PATTERNS) ids.add(p.id);
  for (const form of Object.keys(FORM_SHAPES) as FormId[]) {
    const at = formTaughtAt(form);
    if (at !== null && at <= lesson) ids.add(formPattern(form));
  }
  return GRAMMAR_PATTERNS.filter((p) => p.mnn !== null && p.mnn <= lesson && ids.has(p.id)).map((p) => ({
    id: p.id,
    lesson: p.mnn as number,
    sayable: (transformations[p.id]?.length ?? 0) > 0,
  }));
}

function yesterday(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const prev = new Date(y, m - 1, d - 1, 12);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-${pad(prev.getDate())}`;
}

export interface PatternChoice {
  candidates: readonly PatternCandidate[];
  lesson: number;
  retention: ReadonlyMap<string, GrammarRetention>;
  notYet: Readonly<Record<string, string>>;
  today: string;
  last: GuideStored['last'];
}

export const patternKind = (id: string, retention: ReadonlyMap<string, GrammarRetention>, notYet: Readonly<Record<string, string>>): PatternKind =>
  !retention.has(id) && notYet[id] === undefined ? 'new' : 'old';

type Ranked = { c: PatternCandidate; order: number; tier: number; key: string };
const byRank = (newestFirst: number) => (a: Ranked, b: Ranked) =>
  a.tier - b.tier ||
  (a.tier === newestFirst ? b.key.localeCompare(a.key) : a.key.localeCompare(b.key)) ||
  Number(b.c.sayable) - Number(a.c.sayable) ||
  a.order - b.order;

/**
 * New and old take turns. New: never practised, the current lesson's first, then earlier lessons', the latest first.
 * Old: a miss not corrected or a "Not yet" (newest first), the longest overdue, the longest untouched. After a new one
 * comes an old one only when it is missed or due. A pattern with things to say wins a tie. Never yesterday's while
 * there is another.
 */
export function choosePattern({ candidates, lesson, retention, notYet, today, last }: PatternChoice): string | null {
  const skip = last && last.date === yesterday(today) ? last.pattern : null;
  const others = candidates.filter((c) => c.id !== skip);
  const open = others.length > 0 ? others : candidates;
  const fresh: Ranked[] = [];
  const old: Ranked[] = [];
  open.forEach((c, order) => {
    if (patternKind(c.id, retention, notYet) === 'new') {
      fresh.push({ c, order, tier: c.lesson === lesson ? 0 : 1, key: String(100 - c.lesson).padStart(3, '0') });
      return;
    }
    const entry = retention.get(c.id);
    const unsaid = notYet[c.id] !== undefined && notYet[c.id] < today;
    if (unsaid || (entry && !entry.lastCorrect)) old.push({ c, order, tier: 0, key: unsaid ? notYet[c.id] : (entry as GrammarRetention).lastDay });
    else if (entry && entry.revisitDay <= today) old.push({ c, order, tier: 1, key: entry.revisitDay });
    else old.push({ c, order, tier: 2, key: entry?.lastDay ?? notYet[c.id] });
  });
  fresh.sort(byRank(-1));
  old.sort(byRank(0));
  const waiting = old.length > 0 && old[0].tier < 2;
  const taken = last?.kind === 'new' && waiting ? old[0] : (fresh[0] ?? old[0]);
  return taken?.c.id ?? null;
}

/**
 * The order in which the patterns other than today's get a question in Practise: uncorrected misses, "Not yet" from
 * an earlier day, the longest overdue, then those practised (longest ago first), then earlier lessons' unpractised.
 * The current lesson's unpractised come last: each waits to be a pattern of the day.
 */
export function reviewOrder({ candidates, lesson, retention, notYet, today, pattern }: Omit<PatternChoice, 'last'> & { pattern: string }): string[] {
  return candidates
    .filter((c) => c.id !== pattern)
    .map((c, order): Ranked => {
      const entry = retention.get(c.id);
      if (entry && !entry.lastCorrect) return { c, order, tier: 0, key: entry.lastDay };
      if (notYet[c.id] !== undefined && notYet[c.id] < today) return { c, order, tier: 1, key: notYet[c.id] };
      if (entry && entry.revisitDay <= today) return { c, order, tier: 2, key: entry.revisitDay };
      if (entry || notYet[c.id] !== undefined) return { c, order, tier: 3, key: entry?.lastDay ?? notYet[c.id] };
      return { c, order, tier: c.lesson === lesson ? 5 : 4, key: String(100 - c.lesson).padStart(3, '0') };
    })
    .sort(byRank(-1))
    .map((r) => r.c.id);
}

/** A Practise answer: kept with the day, and a "Not yet" of an earlier day is used up. */
export function questionAnswered(stored: GuideStored, item: { key: string; patternId: string }, today: string): GuideStored {
  const { day } = stored;
  if (!day) return stored;
  const { [item.patternId]: since, ...rest } = stored.notYet;
  return {
    ...stored,
    day: { ...day, asked: [...day.asked, item.key], onPattern: day.onPattern + (item.patternId === day.pattern ? 1 : 0) },
    shown: remember(stored.shown, [item.key]),
    notYet: since !== undefined && since < today ? rest : stored.notYet,
  };
}

// ---- questions and prompts ----

/** Unseen first, then the longest ago; the seed decides between equals. */
function freshFirst<T extends { key: string }>(items: readonly T[], shown: readonly string[], random: Random): T[] {
  const at = new Map(shown.map((key, i) => [key, i]));
  return random.shuffle([...items]).sort((a, b) => (at.get(a.key) ?? -1) - (at.get(b.key) ?? -1));
}

export interface QuestionPick<T> {
  pool: readonly T[];
  pattern: string;
  /** The other patterns, the most wanted first (`reviewOrder`). */
  others: readonly string[];
  count: number;
  onPattern: number;
  shown: readonly string[];
  /** Answered in this session already. */
  exclude?: readonly string[];
  seed: number;
}

/**
 * `count` questions: `onPattern` on today's pattern while there are that many, then one of each other pattern in the
 * order given before a second of any, then more of today's. No question twice.
 */
export function pickQuestions<T extends { key: string; patternId: string }>({ pool, pattern, others, count, onPattern, shown, exclude = [], seed }: QuestionPick<T>): T[] {
  const random = createRandom(seed);
  const gone = new Set(exclude);
  const unique = new Map<string, T>();
  for (const item of pool) if (!gone.has(item.key)) unique.set(item.key, item);
  const ordered = freshFirst([...unique.values()], shown, random);
  const picked: T[] = [];
  const take = (item: T) => {
    if (picked.length < count && !picked.includes(item)) picked.push(item);
  };
  const today = ordered.filter((i) => i.patternId === pattern);
  today.slice(0, Math.max(0, onPattern)).forEach(take);
  const queues = others.filter((id) => id !== pattern).map((id) => ordered.filter((i) => i.patternId === id));
  for (let round = 0; picked.length < count && queues.some((list) => list[round]); round += 1) {
    for (const list of queues) if (list[round]) take(list[round]);
  }
  ordered.filter((i) => i.patternId !== pattern).forEach(take);
  today.forEach(take);
  return random.shuffle(picked);
}

/**
 * Today's pattern's prompts first (the kinds in turn, unseen first), then the fallback's to make up the count. A `held`
 * one (its question was just asked in Practise) comes only when nothing else is left.
 */
export function pickPrompts<T extends { key: string; kind: string }>(
  { own, other, count, shown, exclude = [], held = [], seed }: {
    own: readonly T[];
    other: readonly T[];
    count: number;
    shown: readonly string[];
    exclude?: readonly string[];
    held?: readonly string[];
    seed: number;
  },
): T[] {
  const random = createRandom(seed);
  const gone = new Set(exclude);
  const mixed = (items: readonly T[]): T[] => {
    const kinds = [...new Set(items.map((i) => i.kind))].map((kind) => items.filter((i) => i.kind === kind));
    const out: T[] = [];
    for (let n = 0; kinds.some((list) => list[n]); n += 1) for (const list of kinds) if (list[n]) out.push(list[n]);
    return out;
  };
  // The kinds in turn among the unseen, and only then among the seen.
  const inTurn = (items: readonly T[]): T[] => {
    const ordered = freshFirst(items.filter((i) => !gone.has(i.key)), shown, random);
    return [...mixed(ordered.filter((i) => !shown.includes(i.key))), ...mixed(ordered.filter((i) => shown.includes(i.key)))];
  };
  const later = new Set(held);
  const now = (items: readonly T[]) => items.filter((i) => !later.has(i.key));
  return [...inTurn(now(own)), ...inTurn(now(other)), ...inTurn([...own, ...other].filter((i) => later.has(i.key)))].slice(0, Math.max(0, count));
}

export const guideSeed = (date: string, part: string): number => hashString(`${date}:${part}`);

/** "is due again tomorrow". Due, not "comes back": a short or crowded session may have no room for it that day. */
export function dueAgain(revisitDay: string, today: string): string {
  const day = (date: string) => Date.parse(`${date}T12:00:00Z`);
  const days = Math.max(1, Math.round((day(revisitDay) - day(today)) / 86_400_000));
  return days === 1 ? 'is due again tomorrow' : `is due again in ${days} days`;
}
