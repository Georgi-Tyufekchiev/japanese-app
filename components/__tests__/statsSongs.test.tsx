/** Stats' "In your songs" section and the Most met page behind it. Invented figures. */
import { act } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createRoot, type TestInstance } from 'test-renderer';

import MostMetScreen from '@/app/most-met';
import { SongsSection } from '@/components/stats/SongsSection';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    useRouter: () => ({ push: mockPush }),
    useSegments: () => ['(tabs)', 'stats'],
    useLocalSearchParams: () => ({ kind: 'kanji' }),
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
  };
});
jest.mock('@/services/db/songCounts', () => ({
  hasSongs: jest.fn(async () => true),
  loadSongCounts: jest.fn(),
  describeMet: jest.fn(async (kind: string, keys: string[]) =>
    new Map(
      keys.map((key) => [
        key,
        kind === 'words'
          ? { kind, key, word: '海', furigana: [{ text: '海', reading: 'うみ' }], meaning: 'sea' }
          : { kind, key, literal: key, meaning: `meaning of ${key}` },
      ]),
    ),
  ),
}));

const db = jest.requireMock('@/services/db/songCounts') as Record<'hasSongs' | 'loadSongCounts', jest.Mock>;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DATA = {
  kanji: [
    { key: '空', lines: 30, songs: 3, state: 'known' },
    { key: '海', lines: 10, songs: 2, state: 'learning' },
  ],
  words: [{ key: '7', lines: 4, songs: 1, state: 'new' }],
  grammar: [],
};
const CLICK = { stopPropagation: () => undefined, nativeEvent: {} };

function texts(n: TestInstance | string, out: string[] = []): string[] {
  if (typeof n === 'string') out.push(n);
  else n.children.forEach((c) => texts(c, out));
  return out;
}
type Root = { container: TestInstance };
const press = (root: Root, label: string) =>
  act(async () =>
    root.container
      .queryAll((n) => (n.props.accessibilityLabel === label || (!n.props.accessibilityLabel && texts(n).includes(label))) && !!n.props.onClick, {
        includeSelf: true,
      })[0]
      .props.onClick(CLICK),
  );

const roots: { unmount: () => void }[] = [];
async function mount(element: React.ReactElement) {
  const root = createRoot();
  roots.push(root);
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  await act(async () => root.render(<SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>));
  for (let i = 0; i < 3; i++) await act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  return root;
}
beforeEach(() => {
  db.hasSongs.mockResolvedValue(true);
  db.loadSongCounts.mockResolvedValue(DATA);
});
afterEach(async () => {
  await act(async () => roots.splice(0).forEach((r) => r.unmount()));
  mockPush.mockClear();
});

describe('In your songs', () => {
  it('shows each kind’s share and what is met most, and opens See all', async () => {
    const root = await mount(<SongsSection revision={0} />);
    expect(texts(root.container)).toEqual(expect.arrayContaining(['In your songs', '75%', 'of the kanji in your songs known', 'meaning of 海 · learning', '10 lines']));
    expect(texts(root.container)).not.toContain('meaning of 空');
    await press(root, '海, meaning of 海, learning, 10 lines');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/over/kanji/[literal]', params: { literal: '海' } });
    await press(root, 'See all');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/most-met', params: { kind: 'kanji' } });
    await press(root, 'Words');
    expect(texts(root.container)).toEqual(expect.arrayContaining(['0%', 'of the words in your songs known', '4 lines']));
    await press(root, 'Grammar');
    expect(texts(root.container)).toContain('None in your songs');
  });

  it('is not there without songs, nor after a failure', async () => {
    db.hasSongs.mockResolvedValue(false);
    expect(texts((await mount(<SongsSection revision={0} />)).container)).toEqual([]);
    db.hasSongs.mockRejectedValue(new Error('no'));
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(texts((await mount(<SongsSection revision={0} />)).container)).toEqual([]);
  });
});

describe('Most met', () => {
  it('ranks everything, hides the known on the switch, and opens a row', async () => {
    const root = await mount(<MostMetScreen />);
    expect(texts(root.container)).toEqual(expect.arrayContaining(['meaning of 空 · 3 songs', 'meaning of 海 · learning · 2 songs']));
    const toggle = root.container.queryAll((n) => n.props.accessibilityLabel === 'Hide known')[0];
    await act(async () => (toggle.props.onChange as (e: unknown) => void)({ nativeEvent: { value: true }, persist: () => undefined }));
    expect(texts(root.container)).not.toContain('meaning of 空 · 3 songs');
    await press(root, '1, 海, meaning of 海, learning, 2 songs, 10 lines');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/over/kanji/[literal]', params: { literal: '海' } });
  });
});
