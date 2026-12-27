import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { WordsPart } from '@/components/lesson/WordsPart';
import type { LessonPage } from '@/services/db';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useSegments: () => ['(tabs)', 'lessons'] }));
let mockNative = true;
jest.mock('@/services/nativeInput', () => ({
  get hasNativeInput() {
    return mockNative;
  },
}));
jest.mock('@/components/ListRow', () => ({ ListRow: 'ListRow' }));
jest.mock('@/components/WordListRow', () => ({ WordListRow: () => null }));
jest.mock('@/components/WordSwiper', () => ({ encodeSiblings: () => '' }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function texts(n: TestInstance): string[] {
  return n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));
}

async function shown(startersOnly: boolean) {
  const word = { id: 1, word: '寝る', reading: 'ねる', meaning: 'to sleep', senses: [{ glosses: ['to sleep'], pos: ['v1'] }] };
  const view = {
    lesson: 4,
    words: [{ word, form: '寝る', knowledge: 'new', source: startersOnly ? 'word' : 'notes', example: null }],
    counts: { wordsKnown: 5, wordsTotal: 26 },
    startersOnly,
    missing: [],
    list: null,
    linkedListName: null,
  } as unknown as LessonPage;
  const root = createRoot();
  await act(async () => root.render(<WordsPart view={view} />));
  const all = texts(root.container).join(' | ');
  await act(async () => root.unmount());
  return all;
}

beforeEach(() => {
  mockNative = true;
});

it('says the words are only starter words, and how to complete them', async () => {
  const all = await shown(true);
  expect(all).toContain('5 of 26 starter words known');
  expect(all).toContain('Not the whole lesson yet. Add its word table to complete it.');
});

it('does not offer the photo where there is none', async () => {
  mockNative = false;
  const all = await shown(true);
  expect(all).toContain('Not the whole lesson yet.');
  expect(all).not.toContain('Add its word table');
});

it('says nothing of the kind when the notes or a list give the words', async () => {
  const all = await shown(false);
  expect(all).toContain('5 of 26 known');
  expect(all).not.toContain('starter');
  expect(all).not.toContain('Not the whole lesson');
});

it('offers "Add to My words", opened at this lesson, while some words are not in My words', async () => {
  const view = { lesson: 4, words: [], counts: { wordsKnown: 0, wordsTotal: 0 }, missing: [], list: null, linkedListName: null };
  const word = { id: 1, word: '寝る', reading: 'ねる', meaning: 'to sleep', senses: [{ glosses: ['to sleep'], pos: ['v1'] }] };
  const page = (wordsToAdd: number) =>
    ({ ...view, words: [{ word, form: '寝る', knowledge: 'new', source: 'word', example: null }], wordsToAdd }) as unknown as LessonPage;
  const root = createRoot();
  await act(async () => root.render(<WordsPart view={page(3)} />));
  const rows = () => root.container.queryAll((n) => n.type === 'ListRow' && n.props.title === 'Add to My words');
  expect(rows()[0].props.detail).toBe('3 words');
  await act(async () => rows()[0].props.onPress());
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/over/lists', params: { addLesson: '4' } });

  await act(async () => root.render(<WordsPart view={page(0)} />));
  expect(rows()).toHaveLength(0);
  await act(async () => root.unmount());
});
