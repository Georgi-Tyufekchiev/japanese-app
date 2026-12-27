import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import LessonsHomeScreen from '@/app/(tabs)/lessons';
import MistakesScreen from '@/app/(tabs)/lessons/mistakes';
import { getGrammarSettings, getLessonPage, updateGrammarSettings } from '@/services/db';
import { useLessonPreview } from '@/store/lessonPreview';
import { lessonPatterns } from '@/utils/grammarPatterns';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    Stack: { Screen: () => null },
    useRouter: () => ({ push: mockPush, setParams: jest.fn() }),
    useSegments: () => ['(tabs)', 'lessons'],
    useLocalSearchParams: () => ({}),
    useFocusEffect: (callback: () => void | (() => void)) => useEffect(callback, [callback]),
  };
});
jest.mock('@/services/db', () => ({
  getGrammarSettings: jest.fn(),
  getGrammarRetention: jest.fn(),
  updateGrammarSettings: jest.fn(async (change: { lesson: number }) => ({ lesson: change.lesson })),
  getLessonPage: jest.fn(),
  getLessonLines: jest.fn(async () => []),
}));
jest.mock('@/services/db/songPatternLines', () => ({ getSongPatternLines: jest.fn(async () => []) }));
jest.mock('@/services/db/grammarDrill', () => ({ getGrammarDrillReady: jest.fn(async () => false) }));
jest.mock('@/services/nativeInput', () => ({ hasNativeInput: false }));
jest.mock('@/components/GrammarSheet', () => ({ GrammarSheet: () => null }));
jest.mock('@/components/WordListRow', () => ({ WordListRow: () => null }));
jest.mock('@/components/ExampleBlock', () => ({ ExampleBlock: () => null }));
jest.mock('@/components/WordSwiper', () => ({ encodeSiblings: () => '' }));
jest.mock('@/components/lesson/LessonMotif', () => ({ LessonMotif: () => null, hasLessonMotif: () => false }));
jest.mock('@/components/BottomSheet', () => {
  const { View } = jest.requireActual('react-native') as typeof import('react-native');
  return { BottomSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? <View>{children}</View> : null) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const page = (lesson: number) => ({
  lesson,
  patterns: lessonPatterns(lesson),
  words: [],
  kanji: [],
  missing: [],
  list: null,
  linkedListName: null,
  counts: { wordsTotal: 0, wordsKnown: 0, kanjiTotal: 0, kanjiStarted: 0, patterns: 0 },
});

const settings = getGrammarSettings as jest.Mock;
const load = getLessonPage as jest.Mock;

function texts(n: TestInstance): string[] {
  return n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));
}

async function open(lesson: number | null) {
  settings.mockResolvedValue({ lesson });
  load.mockImplementation(async (n: number) => page(n));
  const root = createRoot();
  await act(async () => root.render(<LessonsHomeScreen />));
  const shown = () => texts(root.container).join(' ');
  const find = (label: string) =>
    root.container.queryAll(
      (n) => n.props.accessibilityRole === 'button' && (n.props.accessibilityLabel === label || texts(n).join('') === label),
    )[0];
  const press = async (label: string) => {
    const button = find(label);
    if (!button) throw new Error(`No button ${label} in ${shown()}`);
    await act(async () => button.props.onClick({ stopPropagation: () => {}, nativeEvent: {} }));
  };
  return { root, shown, find, press };
}

beforeEach(async () => {
  jest.clearAllMocks();
  await act(async () => useLessonPreview.getState().setPreview(null));
});

it('previews lesson 1 with no lesson chosen, and writes it only when asked', async () => {
  const { shown, find, press } = await open(null);
  expect(shown()).toContain('Introductions');
  expect(updateGrammarSettings).not.toHaveBeenCalled();
  await press('Set lesson 1 as my lesson');
  expect(updateGrammarSettings).toHaveBeenCalledTimes(1);
  expect(updateGrammarSettings).toHaveBeenCalledWith({ lesson: 1 });
  expect(find('Set lesson 1 as my lesson')).toBeUndefined();
});

it('opens on the learner’s lesson, browses to 12 and back without writing', async () => {
  const { root, shown, find, press } = await open(11);
  expect(shown()).toContain('Counting & time');
  expect(find('Set lesson 11 as my lesson')).toBeUndefined();

  await press('Lesson 11, choose a lesson');
  await press('Next lesson');
  expect(shown()).toContain('Comparisons');
  expect(find('Set lesson 12 as my lesson')).toBeDefined();
  await press('Previous lesson');
  expect(find('Set lesson 11 as my lesson')).toBeUndefined();
  expect(updateGrammarSettings).not.toHaveBeenCalled();
  await act(async () => root.unmount());
});

it('keeps a preview over a tab switch, and Today’s link brings the learner’s own lesson back', async () => {
  const { shown, find, press } = await open(11);
  await press('Lesson 11, choose a lesson');
  await press('Next lesson');
  expect(shown()).toContain('Comparisons');
  // Another tab and back: the screen stays mounted, or a second copy opens over it. Both show the preview.
  const again = await open(11);
  expect(again.shown()).toContain('Comparisons');
  // What Today's "Your lesson" does before it opens the tab.
  await act(async () => useLessonPreview.getState().setPreview(null));
  expect(shown()).toContain('Counting & time');
  expect(find('Set lesson 11 as my lesson')).toBeUndefined();
  expect(again.shown()).toContain('Counting & time');
  expect(updateGrammarSettings).not.toHaveBeenCalled();
});

it('starts the lesson’s practice at once, with the choices beside it', async () => {
  const { press } = await open(11);
  await press('Practise grammar');
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/grammar-drill', params: { lesson: '11', mode: 'start' } });
  await press('Practice options');
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/grammar-drill', params: { lesson: '11' } });
});

it('opens the notebook from Grammar without changing the learner’s lesson', async () => {
  const { root, press } = await open(11);
  await press('Mistake notebook');
  expect(mockPush).toHaveBeenCalledWith('/lessons/mistakes');
  expect(updateGrammarSettings).not.toHaveBeenCalled();
  await act(async () => root.unmount());
});

async function openNotebook() {
  settings.mockResolvedValue({ lesson: 11 });
  const root = createRoot();
  await act(async () => root.render(<MistakesScreen />));
  const shown = () => texts(root.container).join(' ');
  const press = async (label: string) => {
    const button = root.container.queryAll((n) => n.props.accessibilityRole === 'button'
      && (String(n.props.accessibilityLabel).startsWith(label) || texts(n).join('') === label))[0];
    if (!button) throw new Error(`Missing ${label} in ${shown()}`);
    await act(async () => button.props.onClick({ stopPropagation: () => {}, nativeEvent: {} }));
  };
  return { root, shown, press };
}

it('puts repeated misses first, explains the pattern and starts a focused round', async () => {
  const miss: Pick<import('@/services/db').GrammarRetention, 'lastMissDay' | 'misses' | 'lastCorrect' | 'days'> = { lastMissDay: '2026-03-04', misses: 1, lastCorrect: false, days: 0 };
  jest.requireMock('@/services/db').getGrammarRetention.mockResolvedValueOnce(new Map([
    ['tai', miss],
    ['dake', { ...miss, misses: 3 }],
    ['no-possessive', { ...miss, lastCorrect: true, days: 1 }],
    ['wa-topic', { ...miss, lastCorrect: true, days: 2 }],
    ['ka-question', { ...miss, lastMissDay: null, misses: 0 }],
    ['removed', { ...miss, misses: 7 }],
  ]));
  const { root, shown, press } = await openNotebook();
  expect(shown()).toMatch(/Try again.*3 misses.*1 miss.*Corrected.*Recalled on multiple days/);
  // The date as other screens write it, never ISO; no intro above the groups.
  expect(shown()).toContain(`Last missed ${new Date(2026, 2, 4).toLocaleDateString()}`);
  expect(shown()).not.toContain('2026-03-04');
  expect(shown()).not.toContain('graded grammar practice');
  expect(shown()).not.toMatch(/7 misses|0 misses/);
  await press('だけ');
  expect(shown()).toContain('I only drank water.');
  await press('Practise this pattern');
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/grammar-drill', params: { lesson: '11', mode: 'pattern', pattern: 'dake' } });
  await press('Open pattern');
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/lessons/grammar/[id]', params: { id: 'dake' } });
  await act(async () => root.unmount());
});

it('retries a notebook read failure and offers practice when there are no misses', async () => {
  jest.requireMock('@/services/db').getGrammarRetention.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(new Map());
  const { root, shown, press } = await openNotebook();
  expect(shown()).toContain('Couldn’t load');
  await press('Retry');
  await press('Practise grammar');
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/grammar-drill', params: { lesson: '11', mode: 'start' } });
  await act(async () => root.unmount());
});

it('links to the explanation without launching an unrelated round for a pattern outside the workbook', async () => {
  jest.requireMock('@/services/db').getGrammarRetention.mockResolvedValueOnce(new Map([
    ['nagara', { lastMissDay: '2026-03-04', misses: 1, lastCorrect: true, days: 2, label: 'Correct on 2 days' }],
  ]));
  const { root, shown, press } = await openNotebook();
  await press('〜ながら');
  expect(shown().replace(/\s+/g, ' ')).toContain('Correct on 2 days since your last miss');
  expect(shown()).not.toContain('Practise this pattern');
  await press('Open pattern');
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/lessons/grammar/[id]', params: { id: 'nagara' } });
  await act(async () => root.unmount());
});
