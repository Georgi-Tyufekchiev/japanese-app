import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import LessonsHomeScreen from '@/app/(tabs)/lessons';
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

beforeEach(() => {
  jest.clearAllMocks();
  useLessonPreview.getState().setPreview(null);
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
