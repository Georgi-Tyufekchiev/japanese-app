import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import GrammarPatternScreen from '@/app/(tabs)/lessons/grammar/[id]';
import { headSegments } from '@/components/reference/headRuby';
import { ReferencePage } from '@/components/reference/ReferencePage';
import { ReferenceItem } from '@/components/ReferenceItem';
import { CONNECTOR_GROUPS, STARTERS } from '@/utils/connectors';
import { FAVOUR_VERBS, GIVING_VERBS, POLITE_VERBS } from '@/utils/giving';
import { PRONOUNS } from '@/utils/kosoado';
import { NUMBER_USES } from '@/utils/numberUsage';
import { PARTICLE_GROUPS } from '@/utils/particles';
import { QUESTION_WORDS, WAYS_TO_ASK } from '@/utils/questions';
import { ENDING_GROUPS } from '@/utils/sentenceEndings';
import { MODEL_VERBS, verbFormCells } from '@/utils/verbForms';
import { getPattern, patternNeighbours } from '@/utils/grammarPatterns';
import { workbook } from '@/utils/workbook';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock('@/utils/speech', () => ({ speakJapanese: jest.fn(), speakableReading: (text: string) => text }));
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockTitle = jest.fn();
let mockId = 'duration';
jest.mock('expo-router', () => ({
  Stack: { Screen: ({ options }: { options: { title: string } }) => (mockTitle(options.title), null) },
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useLocalSearchParams: () => ({ id: mockId }),
}));
jest.mock('@/hooks/useStackRoutes', () => ({
  useStackRoutes: () => ({ pattern: (id: string) => ({ pattern: id }), breakdown: (text: string) => ({ text }) }),
}));
jest.mock('@/hooks/useMyLesson', () => ({ useMyLesson: () => 11 }));
jest.mock('@/services/db', () => ({
  getPatternExamples: jest.fn(async () => []),
  getPatternInHistory: jest.fn(async () => []),
  getPatternInSavedLines: jest.fn(async () => []),
}));
jest.mock('@/components/ExampleBlock', () => ({ ExampleBlock: () => null }));
jest.mock('@/components/GrammarDiagram', () => ({ GrammarDiagram: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function render(element: React.ReactElement) {
  const root = createRoot({ textComponentTypes: ['Text'] });
  await act(async () => root.render(element));
  return root.container;
}

/** Every head (or verb form) with a reading of its own that a reference page draws. */
const READINGS: [string, string][] = [
  ...[
    ...QUESTION_WORDS,
    ...STARTERS,
    ...PRONOUNS,
  ].map((item) => [item.text, item.reading] as const),
  ...[
    ...WAYS_TO_ASK,
    ...PARTICLE_GROUPS.flatMap((group) => group.particles),
    ...CONNECTOR_GROUPS.flatMap((group) => group.connectors),
    ...ENDING_GROUPS.flatMap((group) => group.endings),
    ...GIVING_VERBS,
    ...POLITE_VERBS,
    ...FAVOUR_VERBS,
    ...NUMBER_USES,
  ].map((item) => [item.head, 'reading' in item ? item.reading : undefined] as const),
  ...MODEL_VERBS.flatMap((verb) => verbFormCells(verb)!.map((form) => [form.written, form.reading] as const)),
].filter((pair): pair is [string, string] => typeof pair[1] === 'string' && pair[1] !== pair[0]);

const labelled = (tree: TestInstance, label: string) => tree.queryAll((n) => n.props.accessibilityLabel === label)[0];
const press = (node: TestInstance) => act(async () => (node.props.onClick as (e: object) => void)({ persist() {}, stopPropagation() {} }));

describe('headSegments', () => {
  it('puts a reading over the kanji only, split at the head’s kana', () => {
    expect(headSegments('前に', 'まえに')).toEqual([{ text: '前', reading: 'まえ' }, { text: 'に' }]);
    expect(headSegments('差し上げる', 'さしあげる')).toEqual([
      { text: '差', reading: 'さ' },
      { text: 'し' },
      { text: '上', reading: 'あ' },
      { text: 'げる' },
    ]);
    // Two に to split at: the reading stays over the whole.
    expect(headSegments('週に2回', 'しゅうに にかい')).toEqual([{ text: '週に2回', reading: 'しゅうに にかい' }]);
    expect(headSegments('〜語で何ですか', 'ごでなんですか').map((s) => s.reading ?? '')).toEqual(['', 'ご', '', 'なん', '']);
  });

  it('reads alternatives one by one, and keeps a split only when it is the only one', () => {
    expect(headSegments('何人・何時', 'なんにん・なんじ')).toEqual([
      { text: '何人', reading: 'なんにん' },
      { text: '・' },
      { text: '何時', reading: 'なんじ' },
    ]);
    expect(headSegments('何の本', 'なんののほん')).toEqual([{ text: '何の本', reading: 'なんののほん' }]);
    expect(headSegments('来ない', 'こない')).toEqual([{ text: '来', reading: 'こ' }, { text: 'ない' }]);
  });

  it('splits every reading the reference pages hold without losing or moving a kana', () => {
    const bare = (text: string) => text.replace(/[〜\s]/g, '');
    expect(READINGS.length).toBeGreaterThan(60);
    for (const [head, reading] of READINGS) {
      const segments = headSegments(head, reading);
      expect([head, bare(segments.map((s) => s.reading ?? s.text).join(''))]).toEqual([head, bare(reading)]);
      expect(segments.map((s) => s.text).join('')).toBe(head);
      for (const segment of segments) expect([head, segment.reading ?? '']).toEqual([head, expect.not.stringMatching(/^[んっー]|・/)]);
    }
  });

  it('keeps a whole-head reading where the two don’t line up, and none where there is none', () => {
    expect(headSegments('は', 'わ')).toEqual([{ text: 'は', reading: 'わ' }]);
    expect(headSegments('そして')).toEqual([{ text: 'そして' }]);
  });
});

describe('ReferencePage', () => {
  const part = (title: string) => ({ title, content: null });

  it('lists its parts to jump to only from three', async () => {
    const two = await render(<ReferencePage parts={[part('One'), part('Two')]} />);
    expect(labelled(two, 'Jump to One')).toBeUndefined();
    const three = await render(<ReferencePage parts={[part('One'), part('Two'), part('Three')]} />);
    expect(labelled(three, 'Jump to Three')).toBeDefined();
  });
});

describe('ReferenceItem', () => {
  it('names the word, its reading, meaning and lesson, and says it is open', async () => {
    const onToggle = jest.fn();
    const tree = await render(
      <ReferenceItem head="前に" reading="まえに" meaning="before" note="A note." open onToggle={onToggle} onSentence={jest.fn()} />,
    );
    const row = labelled(tree, '前に, まえに: before');
    await press(row);
    expect(onToggle).toHaveBeenCalled();
    expect(tree.queryAll((n) => n.children.includes('A note.'))).not.toHaveLength(0);
  });
});

describe('grammar pattern page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockId = 'duration';
  });

  it('is headed by its lesson and starts that pattern’s exercises', async () => {
    const pattern = getPattern('duration')!;
    const tree = await render(<GrammarPatternScreen />);
    expect(mockTitle).toHaveBeenLastCalledWith(`Lesson ${pattern.mnn}`);
    await press(tree.queryAll((n) => n.props.accessibilityRole === 'button' && n.queryAll((c) => c.children.includes('Practise this pattern')).length > 0)[0]);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/grammar-drill', params: { lesson: pattern.mnn, mode: 'pattern', pattern: 'duration' } });
  });

  it('offers no practice without exercises, and steps to its neighbours in place', async () => {
    const without = 'rashii';
    expect(workbook.some((e) => e.patternId === without)).toBe(false);
    mockId = without;
    const tree = await render(<GrammarPatternScreen />);
    expect(tree.queryAll((n) => n.children.includes('Practise this pattern'))).toHaveLength(0);
    const { next } = patternNeighbours(without);
    await press(tree.queryAll((n) => String(n.props.accessibilityLabel).startsWith('Next: '))[0]);
    expect(mockReplace).toHaveBeenCalledWith({ pattern: next!.id });
  });
});

it('practises only human examples and hides the answer again when switching cues or sentences', async () => {
  mockId = 'dake';
  const example = (text: string, english: string, englishAi = false) => ({
    breakdown: { text, pieces: [{ kind: 'unknown', text, start: 0, end: text.length }] }, highlight: [], english, englishAi,
  });
  const db = jest.requireMock('@/services/db');
  db.getPatternExamples.mockResolvedValueOnce([
    example('水だけです。', 'Just water.'),
    example('パンだけです。', 'Just bread.', true),
    example('一つだけです。', 'Just one.'),
  ]);
  const screen = await render(<GrammarPatternScreen />);
  const read = (node: TestInstance): string => node.children.map((c) => typeof c === 'string' ? c : read(c)).join('');
  const tap = async (label: string) => {
    const matches = screen.queryAll((n) => typeof n.props.onClick === 'function' && (read(n) === label || n.props.accessibilityLabel === label));
    await press(matches[matches.length - 1]);
  };
  await tap('Practise examples');
  expect(read(screen)).not.toContain('Just water.');
  await tap('English cue');
  expect(read(screen)).toContain('Just water.');
  expect(labelled(screen, '水だけです。')).toBeUndefined();
  await tap('Reveal answer');
  expect(labelled(screen, '水だけです。')).toBeDefined();
  await tap('Next example');
  expect(read(screen)).toContain('Just one.');
  expect(read(screen)).not.toContain('One possible answer');
  await tap('Reveal answer');
  await tap('Close practice');
  await tap('Practise examples');
  expect(read(screen)).not.toContain('One possible answer');
});

it('keeps example practice and sentence changes separate on an older grammar link', async () => {
  mockId = 'doko-ka'; // merged into qword-ka
  const text = 'どこかへ行きますか。';
  jest.requireMock('@/services/db').getPatternExamples.mockResolvedValueOnce([{
    breakdown: { text, pieces: [{ kind: 'unknown', text, start: 0, end: text.length }] },
    highlight: [], english: 'Are you going somewhere?', englishAi: false,
  }]);
  const screen = await render(<GrammarPatternScreen />);
  const read = (node: TestInstance): string => node.children.map((c) => typeof c === 'string' ? c : read(c)).join('');
  const tap = async (label: string) => {
    const matches = screen.queryAll((n) => typeof n.props.onClick === 'function' && (read(n) === label || n.props.accessibilityLabel === label));
    await press(matches[matches.length - 1]);
  };
  expect(read(screen)).toContain('Real sentences');
  await tap('Change the sentence');
  expect(read(screen)).not.toContain('Real sentences');
  expect(read(screen)).not.toContain('Practise examples');
  await tap('Close changes');
  await tap('Practise examples');
  expect(read(screen)).not.toContain('Change the sentence');
  expect(read(screen)).toContain('Close practice');
});
