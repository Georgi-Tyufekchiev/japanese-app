import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import AddSongScreen from '@/app/(tabs)/words/songs/add';
import type { Song } from '@/services/db/songs';
import { LrclibError, type SongSearchResult } from '@/services/lrclib';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('expo-clipboard', () => ({ getStringAsync: jest.fn() }));
// The info sheet's slide is an Animated timing that ends after the test.
jest.mock('@/components/BottomSheet', () => ({ BottomSheet: () => null }));

const mockBack = jest.fn();
let mockParams: { songId?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: mockBack }),
  useLocalSearchParams: () => mockParams,
}));

jest.mock('@/services/lrclib', () => ({
  ...jest.requireActual('@/services/lrclib'),
  searchSongs: jest.fn(),
}));
jest.mock('@/services/db/songImport', () => ({
  importSong: jest.fn(),
  SongImportError: class SongImportError extends Error {
    readonly code = 'no-lyrics';
  },
}));
jest.mock('@/services/db/songs', () => ({ getSong: jest.fn(), setSongVideo: jest.fn() }));

const lrclib = jest.requireMock('@/services/lrclib') as { searchSongs: jest.Mock };
const imports = jest.requireMock('@/services/db/songImport') as { importSong: jest.Mock; SongImportError: new () => Error };
const songs = jest.requireMock('@/services/db/songs') as { getSong: jest.Mock; setSongVideo: jest.Mock };
const Clipboard = jest.requireMock('expo-clipboard') as { getStringAsync: jest.Mock };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = 'dQw4w9WgXcQ';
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
/** Presses and lets the promises the press started settle. */
const press = (root: Root, label: string) =>
  act(async () => {
    button(root, label).props.onClick(CLICK);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const input = (root: Root, label: string) => {
  const [found] = all(root, (n) => n.type === 'TextInput' && n.props.accessibilityLabel === label);
  if (!found) throw new Error(`no field ${label}`);
  return found;
};
const type = (root: Root, label: string, value: string) => act(() => input(root, label).props.onChangeText(value));

const result = (over: Partial<SongSearchResult>): SongSearchResult => ({
  id: 10,
  title: 'Candy Pop',
  artist: 'TWICE',
  album: '',
  durationSec: 205,
  hasSynced: true,
  instrumental: false,
  ...over,
});
const song = (over: Partial<Song> = {}): Song => ({
  id: 5,
  lrclibId: 10,
  artist: 'TWICE',
  title: 'Candy Pop',
  durationSec: 205,
  synced: true,
  lrc: null,
  linesJson: null,
  dictVersion: null,
  videoId: null,
  offsetMs: null,
  listId: null,
  addedAt: '2026-12-21T00:00:00.000Z',
  ...over,
});

async function mount() {
  const root = createRoot();
  await act(async () => {
    root.render(<AddSongScreen />);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return root;
}

/** Searches "twice candy" and returns the screen with the results shown. */
async function searched(found: SongSearchResult[] = [result({}), result({ id: 11, title: 'Candy Pop (live)', hasSynced: false, durationSec: 0 })]) {
  lrclib.searchSongs.mockResolvedValue(found);
  const root = await mount();
  await type(root, 'Search songs', 'twice candy');
  await press(root, 'Search');
  return root;
}

beforeEach(() => {
  mockParams = {};
  mockBack.mockClear();
  lrclib.searchSongs.mockReset();
  imports.importSong.mockReset();
  songs.getSong.mockReset();
  songs.setSongVideo.mockReset().mockResolvedValue(undefined);
  Clipboard.getStringAsync.mockReset();
});

describe('Add a song: search', () => {
  it('makes no network call until the learner searches', async () => {
    const root = await mount();
    expect(lrclib.searchSongs).not.toHaveBeenCalled();
    expect(input(root, 'Search songs').props.placeholder).toBe('Artist and title');
    expect(button(root, 'Search').props.accessibilityState).toEqual({ disabled: true });
  });

  it('lists the results with artist, length and a Synced tag, without instrumentals', async () => {
    const root = await searched([result({}), result({ id: 11, title: 'Candy Pop (live)', hasSynced: false, durationSec: 0 }), result({ id: 12, title: 'Candy Pop (inst.)', instrumental: true })]);
    expect(lrclib.searchSongs).toHaveBeenCalledWith('twice candy');
    expect(texts(root)).toEqual(expect.arrayContaining(['Candy Pop', 'TWICE · 3:25', 'Synced', 'Candy Pop (live)', 'TWICE']));
    expect(texts(root)).not.toContain('Candy Pop (inst.)');
    expect(texts(root).filter((t) => t === 'Synced')).toHaveLength(1);
  });

  it('says so when nothing is found', async () => {
    const root = await searched([]);
    expect(texts(root)).toContain('Nothing found');
  });

  it.each([
    ['offline', 'No connection. Try again when you’re online.'],
    ['timeout', 'The lyrics service took too long. Try again.'],
  ] as const)('one line for a %s search', async (code, line) => {
    lrclib.searchSongs.mockRejectedValue(new LrclibError(code));
    const root = await mount();
    await type(root, 'Search songs', 'twice');
    await press(root, 'Search');
    expect(texts(root)).toContain(line);
  });
});

describe('Add a song: pick and video', () => {
  it('shows a busy row while the song is added, then the Video step', async () => {
    let finish: (id: number) => void = () => undefined;
    imports.importSong.mockReturnValue(new Promise<number>((resolve) => (finish = resolve)));
    songs.getSong.mockResolvedValue(song());
    const root = await searched();

    await press(root, 'Candy Pop, TWICE · 3:25, Synced');
    expect(imports.importSong).toHaveBeenCalledWith(10);
    expect(texts(root)).toContain('Adding…');

    await act(async () => {
      finish(5);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(texts(root)).toEqual(expect.arrayContaining(['Candy Pop', 'TWICE', 'Video', 'Save', 'No video']));
    expect(all(root, (n) => n.type === 'TextInput' && n.props.accessibilityLabel === 'Search songs')).toHaveLength(0);
  });

  it('Paste reads the link, Save keeps the video and goes back', async () => {
    imports.importSong.mockResolvedValue(5);
    songs.getSong.mockResolvedValue(song());
    Clipboard.getStringAsync.mockResolvedValue(`  https://youtu.be/${ID}?si=x \n`);
    const root = await searched();
    await press(root, 'Candy Pop, TWICE · 3:25, Synced');

    expect(button(root, 'Save').props.accessibilityState).toEqual({ disabled: true });
    await press(root, 'Paste');
    expect(input(root, 'YouTube link').props.value).toBe(`https://youtu.be/${ID}?si=x`);
    await press(root, 'Save');
    expect(songs.setSongVideo).toHaveBeenCalledWith(5, ID);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('a link that is not YouTube gets an inline line and cannot be saved', async () => {
    imports.importSong.mockResolvedValue(5);
    songs.getSong.mockResolvedValue(song());
    const root = await searched();
    await press(root, 'Candy Pop, TWICE · 3:25, Synced');

    await type(root, 'YouTube link', 'https://example.com/x');
    expect(texts(root)).toContain('Not a YouTube link');
    expect(button(root, 'Save').props.accessibilityState).toEqual({ disabled: true });
    await type(root, 'YouTube link', ID);
    expect(texts(root)).not.toContain('Not a YouTube link');
  });

  it('No video saves none and goes back', async () => {
    imports.importSong.mockResolvedValue(5);
    songs.getSong.mockResolvedValue(song());
    const root = await searched();
    await press(root, 'Candy Pop, TWICE · 3:25, Synced');
    await press(root, 'No video');
    expect(songs.setSongVideo).toHaveBeenCalledWith(5, null);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('no-lyrics and offline errors are one line each, and the search stays', async () => {
    imports.importSong.mockRejectedValueOnce(new imports.SongImportError());
    const root = await searched();
    await press(root, 'Candy Pop, TWICE · 3:25, Synced');
    expect(texts(root)).toContain('No lyrics for this song');
    expect(texts(root)).toContain('Candy Pop (live)');

    imports.importSong.mockRejectedValueOnce(new LrclibError('offline'));
    await press(root, 'Candy Pop, TWICE · 3:25, Synced');
    expect(texts(root)).toContain('No connection. Try again when you’re online.');
    expect(texts(root)).not.toContain('No lyrics for this song');
  });
});

describe('Video link of a song already added', () => {
  it('opens on the Video step with the current link, and Save changes it', async () => {
    mockParams = { songId: '5' };
    songs.getSong.mockResolvedValue(song({ videoId: ID }));
    const root = await mount();
    expect(songs.getSong).toHaveBeenCalledWith(5);
    expect(lrclib.searchSongs).not.toHaveBeenCalled();
    expect(input(root, 'YouTube link').props.value).toBe(`https://youtu.be/${ID}`);

    await type(root, 'YouTube link', 'https://youtu.be/abcdefghijk');
    await press(root, 'Save');
    expect(songs.setSongVideo).toHaveBeenCalledWith(5, 'abcdefghijk');
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
