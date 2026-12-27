import { buildLearningReport } from '../learningReport';
import {
  finishLearningSession,
  pauseLearningSession,
  recordLearningAnswer,
  resumeLearningSession,
  startLearningQuestion,
  startLearningSession,
} from '../learningSessions';

const mockStore = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemAsync: async (key: string) => mockStore.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => mockStore.set(key, value),
  },
}));
jest.mock('react-native', () => ({ AppState: { currentState: 'active', addEventListener: jest.fn() } }));
jest.mock('../db/grammarSettings', () => ({
  getGrammarSettings: async () => ({ lesson: 11, lessonLists: { 11: 'private-title' }, apiKey: 'private-key' }),
}));
jest.mock('../db/connection', () => ({
  getDatabase: () => ({
    getAllAsync: async () => [
      { feature: 'grammar', pattern_id: 'private-pattern', correct: 0, at: '2026-03-15T10:00:00Z' },
      { feature: 'grammar', pattern_id: 'private-pattern', correct: 1, at: '2026-03-15T10:01:00Z' },
    ],
  }),
}));

const now = new Date(2026, 2, 15, 23, 59);
beforeEach(() => {
  mockStore.clear();
  jest.useFakeTimers().setSystemTime(now);
});
afterEach(() => {
  jest.useRealTimers();
});

it('excludes retries from first attempts, pauses the prompt timer and distinguishes early exits', async () => {
  const start = now.getTime() - 15000;
  const token = startLearningSession('grammar', start);
  startLearningQuestion(token, start);
  pauseLearningSession(token, start + 500);
  resumeLearningSession(token, start + 10500);
  recordLearningAnswer(token, 'workbook', false, start + 12000);
  finishLearningSession(token, 'completed', start + 13000);
  finishLearningSession(startLearningSession('practice'), 'abandoned');
  const report = await buildLearningReport(now);
  expect(report.summary).toMatchObject({
    firstAttempt: { correct: 0, count: 1, rate: 0 },
    medianAnswerMs: 2000,
    abandonmentRate: 0.5,
  });
  expect(report.sessions.totals).toMatchObject({ starts: 2, completed: 1, abandoned: 1, elapsedMs: 3000 });
  expect(JSON.stringify(report)).not.toContain(token);
});

it('reconstructs the export from allowed fields even with unexpected private data on disk', async () => {
  const row = {
    token: 'private-token',
    date: '2026-03-15',
    kind: 'grammar',
    outcome: 'unfinished',
    lyrics: 'private-lyrics',
    features: { workbook: 1, 'private-name': 2 },
    elapsedMs: 5,
  };
  mockStore.set('learning-sessions-v1', JSON.stringify({ sessions: [row], timingEvents: [row] }));
  const report = await buildLearningReport(now);
  expect(report.currentLesson).toBe(11);
  expect(report.sessions.totals.unfinished).toBe(1);
  expect(report.summary.abandonmentRate).toBeNull();
  expect(JSON.stringify(report)).not.toContain('private-');
});
