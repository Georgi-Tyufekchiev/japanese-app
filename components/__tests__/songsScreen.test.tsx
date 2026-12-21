import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import SongsScreen from '@/app/(tabs)/words/songs';
import type { Song } from '@/services/db/songs';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
// The sheet's slide is an Animated timing that ends after the test; the sheet itself is tested with its own users.
jest.mock('@/components/BottomSheet', () => {
  const { Text, View } = jest.requireActual('react-native') as typeof import('react-native');
  return {
    BottomSheet: ({ visible, title, children }: { visible: boolean; title: string; children: React.ReactNode }) =>
      visible ? (
        <View>
          <Text>{title}</Text>
          {children}
        </View>
      ) : null,
  };
});
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));

const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    useRouter: () => ({ push: mockPush, back: jest.fn() }),
    useFocusEffect: (callback: () => void | (() => void)) => {
      useEffect(callback, [callback]);
    },
  };
});

jest.mock('@/services/db/songs', () => ({ listSongs: jest.fn(), deleteSong: jest.fn() }));
jest.mock('@/services/db/songImport', () => ({ loadReelSong: jest.fn() }));
jest.mock('@/services/db/wordStates', () => ({ getWordKnowledge: jest.fn() }));

const songs = jest.requireMock('@/services/db/songs') as { listSongs: jest.Mock; deleteSong: jest.Mock };
const imports = jest.requireMock('@/services/db/songImport') as { loadReelSong: jest.Mock };
const states = jest.requireMock('@/services/db/wordStates') as { getWordKnowledge: jest.Mock };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** What a host View's onClick (the accessibility tap Pressable listens to) is given. */
const CLICK = { stopPropagation: () => undefined, nativeEvent: {} };
type Root = { container: TestInstance };

const all = (root: Root, pred: (n: TestInstance) => boolean) => root.container.queryAll(pred, { includeSelf: true });
function texts(root: Root | TestInstance): string[] {
  const out: string[] = [];
  const walk = (n: TestInstance | string) => {
    if (typeof n === 'string') out.push(n);
    else n.children.forEach(walk);
  };
  walk('container' in root ? root.container : root);
  return out;
}
const button = (root: Root, label: string) => {
  const [found] = all(
    root,
    (n) => n.props.accessibilityRole === 'button' && (n.props.accessibilityLabel === label || texts(n).includes(label)),
  );
  if (!found) throw new Error(`no button ${label}`);
  return found;
};
const press = (root: Root, label: string) => act(() => button(root, label).props.onClick(CLICK));

const song = (over: Partial<Song>): Song => ({
  id: 1,
  lrclibId: 10,
  artist: 'TWICE',
  title: 'Candy Pop',
  durationSec: 200,
  synced: true,
  lrc: null,
  linesJson: null,
  dictVersion: null,
  videoId: 'dQw4w9WgXcQ',
  offsetMs: null,
  listId: null,
  addedAt: '2026-12-21T00:00:00.000Z',
  ...over,
});

const piece = (wordId: number | null) => ({ surface: 'x', reading: null, kind: wordId ? 'word' : 'punct', wordId, gloss: null, furigana: [] });

async function mount() {
  const root = createRoot();
  await act(async () => {
    root.render(<SongsScreen />);
  });
  // The counts arrive after the rows, and the list's own timers settle.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return root;
}

beforeEach(() => {
  mockPush.mockClear();
  songs.listSongs.mockReset();
  songs.deleteSong.mockReset().mockResolvedValue(undefined);
  imports.loadReelSong.mockReset();
  states.getWordKnowledge.mockReset();
});

describe('Songs screen', () => {
  it('empty: one line, Play reels disabled, Add a song opens the search', async () => {
    songs.listSongs.mockResolvedValue([]);
    const root = await mount();
    expect(texts(root)).toContain('No songs yet');
    expect(button(root, 'Play reels').props.accessibilityState).toEqual({ disabled: true });
    expect(button(root, 'Gap game').props.accessibilityState).toEqual({ disabled: true });
    await press(root, 'Add a song');
    expect(mockPush).toHaveBeenCalledWith('/words/songs/add');
  });

  it('filled: thumbnail, title, artist, new words, a note for no video; rows and Play reels open the reels', async () => {
    songs.listSongs.mockResolvedValue([song({}), song({ id: 2, lrclibId: 11, title: 'Tokyo Night', artist: 'Yuki', videoId: null })]);
    imports.loadReelSong.mockImplementation(async (id: number) => ({
      lines: id === 1 ? [{ pieces: [piece(1), piece(2), piece(null)] }, { pieces: [piece(2), piece(3)] }] : [{ pieces: [piece(1)] }],
    }));
    // Words 1 and 3 are new, word 2 is learning (song 1: two new; song 2: one new).
    states.getWordKnowledge.mockImplementation(async (ids: number[]) => new Map(ids.map((id) => [id, id === 2 ? 'learning' : 'new'])));

    const root = await mount();
    expect(texts(root)).toEqual(expect.arrayContaining(['Candy Pop', 'TWICE', '2 new words', 'Tokyo Night', 'Yuki', '1 new word · No video']));
    expect(texts(root)).not.toContain('No songs yet');

    const images = all(root, (n) => n.type === 'Image');
    expect(images).toHaveLength(1);
    expect(images[0].props.source).toEqual({ uri: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg' });
    expect(button(root, 'Play reels').props.accessibilityState).toEqual({ disabled: false });

    await press(root, 'Candy Pop, TWICE, 2 new words');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/reels', params: { songId: '1' } });
    await press(root, 'Play reels');
    expect(mockPush).toHaveBeenLastCalledWith('/reels');
    await press(root, 'Gap game');
    expect(mockPush).toHaveBeenLastCalledWith('/gaps');
  });

  it('the menu offers Video link and Remove song; Remove asks first, then deletes the song', async () => {
    songs.listSongs.mockResolvedValue([song({})]);
    imports.loadReelSong.mockResolvedValue({ lines: [] });
    states.getWordKnowledge.mockResolvedValue(new Map());
    const root = await mount();

    await press(root, 'Candy Pop menu');
    expect(texts(root)).toEqual(expect.arrayContaining(['Gap game', 'Video link', 'Remove song']));
    expect(songs.deleteSong).not.toHaveBeenCalled();

    await press(root, 'Remove song');
    expect(texts(root)).toContain('Its list and saved lines stay.');
    expect(songs.deleteSong).not.toHaveBeenCalled();

    await act(async () => {
      button(root, 'Remove').props.onClick(CLICK);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(songs.deleteSong).toHaveBeenCalledWith(1);
    expect(texts(root)).toContain('No songs yet');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
    });
  });
});
