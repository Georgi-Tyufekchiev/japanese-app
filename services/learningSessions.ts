import { learningStorage } from './learningStorage';
import { AppState, type AppStateStatus } from 'react-native';

const KEY = 'learning-sessions-v1';
const DAYS = 14;
const MAX_SESSIONS = 200;

export type LearningKind = 'grammar' | 'practice' | 'flashcards' | 'writing';
export type LearningOutcome = 'completed' | 'abandoned' | 'unfinished';

export interface LearningSessionSummary {
  date: string;
  kind: LearningKind;
  outcome: LearningOutcome;
  answers: number;
  correct: number;
  elapsedMs: number;
  features: Record<string, number>;
}

export interface LearningTimingEvent {
  date: string;
  kind: LearningKind;
  elapsedMs: number;
}

export interface LearningSessionsReport {
  from: string;
  through: string;
  totals: {
    starts: number;
    completed: number;
    abandoned: number;
    unfinished: number;
    answers: number;
    correct: number;
    elapsedMs: number;
  };
  byKind: Record<
    LearningKind,
    {
      starts: number;
      completed: number;
      abandoned: number;
      unfinished: number;
      answers: number;
      correct: number;
      elapsedMs: number;
    }
  >;
  features: Record<string, number>;
  sessions: LearningSessionSummary[];
  timingEvents: LearningTimingEvent[];
}

interface StoredSession extends LearningSessionSummary {
  token: string;
}
interface StoredData {
  sessions: StoredSession[];
  timingEvents: LearningTimingEvent[];
}
interface Active {
  kind: LearningKind;
  date: string;
  startedAt: number;
  elapsedMs: number;
  answers: number;
  correct: number;
  features: Record<string, number>;
  pausedAt: number | null;
  questionStartedAt: number | null;
  questionElapsedMs: number;
  questionActive: boolean;
}
const active = new Map<string, Active>();
let writeQueue: Promise<void> = Promise.resolve();
const localDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function enqueueUpdate(update: (data: StoredData) => StoredData): Promise<void> {
  writeQueue = writeQueue
    .then(async () => {
      try {
        const store = learningStorage();
        const raw = await store.getItemAsync(KEY);
        let data: StoredData = { sessions: [], timingEvents: [] };
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as Partial<StoredData>;
            data = {
              sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
              timingEvents: Array.isArray(parsed.timingEvents) ? parsed.timingEvents : [],
            };
          } catch {
            /* Treat corrupt local data as an empty report. */
          }
        }
        await store.setItemAsync(KEY, JSON.stringify(prune(update(data), new Date())));
      } catch {
        /* Tracking is best effort and must never interrupt study. */
      }
    })
    .catch(() => undefined);
  return writeQueue;
}

const kinds: LearningKind[] = ['grammar', 'practice', 'flashcards', 'writing'];
const outcomes: LearningOutcome[] = ['completed', 'abandoned', 'unfinished'];
const allowedFeatures = [
  'classic',
  'mixed',
  'workbook',
  'flashcard',
  'produce',
  'writing',
  'reading',
  'listening',
  'cloze',
  'compounds',
  'other',
];
function validDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}
function count(value: unknown): number {
  return Number.isFinite(value) && typeof value === 'number'
    ? Math.min(1_000_000_000, Math.max(0, Math.floor(value)))
    : 0;
}
function prune(data: StoredData, now: Date): StoredData {
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DAYS - 1));
  const from = localDate(first),
    through = localDate(now);
  const sessions = (Array.isArray(data.sessions) ? data.sessions : [])
    .filter(
      (row) =>
        row &&
        validDate(row.date) &&
        row.date >= from &&
        row.date <= through &&
        kinds.includes(row.kind) &&
        outcomes.includes(row.outcome),
    )
    .map((row) => ({
      token: typeof row.token === 'string' ? row.token.slice(0, 64) : '',
      date: row.date,
      kind: row.kind,
      outcome: row.outcome,
      answers: count(row.answers),
      correct: count(row.correct),
      elapsedMs: count(row.elapsedMs),
      features: cleanFeatures(row.features),
    }))
    .filter((row) => row.token.length > 0)
    .slice(-MAX_SESSIONS);
  const timingEvents = (Array.isArray(data.timingEvents) ? data.timingEvents : [])
    .filter((row) => row && validDate(row.date) && row.date >= from && row.date <= through && kinds.includes(row.kind))
    .map((row) => ({ date: row.date, kind: row.kind, elapsedMs: count(row.elapsedMs) }))
    .slice(-1000);
  return { sessions, timingEvents };
}
function cleanFeatures(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object') return {};
  const result: Record<string, number> = {};
  for (const [key, amount] of Object.entries(value)) if (allowedFeatures.includes(key)) result[key] = count(amount);
  return result;
}

/** Starts anonymous local tracking and returns an in-memory handle. The local join key is stripped before export. */
export function startLearningSession(kind: LearningKind, now = Date.now()): string {
  const token = `${now}-${Math.random().toString(36).slice(2)}`;
  active.set(token, {
    kind,
    date: localDate(new Date(now)),
    startedAt: now,
    elapsedMs: 0,
    answers: 0,
    correct: 0,
    features: {},
    pausedAt: AppState.currentState === 'active' ? null : now,
    questionStartedAt: null,
    questionElapsedMs: 0,
    questionActive: false,
  });
  void enqueueUpdate((data) => ({
    ...data,
    sessions: [
      ...data.sessions,
      {
        token,
        date: localDate(new Date(now)),
        kind,
        outcome: 'unfinished' as const,
        answers: 0,
        correct: 0,
        elapsedMs: 0,
        features: {},
      },
    ].slice(-MAX_SESSIONS),
  }));
  return token;
}

/** Begin the visible prompt clock. */
export function startLearningQuestion(token: string, now = Date.now()): void {
  const session = active.get(token);
  if (session) {
    session.questionElapsedMs = 0;
    session.questionActive = true;
    session.questionStartedAt = session.pausedAt === null ? now : null;
  }
}

/** Records one answered item. `feature` must be a broad format/category label, never a prompt or content ID. */
export function recordLearningAnswer(token: string, feature: string, correct: boolean, now = Date.now()): void {
  const session = active.get(token);
  if (!session) return;
  const elapsedMs = Math.max(
    0,
    session.questionElapsedMs + (session.questionStartedAt === null ? 0 : now - session.questionStartedAt),
  );
  session.questionStartedAt = null;
  session.questionElapsedMs = 0;
  session.questionActive = false;
  session.answers += 1;
  if (correct) session.correct += 1;
  const safeFeature = allowedFeatures.includes(feature) ? feature : 'other';
  session.features[safeFeature] = (session.features[safeFeature] ?? 0) + 1;
  const partial = {
    answers: session.answers,
    correct: session.correct,
    features: { ...session.features },
    elapsedMs: session.elapsedMs + (session.pausedAt === null ? Math.max(0, now - session.startedAt) : 0),
  };
  void enqueueUpdate((data) => {
    const timingEvents = [...data.timingEvents, { date: session.date, kind: session.kind, elapsedMs }];
    return {
      sessions: data.sessions.map((row) => (row.token === token ? { ...row, ...partial } : row)),
      timingEvents: timingEvents.slice(-1000),
    };
  });
}

/** Exclude time while the app is backgrounded; exported for an explicit pause control if one is added. */
export function pauseLearningSession(token: string, now = Date.now()): void {
  const session = active.get(token);
  if (session && session.pausedAt === null) {
    session.elapsedMs += Math.max(0, now - session.startedAt);
    if (session.questionStartedAt !== null) {
      session.questionElapsedMs += Math.max(0, now - session.questionStartedAt);
      session.questionStartedAt = null;
    }
    session.pausedAt = now;
  }
}
export function resumeLearningSession(token: string, now = Date.now()): void {
  const session = active.get(token);
  if (session && session.pausedAt !== null) {
    session.startedAt = now;
    session.pausedAt = null;
    if (session.questionActive) session.questionStartedAt = now;
  }
}

export function finishLearningSession(token: string, outcome: LearningOutcome, now = Date.now()): void {
  const session = active.get(token);
  if (!session) return;
  if (session.pausedAt === null) session.elapsedMs += Math.max(0, now - session.startedAt);
  session.startedAt = now;
  const summary: LearningSessionSummary = {
    date: session.date,
    kind: session.kind,
    outcome,
    answers: session.answers,
    correct: session.correct,
    elapsedMs: session.elapsedMs,
    features: session.features,
  };
  active.delete(token);
  void enqueueUpdate((data) => ({
    ...data,
    sessions: data.sessions.map((row) => (row.token === token ? { ...summary, token } : row)),
  }));
}

const EMPTY_KIND = () => ({
  starts: 0,
  completed: 0,
  abandoned: 0,
  unfinished: 0,
  answers: 0,
  correct: 0,
  elapsedMs: 0,
});
export async function getLearningSessions(now = new Date()): Promise<LearningSessionsReport> {
  await writeQueue;
  const through = localDate(now);
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DAYS - 1));
  const from = localDate(first);
  let stored: StoredData = { sessions: [], timingEvents: [] };
  try {
    const store = learningStorage();
    const raw = await store.getItemAsync(KEY);
    if (raw) stored = prune(JSON.parse(raw) as StoredData, now);
  } catch {
    /* Optional reporting data. */
  }
  const sessions = stored.sessions.map(({ token: _token, ...row }) => row);
  const timingEvents = stored.timingEvents;
  const totals = EMPTY_KIND();
  const byKind: LearningSessionsReport['byKind'] = {
    grammar: EMPTY_KIND(),
    practice: EMPTY_KIND(),
    flashcards: EMPTY_KIND(),
    writing: EMPTY_KIND(),
  };
  const features: Record<string, number> = {};
  for (const row of sessions) {
    totals.starts += 1;
    byKind[row.kind].starts += 1;
    if (row.outcome === 'completed') {
      totals.completed += 1;
      byKind[row.kind].completed += 1;
    } else if (row.outcome === 'abandoned') {
      totals.abandoned += 1;
      byKind[row.kind].abandoned += 1;
    } else {
      totals.unfinished += 1;
      byKind[row.kind].unfinished += 1;
    }
    totals.answers += row.answers;
    byKind[row.kind].answers += row.answers;
    totals.correct += row.correct;
    byKind[row.kind].correct += row.correct;
    totals.elapsedMs += row.elapsedMs;
    byKind[row.kind].elapsedMs += row.elapsedMs;
    for (const [feature, count] of Object.entries(row.features)) features[feature] = (features[feature] ?? 0) + count;
  }
  return { from, through, totals, byKind, features, sessions, timingEvents };
}

/** Removes every locally recorded learning-session record. */
export async function resetLearningSessions(): Promise<void> {
  active.clear();
  writeQueue = writeQueue
    .then(async () => {
      try {
        await learningStorage().removeItemAsync(KEY);
      } catch {
        /* Optional reporting data. */
      }
    })
    .catch(() => undefined);
  await writeQueue;
}

let appStateSubscription: { remove(): void } | null = null;
function watchAppState(next: AppStateStatus) {
  const now = Date.now();
  for (const token of active.keys()) {
    if (next === 'active') resumeLearningSession(token, now);
    else pauseLearningSession(token, now);
  }
}
appStateSubscription ??= AppState.addEventListener('change', watchAppState);
