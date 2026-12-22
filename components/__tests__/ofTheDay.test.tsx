import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { OfTheDay } from '@/components/today/OfTheDay';
import type { DailyLyric, DailySentence } from '@/utils/dailyLines';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
// Speech and the broken-down sentence have their own tests; here they only show what the card hands them.
jest.mock('@/components/AudioButton', () => {
  const { Text } = jest.requireActual('react-native') as typeof import('react-native');
  return { AudioButton: ({ text }: { text: string }) => <Text>{`hear:${text}`}</Text> };
});
jest.mock('@/components/SentencePieces', () => {
  const { Pressable, Text } = jest.requireActual('react-native') as typeof import('react-native');
  return {
    SentencePieces: ({ pieces, highlight, onPressPiece }: { pieces: { text: string }[]; highlight: number[]; onPressPiece: (p: unknown) => void }) => (
      <>
        {pieces.map((p, i) => (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={`piece ${p.text}${highlight.includes(i) ? ' marked' : ''}`} onPress={() => onPressPiece(p)}>
            <Text>{p.text}</Text>
          </Pressable>
        ))}
      </>
    ),
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CLICK = { stopPropagation: () => undefined, nativeEvent: {} };
function texts(node: TestInstance): string[] {
  const out: string[] = [];
  const walk = (n: TestInstance | string) => {
    if (typeof n === 'string') out.push(n);
    else n.children.forEach(walk);
  };
  walk(node);
  return out;
}

const pieces = [
  { kind: 'word', text: '猫', start: 0, match: { word: { id: 5, word: '猫', reading: 'ねこ', meaning: 'cat' }, steps: [] }, furigana: [] },
  { kind: 'grammar', text: 'が', start: 1, furigana: [] },
  { kind: 'word', text: '寝る', start: 2, match: { word: { id: 6, word: '寝る', reading: 'ねる', meaning: 'to sleep' }, steps: [] }, furigana: [] },
];
const sentence = {
  wordId: 5,
  word: '猫',
  reading: 'ねこ',
  meaning: 'cat',
  before: '',
  marked: '猫',
  after: 'が寝る',
  english: 'The cat sleeps.',
  pieces,
  sentenceId: 1,
} as unknown as DailySentence;
const lyric: DailyLyric = {
  wordId: 9,
  word: '星',
  reading: 'ほし',
  meaning: 'star',
  before: '',
  marked: '星',
  after: 'が光る',
  translation: 'The stars shine.',
  translationBy: 'LyricsTranslate',
  songId: 3,
  songTitle: 'Invented Song',
  artist: 'Nobody',
  startMs: 61_500,
  link: '/reels?songId=3&at=61500',
  pieces: [
    { kind: 'word', text: '星', start: 0, match: { word: { id: 9, word: '星', reading: 'ほし', meaning: 'star' }, steps: [] }, furigana: [] },
    { kind: 'grammar', text: 'が', start: 1, furigana: [] },
  ] as unknown as DailyLyric['pieces'],
};

async function mount(props: Partial<React.ComponentProps<typeof OfTheDay>>) {
  const root = createRoot();
  const onOpenWord = jest.fn();
  const onOpenLyric = jest.fn();
  await act(async () => {
    root.render(<OfTheDay sentence={null} lyric={null} onOpenWord={onOpenWord} onOpenLyric={onOpenLyric} {...props} />);
  });
  return { root, onOpenWord, onOpenLyric };
}
const all = (root: { container: TestInstance }, pred: (n: TestInstance) => boolean) => root.container.queryAll(pred, { includeSelf: true });

describe('OfTheDay', () => {
  it('shows no card when there is neither', async () => {
    const { root } = await mount({});
    expect(texts(root.container)).toEqual([]);
    await act(async () => root.unmount());
  });

  it('shows the sentence with its word marked, its English and a Hear button', async () => {
    const { root, onOpenWord } = await mount({ sentence });
    const shown = texts(root.container).join('|');
    expect(shown).toContain('The cat sleeps.');
    expect(shown).toContain('hear:猫が寝る');
    expect(all(root, (n) => n.props.accessibilityLabel === 'piece 猫 marked')).not.toHaveLength(0);
    expect(all(root, (n) => n.props.accessibilityLabel === 'piece 寝る marked')).toHaveLength(0);
    // a tapped word shows its meaning, and the meaning opens the word page
    await act(async () => all(root, (n) => n.props.accessibilityLabel === 'piece 寝る')[0].props.onClick(CLICK));
    expect(texts(root.container).join('')).toContain('to sleep');
    const open = all(root, (n) => n.props.accessibilityHint === 'Opens the word page')[0];
    await act(async () => open.props.onClick(CLICK));
    expect(onOpenWord).toHaveBeenCalledWith(6);
    await act(async () => root.unmount());
  });

  it('shows the lyric with its song, word, human translation and credit, and opens Reels at the line', async () => {
    const { root, onOpenLyric } = await mount({ lyric });
    const shown = texts(root.container).join('|');
    expect(shown).toContain('Invented Song');
    expect(all(root, (n) => n.props.accessibilityLabel === 'piece 星 marked')).not.toHaveLength(0);
    expect(texts(root.container).join('')).toContain('星 ほし · star');
    expect(shown).toContain('The stars shine.');
    expect(shown).toContain('LyricsTranslate');
    const row = all(root, (n) => n.props.accessibilityHint === 'Opens the song in Reels at this line')[0];
    await act(async () => row.props.onClick(CLICK));
    expect(onOpenLyric).toHaveBeenCalledWith('/reels?songId=3&at=61500');
    await act(async () => root.unmount());
  });

  it('leaves out a lyric translation that does not exist', async () => {
    const { root } = await mount({ lyric: { ...lyric, translation: null, translationBy: null } });
    expect(texts(root.container).join('|')).not.toContain('LyricsTranslate');
    await act(async () => root.unmount());
  });
});
