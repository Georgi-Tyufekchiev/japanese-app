import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import SongsTab from '@/app/(tabs)/songs';
import { forgetToggledAlbums } from '@/components/songs/SongSections';
import { setSongsPart } from '@/components/songs/songsTabState';
import { NAV_GROUPS } from '@/components/navigation/NavPanel';
import type { Song } from '@/services/db/songs';
import type { StarterList } from '@/utils/songStarter';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));

const mockPush = jest.fn();
const mockFocus = new Set<() => void | (() => void)>();
const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    useRouter: () => ({ push: mockPush, back: jest.fn() }),
    useNavigation: () => mockNavigation,
    useIsFocused: () => true,
    useSegments: () => ['(tabs)', 'songs'],
    useFocusEffect: (callback: () => void | (() => void)) => {
      mockFocus.add(callback);
      useEffect(callback, [callback]);
    },
  };
});

// The Gap game panel has its own tests; here it is a stand-in that shows what the tab hands it.
jest.mock('@/components/songs/gaps/GapGameScreen', () => {
  const { Pressable, Text } = jest.requireActual('react-native') as typeof import('react-native');
  return {
    GapGameScreen: ({ embedded }: { embedded: { onPlay: (pick: { songId: number; level: string }) => void } }) => (
      <Pressable accessibilityRole="button" accessibilityLabel="Play" onPress={() => embedded.onPlay({ songId: 2, level: 'all' })}>
        <Text>Gap start</Text>
      </Pressable>
    ),
  };
});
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
jest.mock('expo-clipboard', () => ({ getStringAsync: jest.fn() }));
jest.mock('@/services/db/songs', () => ({ listSongs: jest.fn(), deleteSong: jest.fn(), setSongVideo: jest.fn() }));
jest.mock('@/services/db/songImport', () => ({ loadReelSong: jest.fn(), importSong: jest.fn() }));
jest.mock('@/services/db/myWords', () => ({ myWordIdsAmong: jest.fn() }));
jest.mock('@/services/db/wordStates', () => ({ getWordKnowledge: jest.fn() }));
jest.mock('@/services/db/deviceState', () => ({ getReelsSongOrder: jest.fn(), setReelsSongOrder: jest.fn() }));
jest.mock('@/services/db/savedLines', () => ({ getSavedLines: jest.fn() }));
jest.mock('@/services/db/likedLines', () => ({ countLikedLines: jest.fn() }));
jest.mock('@/services/db/songTranslations', () => ({ songsWithTranslation: jest.fn(), songsWithMachineTranslation: jest.fn(), songsWithGaps: jest.fn(() => Promise.resolve(new Set())), getSongTranslation: jest.fn() }));
jest.mock('@/services/db/songHints', () => ({ songsWithHints: jest.fn(() => Promise.resolve(new Set())), getSongHints: jest.fn(() => Promise.resolve(null)) }));
jest.mock('../../modules/kanji-translate/src', () => ({ machineTranslationAvailability: jest.fn() }));
jest.mock('@/services/songTranslation', () => ({ fetchTranslationForSong: jest.fn(), listTranslationOptions: jest.fn(), pasteTranslationForSong: jest.fn() }));
jest.mock('@/services/songBatch', () => ({ ...jest.requireActual('@/services/songBatch'), findTranslations: jest.fn(), addSongs: jest.fn() }));
jest.mock('@/services/songStarter', () => ({ loadStarter: jest.fn(), correctStarterNames: jest.fn(() => Promise.resolve()) }));

const songsDb = jest.requireMock('@/services/db/songs') as { listSongs: jest.Mock };
const imports = jest.requireMock('@/services/db/songImport') as { loadReelSong: jest.Mock };
const myWords = jest.requireMock('@/services/db/myWords') as { myWordIdsAmong: jest.Mock };
const states = jest.requireMock('@/services/db/wordStates') as { getWordKnowledge: jest.Mock };
const device = jest.requireMock('@/services/db/deviceState') as Record<'getReelsSongOrder' | 'setReelsSongOrder', jest.Mock>;
const stored = jest.requireMock('@/services/db/songTranslations') as Record<'songsWithTranslation' | 'songsWithMachineTranslation', jest.Mock>;
const savedLines = jest.requireMock('@/services/db/savedLines') as { getSavedLines: jest.Mock };
const likedLines = jest.requireMock('@/services/db/likedLines') as { countLikedLines: jest.Mock };
const batch = jest.requireMock('@/services/songBatch') as { findTranslations: jest.Mock; addSongs: jest.Mock };
const starterModule = jest.requireMock('@/services/songStarter') as { loadStarter: jest.Mock };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
const ROLES = ['button', 'radio'];
const find = (root: Root, label: string) =>
  all(root, (n) => ROLES.includes(n.props.accessibilityRole) && (n.props.accessibilityLabel === label || texts(n).includes(label)));
const button = (root: Root, label: string) => {
  const [found] = find(root, label);
  if (!found) throw new Error(`no button ${label}`);
  return found;
};
const press = (root: Root, label: string) => act(async () => button(root, label).props.onClick(CLICK));
const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));

const song = (over: Partial<Song>): Song => ({
  id: 1,
  lrclibId: 10,
  artist: 'TWICE',
  title: 'TWICE - Candy Pop',
  durationSec: 200,
  synced: true,
  lrc: null,
  linesJson: null,
  dictVersion: null,
  videoId: 'dQw4w9WgXcQ',
  offsetMs: null, offsetMarks: [],
  listId: null,
  addedAt: '2026-12-21T00:00:00.000Z',
  ...over,
});
const piece = (wordId: number) => ({ surface: 'x', reading: null, kind: 'word', wordId, gloss: null, furigana: [] });

const starter: StarterList = {
  version: 1,
  albums: [
    {
      title: 'Invented Album',
      year: 2021,
      tracks: [{ n: 1, artist: 'TWICE', title: 'Alpha', lrclibId: 101, synced: true, durationSec: 200, videoId: null, videoKind: null, videoDurationSec: 0, ltPath: null, ltEnglish: 0, cclPostId: null, alsoOn: [], note: '' }],
    },
  ],
};

const roots: { unmount: () => void }[] = [];
async function mount() {
  const root = createRoot();
  roots.push(root);
  await act(async () => {
    root.render(<SongsTab />);
  });
  await settle();
  await settle();
  return root;
}

afterEach(async () => {
  // the lists' own timers settle before the tree goes
  await act(async () => new Promise<void>((resolve) => setTimeout(resolve, 60)));
  await act(async () => roots.splice(0).forEach((r) => r.unmount()));
});
beforeEach(() => {
  mockPush.mockClear();
  setSongsPart('reels');
  forgetToggledAlbums();
  songsDb.listSongs.mockReset().mockResolvedValue([song({}), song({ id: 2, lrclibId: 11, title: 'Tokyo Night', artist: 'Yuki', videoId: null })]);
  imports.loadReelSong.mockReset().mockResolvedValue({ lines: [{ pieces: [piece(1), piece(2)] }, { pieces: [piece(2), piece(3)] }] });
  myWords.myWordIdsAmong.mockReset().mockResolvedValue(new Set([1, 3]));
  states.getWordKnowledge.mockReset().mockResolvedValue(new Map());
  device.getReelsSongOrder.mockReset().mockResolvedValue('album');
  device.setReelsSongOrder.mockReset().mockResolvedValue(undefined);
  stored.songsWithTranslation.mockReset().mockResolvedValue(new Set());
  stored.songsWithMachineTranslation.mockReset().mockResolvedValue(new Set());
  batch.findTranslations.mockReset();
  batch.addSongs.mockReset();
  savedLines.getSavedLines.mockReset().mockResolvedValue([]);
  likedLines.countLikedLines.mockReset().mockResolvedValue(0);
  starterModule.loadStarter.mockReset().mockReturnValue(starter);
});

describe('Songs tab', () => {
  it('has three top tabs, Reels first, and switching shows each part', async () => {
    const root = await mount();
    for (const label of ['Reels', 'Gap game', 'Library']) expect(find(root, label).length).toBeGreaterThan(0);
    expect(button(root, 'Reels').props.accessibilityState).toEqual({ checked: true });
    expect(texts(root)).toContain('Mix all songs');

    await press(root, 'Gap game');
    expect(button(root, 'Gap game').props.accessibilityState).toEqual({ checked: true });
    expect(texts(root)).toContain('Gap start');
    expect(texts(root)).not.toContain('Mix all songs');

    await press(root, 'Library');
    await settle();
    expect(texts(root)).toContain('Add a song');
  });

  it('Reels: Saved lines shows only once a line is kept, with how many, and is read again on return', async () => {
    const root = await mount();
    expect(texts(root)).not.toContain('Saved lines');
    const line = (key: string, text: string) => ({ key, text, translation: '', translationBy: null, card: null, wordId: null, sourceKind: 'song', sourceRef: '1', sourceTitle: 'Invented', startMs: 0, endMs: 1, createdAt: '2026-12-25T00:00:00.000Z', updatedAt: '2026-12-25T00:00:00.000Z' });
    savedLines.getSavedLines.mockResolvedValue([line('a', '星が鳴る'), line('b', '風が鳴る')]);
    await act(async () => mockFocus.forEach((focus) => void focus()));
    await settle();
    await press(root, 'Saved lines, 2');
    expect(mockPush).toHaveBeenLastCalledWith('/over/saved-lines');
  });

  it('Reels: Liked is a row of its own, shown once a line is liked', async () => {
    likedLines.countLikedLines.mockResolvedValue(3);
    const root = await mount();
    expect(texts(root)).not.toContain('Saved lines');
    await press(root, 'Liked, 3');
    expect(mockPush).toHaveBeenLastCalledWith('/songs/liked');
  });

  it('Reels: Mix all songs with the facts, and each song as a row', async () => {
    const root = await mount();
    expect(texts(root)).toEqual(expect.arrayContaining(['Mix all songs', 'Play this song', '2 songs · 2 saved words', 'Candy Pop', 'Tokyo Night']));
    await press(root, 'Mix all songs, 2 songs, 2 saved words');
    expect(mockPush).toHaveBeenLastCalledWith('/reels');
    await press(root, 'Candy Pop, TWICE');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/reels', params: { songId: '1' } });
    await press(root, 'Tokyo Night, Yuki, No video');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/reels', params: { songId: '2' } });
  });

  it('Reels: the song added last stands up front and plays; Add albums and the header plus are at hand', async () => {
    songsDb.listSongs.mockResolvedValue([song({}), song({ id: 2, lrclibId: 11, title: 'Tokyo Night', artist: 'Yuki', addedAt: '2026-12-22T00:00:00.000Z' })]);
    const root = await mount();
    await press(root, 'Newest: Tokyo Night, Yuki, Play this song');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/reels', params: { songId: '2' } });
    expect(mockNavigation.setOptions).toHaveBeenCalled();
    await press(root, 'Add albums, 1 not added');
    expect(texts(root)).toContain('Add 1 song');
  });

  it('Reels: one song has one action, with nothing to mix', async () => {
    songsDb.listSongs.mockResolvedValue([song({})]);
    const root = await mount();
    expect(texts(root)).not.toContain('Mix all songs');
    expect(all(root, (n) => n.props.accessibilityRole === 'button' && texts(n).includes('Play this song'))).toHaveLength(1);
    await press(root, 'Play this song, 1 song, 2 saved words');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/reels', params: { songId: '1' } });
  });

  it('Reels: with words known, the easiest song stands up front', async () => {
    songsDb.listSongs.mockResolvedValue([song({}), song({ id: 2, lrclibId: 11, title: 'Tokyo Night', artist: 'Yuki' })]);
    imports.loadReelSong.mockImplementation((id: number) =>
      Promise.resolve({ lines: Array.from({ length: 5 }, (_, i) => ({ text: `うた${i}`, jp: true, pieces: [piece(id)] })) }),
    );
    states.getWordKnowledge.mockResolvedValue(new Map([[2, 'known']]));
    const root = await mount();
    expect(find(root, 'Easiest now: Tokyo Night, Yuki, Play this song')).toHaveLength(1);
  });

  it('Reels: Find translations looks for the songs with no English, says how it went and goes away', async () => {
    stored.songsWithTranslation.mockResolvedValueOnce(new Set([1])).mockResolvedValue(new Set([1, 2]));
    batch.findTranslations.mockResolvedValue({ done: 1, found: 1, busy: false, offline: false, machineNotDownloaded: false });
    const root = await mount();
    await press(root, 'Find translations, 1 song');
    await settle();
    expect(batch.findTranslations.mock.calls[0][0]).toEqual([2]);
    expect(texts(root)).not.toContain('Find translations');
  });

  it('Reels: no Find translations when every song has its English', async () => {
    stored.songsWithTranslation.mockResolvedValue(new Set([1, 2]));
    const root = await mount();
    expect(texts(root)).not.toContain('Find translations');
  });

  it('a long list: albums stand closed, one opens and closes, in the Library as well, and a search finds a song', async () => {
    const many = Array.from({ length: 13 }, (_, i) => song({ id: i + 1, lrclibId: 500 + i, title: `Song ${i + 1}`, artist: 'Yuki' }));
    songsDb.listSongs.mockResolvedValue([song({ id: 50, lrclibId: 101, title: 'Alpha' }), ...many]);
    const root = await mount();
    expect(texts(root)).toEqual(expect.arrayContaining(['Invented Album', 'TWICE · 2021 · 1 song', 'Yuki', '13 songs']));
    // the rows under the heading (one song also stands up front, above it)
    const listed = () => texts(root).slice(texts(root).indexOf('Albums') + 1);
    expect(listed()).not.toContain('Alpha');
    await press(root, 'Invented Album, TWICE, 2021, 1 song');
    expect(button(root, 'Invented Album, TWICE, 2021, 1 song').props.accessibilityState).toMatchObject({ expanded: true });
    expect(listed()).toContain('Alpha');
    expect(listed()).not.toContain('Song 7');

    const search = all(root, (n) => n.props.accessibilityLabel === 'Search songs')[0];
    await act(async () => search.props.onChangeText('song 7'));
    expect(listed()).toContain('Song 7');
    expect(listed()).not.toContain('Alpha');
    await act(async () => search.props.onChangeText('zzz'));
    expect(texts(root)).toContain('No songs found');

    await press(root, 'Library');
    await settle();
    expect(texts(root)).toContain('Alpha'); // still open there
    await press(root, 'Invented Album, TWICE, 2021, 1 song');
    expect(texts(root)).not.toContain('Alpha');
  });

  it('Reels with no songs: one line, the albums at hand and a way to one song', async () => {
    songsDb.listSongs.mockResolvedValue([]);
    const root = await mount();
    expect(texts(root)).toContain('No songs yet');
    expect(find(root, 'Mix all songs')).toHaveLength(0);
    await press(root, 'Add a song');
    expect(mockPush).toHaveBeenLastCalledWith('/songs/add');
    await press(root, 'Add albums');
    expect(button(root, 'Reels').props.accessibilityState).toEqual({ checked: true }); // no trip to the Library
    expect(texts(root)).toEqual(expect.arrayContaining(['Invented Album', 'Alpha']));
  });

  it('the first songs arrive while the albums are open: the sheet stays and says how it went, over the songs', async () => {
    songsDb.listSongs.mockResolvedValue([]);
    batch.addSongs.mockImplementation(async () => {
      songsDb.listSongs.mockResolvedValue([song({ lrclibId: 101, title: 'Alpha' })]);
      return { added: 1, noLyrics: 0, failed: 0, withTranslation: 0, busy: false, offline: false, cancelled: false, songIds: [1] };
    });
    const root = await mount();
    await press(root, 'Add albums');
    await press(root, 'Add 1 song');
    await settle();
    await settle();
    expect(texts(root)).toEqual(expect.arrayContaining(['Added 1 song', 'Play this song']));
  });

  it('Reels with no songs and no album list: a song can still be added', async () => {
    songsDb.listSongs.mockResolvedValue([]);
    starterModule.loadStarter.mockReturnValue({ version: 1, albums: [] });
    const root = await mount();
    expect(find(root, 'Add albums')).toHaveLength(0);
    expect(find(root, 'Add a song')).toHaveLength(1);
  });

  it('Gap game: Play opens the full-screen route with the song and level', async () => {
    const root = await mount();
    await press(root, 'Gap game');
    await press(root, 'Play');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/gaps', params: { songId: '2', level: 'all', play: '1' } });
  });

  it('Library: Add a song and Add albums, without the mix and Gap game buttons', async () => {
    const root = await mount();
    await press(root, 'Library');
    await settle();
    expect(texts(root)).toContain('Add a song');
    expect(find(root, 'Add albums, 1 not added')).toHaveLength(1);
    expect(find(root, 'Mix all songs')).toHaveLength(0);
    await press(root, 'Add a song');
    expect(mockPush).toHaveBeenLastCalledWith('/songs/add');
  });

  it('shows the part another screen asked for when the tab comes back into view', async () => {
    const root = createRoot();
    mockFocus.clear();
    await act(async () => root.render(<SongsTab />));
    await settle();
    expect(find(root, 'Add a song')).toHaveLength(0);
    setSongsPart('library');
    await act(async () => mockFocus.forEach((focus) => void focus()));
    await settle();
    expect(find(root, 'Add a song').length).toBeGreaterThan(0);
    await act(async () => root.unmount());
  });

  it('opens on the part shown last', async () => {
    setSongsPart('library');
    const root = await mount();
    expect(button(root, 'Library').props.accessibilityState).toEqual({ checked: true });
  });
});

describe('Reels: Easier first', () => {
  const jpLines = (...ids: number[]) => ({ lines: Array.from({ length: 5 }, (_, i) => ({ text: `うた${i}`, jp: true, pieces: ids.map(piece) })) });
  /** Word 1 is known. Alpha (on the album) is all new, Candy Pop half known, Tokyo Night all known; Hush has no words. */
  const songs = [
    song({ id: 1, lrclibId: 101, title: 'Alpha' }),
    song({ id: 2 }),
    song({ id: 3, lrclibId: 12, title: 'Tokyo Night', artist: 'Yuki', videoId: null }),
    song({ id: 4, lrclibId: 13, title: 'Hush', artist: 'Aoi' }),
  ];
  const reels: Record<number, unknown> = { 1: jpLines(2), 2: jpLines(1, 2), 3: jpLines(1), 4: { lines: [] } };
  const TITLES = ['Alpha', 'Candy Pop', 'Tokyo Night', 'Hush'];
  // the rows under the list's heading (the song up front is above it)
  const titles = (root: Root) =>
    texts(root)
      .slice(texts(root).indexOf('Songs') + 1)
      .filter((t) => TITLES.includes(t));

  beforeEach(() => {
    songsDb.listSongs.mockResolvedValue(songs);
    imports.loadReelSong.mockImplementation((id: number) => Promise.resolve(reels[id]));
    states.getWordKnowledge.mockResolvedValue(new Map([[1, 'known']]));
  });

  it('By album is the default and shows no numbers; Easier first is one list, the most known first, and is kept', async () => {
    const root = await mount();
    expect(button(root, 'By album').props.accessibilityState).toEqual({ checked: true });
    expect(texts(root)).toContain('Invented Album');
    expect(texts(root).filter((t) => /known|Not enough/.test(t))).toHaveLength(0);
    const before = titles(root);

    await press(root, 'Easier first');
    expect(device.setReelsSongOrder).toHaveBeenLastCalledWith('easier');
    expect(titles(root)).toEqual(['Tokyo Night', 'Candy Pop', 'Alpha', 'Hush']);
    expect(texts(root)).not.toContain('Invented Album');
    expect(texts(root)).toEqual(
      expect.arrayContaining(['Yuki · 100% known · No video', 'TWICE · 50% known', 'TWICE · 0% known', 'Aoi · Not enough data']),
    );
    expect(find(root, 'Candy Pop, TWICE, 50 percent known')).toHaveLength(1);
    expect(find(root, 'Hush, Aoi, Not enough data')).toHaveLength(1);
    // one load of the songs' lines and one look at what is known serve the count of saved words too
    expect(imports.loadReelSong).toHaveBeenCalledTimes(songs.length);
    expect(states.getWordKnowledge).toHaveBeenCalledTimes(1);

    await press(root, 'Tokyo Night, Yuki, 100 percent known, No video');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/reels', params: { songId: '3' } });

    await press(root, 'By album');
    expect(device.setReelsSongOrder).toHaveBeenLastCalledWith('album');
    expect(titles(root)).toEqual(before);
    expect(texts(root)).toContain('Invented Album');
  });

  it('a stored Easier first is shown once the words are read, and nothing moves before', async () => {
    device.getReelsSongOrder.mockResolvedValue('easier');
    let answer: (known: Map<number, string>) => void = () => undefined;
    states.getWordKnowledge.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const root = await mount();
    expect(find(root, 'Easier first')).toHaveLength(0);
    expect(texts(root)).toContain('Invented Album');
    expect(texts(root).filter((t) => /known|Not enough/.test(t))).toHaveLength(0);
    await act(async () => answer(new Map([[1, 'known']])));
    await settle();
    expect(button(root, 'Easier first').props.accessibilityState).toEqual({ checked: true });
    expect(titles(root)).toEqual(['Tokyo Night', 'Candy Pop', 'Alpha', 'Hush']);
  });

  it('a choice that cannot be read means By album', async () => {
    device.getReelsSongOrder.mockRejectedValue(new Error('no'));
    const root = await mount();
    expect(button(root, 'By album').props.accessibilityState).toEqual({ checked: true });
  });

  it('no known word in any song: no control, by album whatever was chosen', async () => {
    device.getReelsSongOrder.mockResolvedValue('easier');
    states.getWordKnowledge.mockResolvedValue(new Map([[1, 'learning']]));
    const root = await mount();
    expect(texts(root)).toContain('Mix all songs'); // the screen is there
    expect(find(root, 'Easier first')).toHaveLength(0);
    expect(find(root, 'By album')).toHaveLength(0);
    expect(find(root, 'About this order')).toHaveLength(0);
    expect(texts(root)).toContain('Invented Album');
    expect(texts(root).filter((t) => /known|Not enough/.test(t))).toHaveLength(0);
  });

  it('the ? says what is counted', async () => {
    const root = await mount();
    await press(root, 'About this order');
    expect(texts(root)).toContain('Counts how many of a song’s words you know. A repeated chorus counts once. Grammar and speed are not counted.');
  });

  it('a long list searches in the flat list, by album name too; the Library stays by album', async () => {
    device.getReelsSongOrder.mockResolvedValue('easier');
    const many = Array.from({ length: 13 }, (_, i) => song({ id: 10 + i, lrclibId: 500 + i, title: `Song ${i + 1}`, artist: 'Yuki' }));
    songsDb.listSongs.mockResolvedValue([...many, ...songs]);
    const root = await mount();
    expect(titles(root)[0]).toBe('Tokyo Night');
    const search = all(root, (n) => n.props.accessibilityLabel === 'Search songs')[0];
    await act(async () => search.props.onChangeText('invented'));
    expect(titles(root)).toEqual(['Alpha']);
    expect(texts(root)).not.toContain('Song 1');
    await act(async () => search.props.onChangeText('zzz'));
    expect(texts(root)).toContain('No songs found');

    await press(root, 'Library');
    await settle();
    expect(texts(root)).toContain('Invented Album');
    expect(texts(root).filter((t) => /known|Not enough/.test(t))).toHaveLength(0);
  });
});

declare const __dirname: string;

describe('Songs in the navigation', () => {
  const fs = require('node:fs') as { readFileSync(path: string, encoding: 'utf8'): string }; // eslint-disable-line @typescript-eslint/no-require-imports
  const path = require('node:path') as { join(...parts: string[]): string }; // eslint-disable-line @typescript-eslint/no-require-imports
  const read = (...parts: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', ...parts), 'utf8').replace(/\r\n/g, '\n');

  it('the bottom bar has Songs between Words and Review, and the panel lists it', () => {
    const layout = read('app', '(tabs)', '_layout.tsx');
    const names = [...layout.matchAll(/<Tabs\.Screen\s+name="([^"]+)"/g)].map((m) => m[1]);
    expect(names.slice(0, 6)).toEqual(['index', 'lessons', 'kanji', 'words', 'songs', 'review/index']);
    expect(layout).toContain('const BAR_TABS = 6;');
    const keys = NAV_GROUPS[0].items.map((item) => item.key);
    expect(keys.indexOf('songs')).toBe(keys.indexOf('review') - 1);
  });

  it('Words no longer has a Songs row, and its stack no longer holds the songs pages', () => {
    expect(read('app', '(tabs)', 'words', 'index.tsx')).not.toContain('songs');
    expect(read('app', '(tabs)', 'words', '_layout.tsx')).not.toContain('songs');
  });
});
