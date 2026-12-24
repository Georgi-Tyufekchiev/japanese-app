import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { wordDefinition } from '@/components/kanji/groups';
import { KanjiGridCard } from '@/components/KanjiGridCard';
import { NoteCard } from '@/components/NoteCard';
import { WordRelations } from '@/components/WordRelations';
import { saveKanjiNote } from '@/services/db';
import type { KanjiSummary, RelatedWord } from '@/types/kanji';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/services/db', () => ({ saveKanjiNote: jest.fn(async () => undefined), saveWordNote: jest.fn() }));
jest.mock('@/hooks/useTheme', () => {
  const { Colors: all } = jest.requireActual('@/constants/theme') as typeof import('@/constants/theme');
  return { useTheme: () => ({ colors: all.dark, isDark: true }) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const all = (root: { container: TestInstance }, pred: (n: TestInstance) => boolean) => root.container.queryAll(pred, { includeSelf: true });
const texts = (n: TestInstance): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));
const byLabel = (root: { container: TestInstance }, label: string) => all(root, (n) => n.props.accessibilityLabel === label)[0];
const press = (node: TestInstance) => act(async () => (node.props.onClick as (e: unknown) => void)({ nativeEvent: {} }));

async function render(element: React.ReactElement) {
  const root = createRoot();
  await act(async () => root.render(element));
  return root;
}

const sense = (...glosses: string[]) => ({ senses: [{ glosses, pos: [], misc: [] }], meaning: glosses.join('; ') });

describe('the one definition under a word', () => {
  it('is the first two glosses while they are short, else the first, whole', () => {
    expect(wordDefinition(sense('foreign country', 'abroad', 'overseas'))).toBe('foreign country; abroad');
    const long = 'a very long first meaning that nobody would want cut';
    expect(wordDefinition(sense(long, 'second'))).toBe(long);
    expect(wordDefinition({ senses: [], meaning: 'person' })).toBe('person');
  });
});

describe('a kanji tile', () => {
  const kanji: KanjiSummary = {
    id: 22269,
    literal: '国',
    strokeCount: 8,
    jlpt: 5,
    onyomi: ['コク'],
    kunyomi: ['くに'],
    meanings: ['country'],
    leitnerBox: 1,
  };

  it('shows one reading and no frame, and names both readings and the status aloud', async () => {
    const root = await render(<KanjiGridCard kanji={kanji} onPress={() => {}} />);
    expect(texts(root.container)).toEqual(['国', 'country', 'コク']);
    expect(byLabel(root, '国, country, コク · くに, Starting, likely remembered for under 2 days')).toBeDefined();
    const framed = all(root, (n) => JSON.stringify(n.props.style ?? '').includes('"borderWidth"'));
    expect(framed).toHaveLength(0);
    await act(async () => root.unmount());
  });
});

describe('My note', () => {
  it('opens the field from the text action and saves what was typed', async () => {
    const onSaved = jest.fn();
    const root = await render(<NoteCard subject={{ kind: 'kanji', id: 22269, literal: '国' }} note={null} onSaved={onSaved} />);
    await press(byLabel(root, 'Add a mnemonic'));
    const [input] = all(root, (n) => n.props.accessibilityLabel === 'Note for 国' && typeof n.props.onChangeText === 'function');
    await act(async () => (input.props.onChangeText as (t: string) => void)('A jewel in walls'));
    const [save] = all(root, (n) => n.props.accessibilityRole === 'button' && texts(n).join('') === 'Save');
    await press(save);
    expect(saveKanjiNote).toHaveBeenCalledWith(22269, 'A jewel in walls');
    expect(onSaved).toHaveBeenCalledWith('A jewel in walls');
    await act(async () => root.unmount());
  });

  it('shows a written note with Edit', async () => {
    const root = await render(<NoteCard subject={{ kind: 'kanji', id: 1, literal: '国' }} note="Walls" onSaved={() => {}} />);
    expect(texts(root.container)).toEqual(expect.arrayContaining(['My note', 'Walls', 'Edit']));
    await act(async () => root.unmount());
  });
});

describe('related words', () => {
  const word = (id: number, text: string, reading: string): RelatedWord => ({ id, word: text, reading, meaning: 'm', conjugation: null });

  it('puts the reading over a word with kanji, none over a kana word, and opens it', async () => {
    const onOpen = jest.fn();
    const global = word(1, '世界的', 'せかいてき');
    const root = await render(
      <WordRelations meanings={[{ gloss: 'of the world', synonyms: [global, word(2, 'りんご', 'りんご')], antonyms: [] }]} onOpenWord={onOpen} />,
    );
    expect(byLabel(root, '世界的 (せかいてき)')).toBeDefined();
    expect(byLabel(root, 'りんご')).toBeDefined();
    await press(byLabel(root, 'Similar: 世界的, せかいてき, m'));
    expect(onOpen).toHaveBeenCalledWith(global);
    await act(async () => root.unmount());
  });
});
