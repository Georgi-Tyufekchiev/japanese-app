/**
 * Saved lines on screen: one row for one lyric saved twice, deleting it, and the way back to Reels. Against the built
 * dict.db; skipped until `npm run db:build`. Invented lines only.
 */
import { act } from 'react';
import { Alert } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import SavedLineScreen from '@/app/(tabs)/words/saved-line/[key]';
import SavedLinesScreen from '@/app/(tabs)/words/saved-lines';
import * as savedLines from '@/services/db/savedLines';
import { getPatternInSavedLines } from '@/services/db/grammar';
import * as songs from '@/services/db/songs';
import { createNodeDatabase, hasDictionary } from '@/services/db/__testSupport__/nodeDatabase';
import { GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';

let mockDb: ReturnType<typeof createNodeDatabase>;
jest.mock('@/services/db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
const mockPush = jest.fn();
let mockKey = '';
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => ({ key: mockKey }),
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/services/db', () => ({
  ...jest.requireActual<object>('@/services/db/savedLines'),
  breakDownTexts: jest.fn(async () => [{ pieces: [] }]),
}));
jest.mock('@/components/AudioButton', () => ({ AudioButton: () => null }));
jest.mock('@/components/GrammarSheet', () => ({ GrammarSheet: () => null }));
jest.mock('@/components/InfoButton', () => ({ InfoButton: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 50))));
async function render(element: React.ReactElement) {
  const root = createRoot({ textComponentTypes: ['Text'] });
  await act(async () => root.render(element));
  await settle();
  return root.container;
}
const textOf = (node: TestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const all = (from: TestInstance, test: (node: TestInstance) => boolean) => from.queryAll(test, { includeSelf: true });
const links = (from: TestInstance) => all(from, (n) => n.props.accessibilityRole === 'link' && typeof n.props.onClick === 'function');
const withText = (nodes: TestInstance[], text: string) => nodes.filter((n) => textOf(n) === text);
const press = async (node: TestInstance, event = 'onClick') => {
  await act(async () => node.props[event]({ nativeEvent: {}, persist: () => undefined }));
  await settle();
};

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('saved lines on screen', () => {
  let words: { id: number; word: string }[];
  const at = (day: number) => new Date(2026, 11, day, 12);
  const LINE = {
    text: '月が出た',
    translation: '',
    translationBy: null,
    card: null,
    sourceKind: 'song' as const,
    sourceRef: 'lrclib:4242',
    sourceTitle: 'Test Band · Blue Moon Road',
    startMs: 5000,
    endMs: 8000,
  };
  const save = (n: number) => savedLines.saveLine({ ...LINE, wordId: words[n].id }, at(n + 1));

  beforeEach(async () => {
    jest.clearAllMocks();
    mockDb = createNodeDatabase();
    words = await mockDb.getAllAsync("SELECT id, word FROM words WHERE word IN ('月', '出る') GROUP BY word ORDER BY word = '出る'");
  });

  it('shows one row for a lyric saved for two words, both still linked, and counts it once', async () => {
    await save(0);
    await save(1);
    const screen = await render(<SavedLinesScreen />);
    expect(all(screen, (n) => n.type === 'Text' && textOf(n) === LINE.text)).toHaveLength(1);
    expect(textOf(screen)).toContain('1 line,');
    expect(await savedLines.countSavedLines()).toBe(1);
    for (const word of words) {
      const chip = links(screen).filter((n) => n.props.accessibilityLabel === `Open ${word.word}`);
      expect(chip).toHaveLength(1);
      await press(chip[0]);
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/words/[id]', params: { id: String(word.id) } });
    }
  });

  it('deletes every record of the row, each with its tombstone, and names the words first', async () => {
    await save(0);
    await save(1);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const screen = await render(<SavedLinesScreen />);
    const row = all(screen, (n) => n.props.accessibilityHint?.includes('Long-press'))[0];
    // Held down past React Native's long-press delay.
    await act(async () => row.props.onResponderGrant({ nativeEvent: {}, persist: () => undefined }));
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 700))));
    expect(alert).toHaveBeenCalled();
    const [, message, buttons] = alert.mock.calls[0];
    expect(message).toContain(`${words[1].word} and ${words[0].word}`);
    await act(async () => buttons![1].onPress!());
    await settle();
    expect(await savedLines.getSavedLines()).toEqual([]);
    expect(await mockDb.getAllAsync("SELECT key FROM sync_tombstones WHERE entity = 'savedLine'")).toHaveLength(2);
  });

  it('links the line page to every word, and to the line in Reels while the song is there', async () => {
    const songId = await songs.addSong({ lrclibId: 4242, artist: 'Test Band', title: 'Blue Moon Road', durationSec: 200, synced: true, lrc: '[00:01.00]空を見る\n[00:20.00]月が出た' });
    await save(0);
    mockKey = (await save(1)).key;
    const screen = await render(<SavedLineScreen />);
    for (const word of words) expect(withText(links(screen), `Saved for ${word.word}`)).toHaveLength(1);
    const [open] = withText(links(screen), 'Open in Reels');
    await press(open);
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/reels', params: { songId: String(songId), line: '1' } });
  });

  it('drops the Reels link once the song is out of the library', async () => {
    const songId = await songs.addSong({ lrclibId: 4242, artist: 'Test Band', title: 'Blue Moon Road', durationSec: 200, synced: true, lrc: '[00:01.00]月が出た' });
    await songs.addSong({ lrclibId: 77, artist: 'Other', title: 'Song', durationSec: 200, synced: true, lrc: '[00:01.00]月が出た' });
    mockKey = (await save(0)).key;
    expect(withText(links(await render(<SavedLineScreen />)), 'Open in Reels')).toHaveLength(1);
    await songs.deleteSong(songId);
    const screen = await render(<SavedLineScreen />);
    expect(textOf(screen)).toContain(LINE.text);
    expect(withText(links(screen), 'Open in Reels')).toHaveLength(0);
  });

  it('gives a pattern page the lyric once', async () => {
    await savedLines.saveLine({ ...LINE, text: '月を見てください', wordId: words[0].id }, at(1));
    await savedLines.saveLine({ ...LINE, text: '月を見てください', wordId: words[1].id }, at(2));
    const pattern = GRAMMAR_PATTERNS.find((p) => p.search.includes('てください'))!;
    expect(await getPatternInSavedLines(pattern, 5)).toHaveLength(1);
  });
});
