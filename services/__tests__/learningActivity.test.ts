import {
  getLearningActivity,
  recordBreakdown,
  recordFeatureOpen,
  recordLessonChange,
  recordScreenOpen,
} from '../learningActivity';

let mockRaw: string | null;
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemAsync: async () => mockRaw,
    setItemAsync: async (_key: string, value: string) => {
      mockRaw = value;
    },
  },
}));

const now = new Date(2026, 2, 15, 12);
beforeEach(() => {
  mockRaw = null;
  jest.useFakeTimers().setSystemTime(now);
});
afterEach(() => {
  jest.useRealTimers();
});

it('counts feature visits, actual lesson changes and matched words without saving routes or text', async () => {
  recordScreenOpen('/lessons/mistakes');
  recordScreenOpen('/songs/private-song');
  recordFeatureOpen('sentenceChanges');
  recordLessonChange(10, 11);
  recordLessonChange(11, 11);
  recordLessonChange(11, 12);
  recordBreakdown(6, 4);
  recordBreakdown(2, 2);
  const report = await getLearningActivity(now);
  expect(report.days).toEqual([
    {
      day: '2026-03-15',
      opens: { notebook: 1, sentenceChanges: 1 },
      words: 8,
      known: 6,
      breakdowns: 2,
      lessons: [10, 11, 12],
    },
  ]);
  expect(report.vocabularyCoverage).toEqual({ words: 8, known: 6, rate: 0.75 });
  expect(mockRaw).not.toContain('private-song');
});

it('limits export to 14 local dates and rejects private fields injected into local records', async () => {
  mockRaw = JSON.stringify([
    { day: '2026-03-01', words: 8 },
    { day: '2026-03-16', words: 20 },
    {
      day: '2026-03-02',
      opens: { words: 2, private: 3, today: 'secret' },
      lessons: [1, 'secret', 80],
      lyrics: 'secret',
    },
  ]);
  const report = await getLearningActivity(now);
  expect(report.days).toEqual([
    { day: '2026-03-02', opens: { words: 2 }, words: 0, known: 0, breakdowns: 0, lessons: [1] },
  ]);
  expect(report.vocabularyCoverage.rate).toBeNull();
  expect(JSON.stringify(report)).not.toContain('secret');
});

it('recovers from invalid storage and drops expired records on the next visit', async () => {
  mockRaw = 'broken';
  recordScreenOpen('/words');
  await getLearningActivity(now);
  const later = new Date(2026, 2, 29, 12);
  jest.setSystemTime(later);
  recordScreenOpen('/lessons');
  const report = await getLearningActivity(later);
  expect(report.featureOpens.words).toBe(0);
  expect(report.featureOpens.lessons).toBe(1);
  expect(mockRaw).not.toContain('2026-03-15');
});
