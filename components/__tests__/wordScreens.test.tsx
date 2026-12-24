import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { SentencePieces } from '@/components/SentencePieces';
import { WordActions } from '@/components/word/WordActions';
import { WordListRow } from '@/components/WordListRow';
import type { Word } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('@/hooks/useTheme', () => {
  const { Colors: all } = jest.requireActual('@/constants/theme') as typeof import('@/constants/theme');
  return { useTheme: () => ({ colors: all.dark, isDark: true }) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const all = (root: { container: TestInstance }, pred: (n: TestInstance) => boolean) => root.container.queryAll(pred, { includeSelf: true });
const texts = (n: TestInstance): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));
const labelled = (root: { container: TestInstance }, label: string) => all(root, (n) => n.props.accessibilityLabel === label);

async function render(element: React.ReactElement) {
  const root = createRoot();
  await act(async () => root.render(element));
  return root;
}

const word: Word = {
  id: 1,
  word: '行って来ます',
  reading: 'いってきます',
  furigana: [{ text: '行', reading: 'い' }, { text: 'って' }, { text: '来', reading: 'き' }, { text: 'ます' }],
  senses: [{ glosses: ["I'm off"], pos: ['exp'], misc: [] }],
  meaning: "I'm off",
  jlpt: null,
  vocabJlpt: 5,
  rank: 1,
  conjugation: null,
  usage: 0,
  pitch: [],
  knowledge: 'known',
};

describe('a word in a list', () => {
  it('shows the whole word with its readings and the meaning, cut off nowhere, and says it is known', async () => {
    const root = await render(<WordListRow word={word} onPress={() => {}} />);
    const shown = texts(root.container).join('');
    expect(shown.replace(/\s/g, '')).toContain('い行ってき来ます');
    expect(shown).toContain("I'm off");
    expect(shown).toContain('Known');
    expect(all(root, (n) => n.props.numberOfLines !== undefined)).toHaveLength(0);
    expect(labelled(root, "行って来ます, いってきます, I'm off, expression, known")).not.toHaveLength(0);
    await act(async () => root.unmount());
  });
});

describe('the actions of a word', () => {
  const actions = (mine: boolean, knowledge: 'new' | 'known') => (
    <WordActions listed={false} mine={mine} knowledge={knowledge} onLists={() => {}} onToggleMine={() => {}} onToggleKnown={() => {}} />
  );

  it('keeps My words and Known apart, and says each state in words', async () => {
    const root = await render(actions(false, 'new'));
    expect(texts(root.container)).toEqual(['Add to list', 'Add to My words', 'I know this']);
    await act(async () => root.render(actions(true, 'known')));
    expect(texts(root.container)).toEqual(['Add to list', 'In My words', 'Known']);
    expect(labelled(root, 'In My words. Remove')).not.toHaveLength(0);
    expect(labelled(root, 'Known. Mark as not known yet')).not.toHaveLength(0);
    await act(async () => root.unmount());
  });
});

describe('a broken-down sentence', () => {
  const mark = (text: string, start: number): Piece => ({ kind: 'punctuation', text, start }) as Piece;

  it('wraps punctuation with its word', async () => {
    const piece = (text: string, start: number) => ({ kind: 'grammar', text, start, furigana: [{ text }] }) as unknown as Piece;
    const root = await render(<SentencePieces pieces={[mark('「', 0), piece('は', 1), mark('」', 2), mark('。', 3), piece('も', 4)]} />);
    const [sentence] = root.container.children as TestInstance[];
    expect((sentence.children as TestInstance[]).map((group) => texts(group).join('').replace(/\s/g, ''))).toEqual(['「は」。', 'も']);
    await act(async () => root.unmount());
  });
});
