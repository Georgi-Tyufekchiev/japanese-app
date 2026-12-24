import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { LessonBody } from '@/components/lesson/LessonBody';
import { getLessonLines, getLessonPage } from '@/services/db';
import { getLineStamps } from '@/services/db/lineStamps';
import { getSongPatternLines } from '@/services/db/songPatternLines';
import { notifyDataChanged } from '@/store/dataRevision';
import { lessonPatterns } from '@/utils/grammarPatterns';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
const mockFocus = new Set<() => void>();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    useRouter: () => ({ push: jest.fn() }),
    useSegments: () => ['(tabs)', 'lessons'],
    // The callback runs on mount, when it changes, and on each `refocus()`.
    useFocusEffect: (callback: () => void | (() => void)) =>
      useEffect(() => {
        let cleanup = callback();
        const again = () => {
          cleanup?.();
          cleanup = callback();
        };
        mockFocus.add(again);
        return () => {
          mockFocus.delete(again);
          cleanup?.();
        };
      }, [callback]),
  };
});
jest.mock('@/services/db', () => ({ getLessonPage: jest.fn(), getLessonLines: jest.fn() }));
jest.mock('@/services/db/lineStamps', () => ({ getLineStamps: jest.fn() }));
jest.mock('@/services/db/songPatternLines', () => ({ getSongPatternLines: jest.fn() }));
jest.mock('@/services/nativeInput', () => ({ hasNativeInput: false }));
jest.mock('@/components/GrammarSheet', () => ({ GrammarSheet: () => null }));
jest.mock('@/components/lesson/LessonHead', () => ({ LessonHead: () => null }));
jest.mock('@/components/lesson/LessonChooser', () => ({ LessonChooser: () => null }));
jest.mock('@/components/lesson/WordsPart', () => ({ WordsPart: () => null }));
jest.mock('@/components/lesson/KanjiPart', () => ({ KanjiPart: () => null }));
jest.mock('@/components/lesson/GrammarPart', () => ({ GrammarPart: () => null }));
jest.mock('@/components/ExampleBlock', () => {
  const { Text } = jest.requireActual('react-native') as typeof import('react-native');
  return { ExampleBlock: ({ example }: { example: { breakdown: { text: string } } }) => <Text>{example.breakdown.text}</Text> };
});
jest.mock('@/components/lesson/SongLineRow', () => {
  const { Text } = jest.requireActual('react-native') as typeof import('react-native');
  return { SongLineRow: ({ line }: { line: { text: string } }) => <Text>{line.text}</Text> };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** What the database holds: the stamps move with it. */
let saved: string[];
let songs: string[];
let version: { saved: number; songs: number };

const lessonLines = (texts: readonly string[]) =>
  texts.map((text) => ({ patternId: '', source: 'notes' as const, example: { breakdown: { text }, highlight: [], english: null } }));
const songLines = (texts: readonly string[]) => texts.map((text) => ({ key: text, slug: '1', line: 0, text }));

const loadLines = getLessonLines as jest.Mock;
const loadSongs = getSongPatternLines as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockFocus.clear();
  saved = [];
  songs = [];
  version = { saved: 0, songs: 0 };
  (getLessonPage as jest.Mock).mockImplementation(async (lesson: number) => ({ lesson, patterns: lessonPatterns(lesson) }));
  (getLineStamps as jest.Mock).mockImplementation(async () => ({ saved: String(version.saved), songs: String(version.songs) }));
  loadLines.mockImplementation(async () => lessonLines(saved));
  loadSongs.mockImplementation(async () => songLines(songs));
});

function texts(n: TestInstance): string[] {
  return n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));
}

const body = (lesson: number) => (
  <LessonBody lesson={lesson} part="lines" onPart={() => {}} onChoose={() => {}} mine={lesson} onSetLesson={() => {}} />
);

const roots: ReturnType<typeof createRoot>[] = [];
afterEach(async () => {
  await act(async () => roots.splice(0).forEach((root) => root.unmount()));
});

async function open(lesson = 4) {
  const root = createRoot();
  roots.push(root);
  await act(async () => root.render(body(lesson)));
  return {
    shown: () => texts(root.container).join(' | '),
    go: (next: number) => act(async () => root.render(body(next))),
    tryAgain: async () => {
      const button = root.container.queryAll((n) => n.props.accessibilityRole === 'button' && texts(n).join('') === 'Try again')[0];
      await act(async () => button.props.onClick({ stopPropagation: () => {}, nativeEvent: {} }));
    },
  };
}

const refocus = () => act(async () => [...mockFocus].forEach((again) => again()));
const save = (text: string) => {
  saved.push(text);
  version.saved += 1;
};

it('shows a line saved elsewhere on return, drops a deleted one, and reads again only after a change', async () => {
  const { shown } = await open();
  expect(shown()).toContain('No lines for this lesson yet.');
  await refocus();
  expect(loadLines).toHaveBeenCalledTimes(1);
  expect(loadSongs).toHaveBeenCalledTimes(1);

  save('暑いです');
  await refocus();
  expect(shown()).toContain('暑いです');
  expect(loadLines).toHaveBeenCalledTimes(2);
  // The songs did not change, so they are not searched again.
  expect(loadSongs).toHaveBeenCalledTimes(1);

  saved = [];
  version.saved += 1;
  await refocus();
  expect(shown()).not.toContain('暑いです');
  expect(shown()).toContain('No lines for this lesson yet.');
});

it('shows an added song’s line after new data arrives under the open page', async () => {
  const { shown } = await open();
  songs.push('歌の行');
  version.songs += 1;
  await act(async () => notifyDataChanged());
  expect(shown()).toContain('歌の行');
  expect(loadLines).toHaveBeenCalledTimes(1);
});

it('keeps the lines on screen while they are read again', async () => {
  save('前の行');
  const { shown } = await open();
  let finish: (lines: unknown) => void = () => {};
  loadLines.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  version.saved += 1;
  await refocus();
  expect(shown()).toContain('前の行');
  await act(async () => finish(lessonLines(['後の行'])));
  expect(shown()).toContain('後の行');
});

it('says a failed load failed, and reads again on Try again', async () => {
  save('暑いです');
  loadLines.mockRejectedValueOnce(new Error('disk'));
  const { shown, tryAgain } = await open();
  expect(shown()).toContain('Lines outside your songs didn’t load.');
  expect(shown()).not.toContain('No lines for this lesson yet.');
  await tryAgain();
  expect(shown()).toContain('暑いです');
  expect(shown()).not.toContain('didn’t load');
});

it('shows the other lines when only the songs’ fail', async () => {
  save('暑いです');
  songs.push('歌の行');
  loadSongs.mockRejectedValueOnce(new Error('disk'));
  const { shown, tryAgain } = await open();
  expect(shown()).toContain('暑いです');
  expect(shown()).toContain('The lines from your songs didn’t load.');
  await tryAgain();
  expect(shown()).toContain('歌の行');
  expect(shown()).not.toContain('didn’t load');
  expect(loadLines).toHaveBeenCalledTimes(1);
});

it('keeps the old lines when a refresh fails', async () => {
  save('前の行');
  const { shown, tryAgain } = await open();
  loadLines.mockRejectedValueOnce(new Error('disk'));
  version.saved += 1;
  await refocus();
  expect(shown()).toContain('前の行');
  expect(shown()).toContain('Lines outside your songs didn’t load.');
  save('後の行');
  await tryAgain();
  expect(shown()).toContain('後の行');
  expect(shown()).not.toContain('didn’t load');
});

it('drops the answer for a lesson left while it was read', async () => {
  let finish: (lines: unknown) => void = () => {};
  loadLines.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  loadLines.mockImplementationOnce(async () => lessonLines(['五の行']));
  const { shown, go } = await open(4);
  await go(5);
  expect(shown()).toContain('五の行');
  await act(async () => finish(lessonLines(['四の行'])));
  expect(shown()).toContain('五の行');
  expect(shown()).not.toContain('四の行');
});
