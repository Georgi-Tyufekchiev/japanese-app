import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import TodayScreen from '@/app/(tabs)/index';
import { LessonStep } from '@/components/today/LessonStep';
import { localDateString } from '@/services/srs/dates';
import { useLessonPreview } from '@/store/lessonPreview';

let mockFocus = 0;
const mockNavigate = jest.fn();
const mockRouter = { push: jest.fn(), navigate: mockNavigate };
const mockNavigation = { setOptions: jest.fn() };
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    useRouter: () => mockRouter,
    useNavigation: () => mockNavigation,
    useSegments: () => ['(tabs)'],
    useFocusEffect: (callback: () => void | (() => void)) => useEffect(callback, [callback, mockFocus]),
  };
});
jest.mock('@/hooks/useDashboardStats', () => ({ useDashboardStats: () => ({ stats: { totalKanji: 80, newCount: 80 }, error: null, reload: jest.fn() }) }));
jest.mock('@/components/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('@/components/TodayCard', () => ({ TodayCard: () => null }));
jest.mock('@/components/today/GreetingRow', () => ({ GreetingRow: () => null }));
jest.mock('@/components/today/KanjiOfTheDay', () => ({ KanjiOfTheDay: () => null }));
jest.mock('@/components/today/OfTheDay', () => ({ OfTheDay: () => null }));
jest.mock('@/components/today/PrintBand', () => ({ PrintBand: () => null }));
jest.mock('@/services/dailyLines', () => ({ getSentenceOfTheDay: jest.fn(async () => null), getLyricOfTheDay: jest.fn(async () => null) }));
jest.mock('@/services/db', () => {
  const none = { due: 0, fresh: 0 };
  const plan = {
    writingSource: 'all', writing: none, flashcards: none, myWords: none, waiting: 0, minutes: 0,
    done: { writing: 0, flashcards: 0, practice: 0 }, streak: { days: 0, activeToday: false },
  };
  return {
    countTroubleKanji: jest.fn(async () => 0),
    getCustomLists: jest.fn(async () => []),
    getGrammarRetention: jest.fn(async () => new Map([['dake', { lastCorrect: false, lastDay: '2025-01-01', revisitDay: '2025-01-02' }]])),
    getGrammarSettings: jest.fn(async () => ({ lesson: 11 })),
    getJourney: jest.fn(async () => ({ plan })),
    getKanjiOfTheDay: jest.fn(async () => null),
    getLastBackupAt: jest.fn(async () => null),
    getLessonSummary: jest.fn(async () => ({ counts: { wordsKnown: 2, wordsTotal: 9 } })),
    getUiSettings: jest.fn(async () => ({ kanjiOfTheDaySource: { kind: 'all' } })),
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const texts = (n: TestInstance): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));

it('"Your lesson" opens the learner’s own lesson, whatever the Lessons tab was previewing', async () => {
  useLessonPreview.getState().setPreview(4);
  const root = createRoot();
  await act(async () => root.render(<TodayScreen />));
  // Looking at Today is no reason to lose the preview.
  expect(useLessonPreview.getState().preview).toBe(4);
  const row = root.container.queryAll((n) => n.props.accessibilityRole === 'button' && texts(n).join(' ').includes('Lesson 11'))[0];
  await act(async () => row.props.onClick({ stopPropagation: () => {}, nativeEvent: {} }));
  expect(useLessonPreview.getState().preview).toBeNull();
  expect(mockNavigate).toHaveBeenCalledWith('/lessons');
  await act(async () => root.unmount());
});

async function tapSuggestion(screen: TestInstance, label: string) {
  const button = screen.queryAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onClick === 'function'
    && (n.props.accessibilityLabel === label || texts(n).join(' ') === label))[0];
  await act(async () => button.props.onClick({ stopPropagation: () => {}, nativeEvent: {} }));
}

it('starts the current lesson and suggests the recent mistake with a route back to Today', async () => {
  const root = createRoot();
  await act(async () => root.render(<TodayScreen />));
  await tapSuggestion(root.container, 'Practise');
  expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/grammar-drill', params: { lesson: '11', mode: 'start' } });
  expect(texts(root.container)).toContain('Revisit a recent mistake');
  await tapSuggestion(root.container, 'Explore');
  expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/over/grammar/[id]', params: { id: 'dake' } });
  await act(async () => root.unmount());
});

it('offers a previous pattern and the daily song without starting a drill on Next', async () => {
  const db = jest.requireMock('@/services/db');
  db.getGrammarRetention.mockResolvedValueOnce(new Map([
    ['dake', { lastCorrect: true, revisitDay: '2025-01-01' }],
    ['tai', { lastCorrect: false, lastDay: '2025-01-02' }],
  ]));
  jest.requireMock('@/services/dailyLines').getLyricOfTheDay.mockResolvedValueOnce({ songTitle: 'Sky', link: '/reels?songId=3&line=4' });
  mockRouter.push.mockClear();
  const root = createRoot();
  await act(async () => root.render(<TodayScreen />));
  await tapSuggestion(root.container, 'Next suggestion');
  expect(texts(root.container)).toContain('Recall an earlier pattern');
  await tapSuggestion(root.container, 'Next suggestion');
  expect(texts(root.container)).toContain('Sky');
  expect(mockRouter.push).not.toHaveBeenCalled();
  await tapSuggestion(root.container, 'Listen');
  expect(mockRouter.push).toHaveBeenLastCalledWith('/reels?songId=3&line=4');
  await act(async () => root.unmount());
});

it('offers a newly missed pattern on return even if Practise was the only step', async () => {
  const db = jest.requireMock('@/services/db');
  const today = localDateString(new Date());
  const root = createRoot();
  // No suggestions available yet when practice starts.
  let finish!: (history: Map<string, unknown>) => void;
  db.getGrammarRetention
    .mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }))
    .mockResolvedValueOnce(new Map([['dake', { lastCorrect: false, lastDay: today }]]));
  await act(async () => root.render(<LessonStep lesson={11} lyric={null} />));
  await tapSuggestion(root.container, 'Practise');
  mockFocus++;
  await act(async () => root.render(<LessonStep lesson={11} lyric={null} />));
  await act(async () => finish(new Map()));
  expect(texts(root.container)).toContain('Revisit a recent mistake');
  await tapSuggestion(root.container, 'Explore');
  expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/over/grammar/[id]', params: { id: 'dake' } });
  await act(async () => root.unmount());
});
