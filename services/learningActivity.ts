import { learningStorage } from './learningStorage';
import { addLocalDays, localDateString } from '@/services/srs/dates';

// Keep only counters, never a route, word id, filename, sentence or per-visit time.
const screens: ReadonlyMap<string, string> = new Map([
  ['/', 'today'],
  ['/lessons', 'lessons'],
  ['/lessons/[n]', 'lessons'],
  ['/lessons/mistakes', 'notebook'],
  ['/over/mistakes', 'notebook'],
  ['/lessons/grammar/[id]', 'grammarPage'],
  ['/over/grammar/[id]', 'grammarPage'],
  ['/review', 'review'],
  ['/kanji', 'kanji'],
  ['/words', 'words'],
  ['/songs', 'songs'],
  ['/reels', 'reels'],
  ['/gaps', 'gaps'],
  ['/grammar-drill', 'grammarDrill'],
  ['/flashcards', 'flashcards'],
  ['/session', 'writing'],
  ['/practice-session', 'practice'],
] as const);
const features = [...new Set([...screens.values(), 'examples', 'sentenceChanges'] as const)];
type Feature = (typeof features)[number];
type Daily = {
  day: string;
  opens: Partial<Record<Feature, number>>;
  breakdowns: number;
  words: number;
  known: number;
  lessons: number[];
};
const KEY = 'learning.activity.v1';
export const validLesson = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 50;
const count = (n: unknown) => (typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : 0);

function read(raw: string | null, now: Date): Daily[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const first = addLocalDays(now, -13);
  const last = localDateString(now);
  return parsed.slice(-14).flatMap((record): Daily[] => {
    if (
      !record ||
      typeof record.day !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(record.day) ||
      record.day < first ||
      record.day > last
    )
      return [];
    const opens: Daily['opens'] = {};
    for (const key of features) {
      const n = count(record.opens?.[key]);
      if (n) opens[key] = n;
    }
    const words = count(record.words);
    return [
      {
        day: record.day,
        opens,
        words,
        known: Math.min(words, count(record.known)),
        breakdowns: count(record.breakdowns),
        lessons: Array.isArray(record.lessons) ? record.lessons.filter(validLesson).slice(-50) : [],
      },
    ];
  });
}

// Serialise overlapping screen loads. Study never waits for a measurement.
let pending = Promise.resolve();
function update(change: (day: Daily) => void, now = new Date()) {
  pending = pending
    .then(async () => {
      const storage = learningStorage();
      const days = read(await storage.getItemAsync(KEY), now);
      const day = localDateString(now);
      const row: Daily = days.find((d) => d.day === day) ?? {
        day,
        opens: {},
        words: 0,
        known: 0,
        breakdowns: 0,
        lessons: [],
      };
      change(row);
      await storage.setItemAsync(KEY, JSON.stringify([...days.filter((d) => d.day !== day), row]));
    })
    .catch(() => undefined);
}

export function recordScreenOpen(route: string) {
  const name = screens.get(route);
  if (name) recordFeatureOpen(name);
}
export function recordFeatureOpen(name: Feature) {
  update((d) => {
    d.opens[name] = (d.opens[name] ?? 0) + 1;
  });
}
export function recordLessonChange(from: number | null, to: number | null) {
  if (!validLesson(to) || from === to) return;
  update((d) => {
    if (validLesson(from) && d.lessons.at(-1) !== from) d.lessons.push(from);
    d.lessons.push(to);
    d.lessons = d.lessons.slice(-50);
  });
}
export function recordBreakdown(words: number, known: number) {
  update((d) => {
    d.breakdowns++;
    d.words += words;
    d.known += known;
  });
}

export async function getLearningActivity(now: Date) {
  await pending;
  const storage = learningStorage();
  const days = read(await storage.getItemAsync(KEY), now).sort((a, b) => a.day.localeCompare(b.day));
  const words = days.reduce((n, d) => n + d.words, 0);
  const known = days.reduce((n, d) => n + d.known, 0);
  return {
    days,
    featureOpens: Object.fromEntries(features.map((key) => [key, days.reduce((n, d) => n + (d.opens[key] ?? 0), 0)])),
    vocabularyCoverage: { known, words, rate: words ? known / words : null },
    definitions: {
      opens:
        'Selected screen visits and exercise opens on this device since tracking began. An open does not imply completion.',
      lessons: 'Local lesson changes in order, including the previous lesson when available. Previews excluded.',
      vocabularyCoverage:
        'Known dictionary word occurrences divided by all matched word occurrences on initial sentence breakdown. Repeats count. This estimates vocabulary coverage, not comprehension.',
    },
  };
}
