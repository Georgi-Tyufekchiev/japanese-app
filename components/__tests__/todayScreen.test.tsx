import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import TodayScreen from '@/app/(tabs)/index';
import { useLessonPreview } from '@/store/lessonPreview';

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
    useFocusEffect: (callback: () => void | (() => void)) => useEffect(callback, [callback]),
  };
});
jest.mock('@/hooks/useDashboardStats', () => ({ useDashboardStats: () => ({ stats: { totalKanji: 80, newCount: 80 }, error: null, reload: jest.fn() }) }));
jest.mock('@/components/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('@/services/db/guide', () => ({
  getGuideToday: jest.fn(async () => ({ lesson: 11, day: null, pattern: 'dake', length: 15 })),
  setGuideLength: jest.fn(async () => undefined),
}));
jest.mock('@/hooks/useTheme', () => {
  const { Colors } = jest.requireActual('@/constants/theme') as typeof import('@/constants/theme');
  return { useTheme: () => ({ colors: Colors.dark, isDark: true }) };
});
jest.mock('@/components/today/GreetingRow', () => ({ GreetingRow: ({ subtitle }: { subtitle: string }) => subtitle }));
jest.mock('@/components/today/KanjiOfTheDay', () => ({ KanjiOfTheDay: () => null }));
jest.mock('@/components/today/OfTheDay', () => ({ OfTheDay: () => null }));
jest.mock('@/components/today/PrintBand', () => ({ PrintBand: () => null }));
jest.mock('@/services/dailyLines', () => ({ getSentenceOfTheDay: jest.fn(async () => null), getLyricOfTheDay: jest.fn(async () => null) }));
jest.mock('@/services/db', () => {
  const none = { due: 0, fresh: 0 };
  const plan = {
    writingSource: 'all', writing: none, flashcards: none, myWords: none, waiting: 0, minutes: 0,
    done: { writing: 1, flashcards: 2, practice: 0 }, streak: { days: 0, activeToday: false },
  };
  return {
    countTroubleKanji: jest.fn(async () => 0),
    getCustomLists: jest.fn(async () => []),
    getJourney: jest.fn(async () => ({ plan })),
    getKanjiOfTheDay: jest.fn(async () => null),
    getLastBackupAt: jest.fn(async () => null),
    getLessonSummary: jest.fn(async () => ({ counts: { wordsKnown: 2, wordsTotal: 9 } })),
    getUiSettings: jest.fn(async () => ({ kanjiOfTheDaySource: { kind: 'all' } })),
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const texts = (n: TestInstance): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));

it('the lesson on the card opens the learner’s own lesson, whatever the Lessons tab was previewing', async () => {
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

it('says all done for today only once no guided session is left to do', async () => {
  const { getGuideToday } = jest.requireMock('@/services/db/guide');
  const shown = async () => {
    const root = createRoot();
    await act(async () => root.render(<TodayScreen />));
    const out = texts(root.container).join(' ');
    await act(async () => root.unmount());
    return out;
  };
  // The reviews are done, but Start is still there.
  expect(await shown()).not.toContain('all done for today');
  getGuideToday.mockResolvedValueOnce({ lesson: 11, day: { steps: ['remember', 'practise'], done: ['remember', 'practise'] }, pattern: 'dake', length: 15 });
  expect(await shown()).toContain('all done for today');
  getGuideToday.mockResolvedValueOnce({ lesson: 11, day: { steps: ['remember', 'practise'], done: ['remember'] }, pattern: 'dake', length: 15 });
  expect(await shown()).not.toContain('all done for today');
});
