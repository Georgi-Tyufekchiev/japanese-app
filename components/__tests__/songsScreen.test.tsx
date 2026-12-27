import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { SongsLibrary } from '@/components/songs/SongsLibrary';
import type { Song } from '@/services/db/songs';
import { resetTranslationThrottle } from '@/services/songBatch';
import { HintFileError } from '@/utils/songHints';
import { Colors } from '@/constants/theme';
import type { StarterList } from '@/utils/songStarter';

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

jest.mock('expo-clipboard', () => ({ getStringAsync: jest.fn() }));
jest.mock('@/services/db/songs', () => ({ listSongs: jest.fn(), deleteSong: jest.fn(), setSongVideo: jest.fn() }));
jest.mock('@/services/db/songImport', () => ({
  loadReelSong: jest.fn(),
  importSong: jest.fn(),
  SongImportError: class SongImportError extends Error {
    readonly code = 'no-lyrics';
  },
}));
jest.mock('@/services/db/wordStates', () => ({ getWordKnowledge: jest.fn() }));
jest.mock('@/services/db/songTranslations', () => ({ songsWithTranslation: jest.fn(), songsWithMachineTranslation: jest.fn(), songsWithGaps: jest.fn(() => Promise.resolve(new Set())), getSongTranslation: jest.fn(), deleteSongTranslation: jest.fn() }));
jest.mock('@/services/db/songHints', () => ({ songsWithHints: jest.fn(), getSongHints: jest.fn(), checkSongHints: jest.fn(), importSongHints: jest.fn(), deleteSongHints: jest.fn() }));
jest.mock('@/services/songHintFile', () => ({ pickHintFile: jest.fn() }));
jest.mock('../../modules/kanji-translate/src', () => ({ machineTranslationAvailability: jest.fn() }));
jest.mock('@/services/songTranslation', () => ({ fetchTranslationForSong: jest.fn(), listTranslationOptions: jest.fn(), pasteTranslationForSong: jest.fn() }));
jest.mock('@/services/songStarter', () => ({ loadStarter: jest.fn(), correctStarterNames: jest.fn(() => Promise.resolve()) }));

const songs = jest.requireMock('@/services/db/songs') as { listSongs: jest.Mock; deleteSong: jest.Mock; setSongVideo: jest.Mock };
const imports = jest.requireMock('@/services/db/songImport') as { loadReelSong: jest.Mock; importSong: jest.Mock; SongImportError: new () => Error };
const stored = jest.requireMock('@/services/db/songTranslations') as Record<'songsWithTranslation' | 'songsWithMachineTranslation' | 'getSongTranslation' | 'deleteSongTranslation', jest.Mock>;
const pc = jest.requireMock('@/services/db/songHints') as Record<'songsWithHints' | 'getSongHints' | 'checkSongHints' | 'importSongHints' | 'deleteSongHints', jest.Mock>;
const picker = jest.requireMock('@/services/songHintFile') as { pickHintFile: jest.Mock };
const machine = jest.requireMock('../../modules/kanji-translate/src') as { machineTranslationAvailability: jest.Mock };
const translation = jest.requireMock('@/services/songTranslation') as Record<'fetchTranslationForSong' | 'listTranslationOptions' | 'pasteTranslationForSong', jest.Mock>;
const starterModule = jest.requireMock('@/services/songStarter') as { loadStarter: jest.Mock };
const Clipboard = jest.requireMock('expo-clipboard') as { getStringAsync: jest.Mock };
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
  offsetMs: null, offsetMarks: [],
  listId: null,
  addedAt: '2026-12-21T00:00:00.000Z',
  ...over,
});

const piece = (wordId: number | null) => ({ surface: 'x', reading: null, kind: wordId ? 'word' : 'punct', wordId, gloss: null, furigana: [] });

// Unmounted after each test: a list left mounted keeps its own timers running into the next one, or past the end.
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => act(async () => roots.splice(0).forEach((root) => root.unmount())));

async function mount() {
  const root = createRoot();
  roots.push(root);
  await act(async () => {
    root.render(<SongsLibrary />);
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
  imports.loadReelSong.mockReset().mockResolvedValue({ lines: [] });
  imports.importSong.mockReset();
  songs.setSongVideo.mockReset().mockResolvedValue(undefined);
  states.getWordKnowledge.mockReset().mockResolvedValue(new Map());
  stored.songsWithTranslation.mockReset().mockResolvedValue(new Set());
  stored.songsWithMachineTranslation.mockReset().mockResolvedValue(new Set());
  pc.songsWithHints.mockReset().mockResolvedValue(new Set());
  pc.getSongHints.mockReset().mockResolvedValue(null);
  pc.checkSongHints.mockReset().mockResolvedValue({ status: 'ok', lines: 29 });
  pc.importSongHints.mockReset().mockResolvedValue({ status: 'ok', lines: 29 });
  pc.deleteSongHints.mockReset().mockResolvedValue(undefined);
  picker.pickHintFile.mockReset().mockResolvedValue(null);
  machine.machineTranslationAvailability.mockReset().mockResolvedValue('unsupported');
  stored.getSongTranslation.mockReset().mockResolvedValue(null);
  stored.deleteSongTranslation.mockReset().mockResolvedValue(undefined);
  translation.fetchTranslationForSong.mockReset();
  translation.listTranslationOptions.mockReset();
  translation.pasteTranslationForSong.mockReset();
  starterModule.loadStarter.mockReset().mockReturnValue({ version: 1, albums: [] });
  Clipboard.getStringAsync.mockReset();
  resetTranslationThrottle();
});

describe('Songs library', () => {
  it('empty: one line, no mix or Gap game buttons (their own tabs), Add a song opens the search', async () => {
    songs.listSongs.mockResolvedValue([]);
    const root = await mount();
    expect(texts(root)).toContain('No songs yet');
    expect(() => button(root, 'Mix all songs')).toThrow();
    expect(() => button(root, 'Gap game')).toThrow();
    await press(root, 'Add a song');
    expect(mockPush).toHaveBeenCalledWith('/songs/add');
  });

  it('filled: thumbnail, title, artist, new words, a note for no video; a row opens that song’s reels', async () => {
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
    expect(images).toHaveLength(2); // its artist's heading and its row
    expect(images[1].props.source).toEqual({ uri: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg' });

    await press(root, 'Candy Pop, TWICE, 2 new words');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/reels', params: { songId: '1' } });
  });

  it('the menu offers Video link and Remove song; Remove asks first, then deletes the song', async () => {
    songs.listSongs.mockResolvedValue([song({})]);
    imports.loadReelSong.mockResolvedValue({ lines: [] });
    states.getWordKnowledge.mockResolvedValue(new Map());
    const root = await mount();

    await press(root, 'Candy Pop menu');
    expect(texts(root)).toEqual(expect.arrayContaining(['Gap game', 'Video link', 'Remove song']));
    expect(songs.deleteSong).not.toHaveBeenCalled();

    const alert = jest.spyOn((jest.requireActual('react-native') as typeof import('react-native')).Alert, 'alert').mockImplementation(() => undefined);
    await press(root, 'Remove song');
    expect(alert).toHaveBeenCalledWith('Remove “Candy Pop”?', 'Its list and saved lines stay.', expect.anything());
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((b) => [b.text, b.style])).toEqual([['Cancel', 'cancel'], ['Remove', 'destructive']]);
    expect(songs.deleteSong).not.toHaveBeenCalled();

    await act(async () => {
      buttons[1].onPress!();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(songs.deleteSong).toHaveBeenCalledWith(1);
    expect(texts(root)).toContain('No songs yet');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
    });
  });
});

/** The text colour of a one-line problem: amber in either appearance. */
const AMBER = new RegExp(`${Colors.light.amberText}|${Colors.dark.amberText}`, 'i');
const checkbox = (root: Root, label: string) => {
  const [found] = all(root, (n) => n.props.accessibilityRole === 'checkbox' && n.props.accessibilityLabel === label);
  if (!found) throw new Error(`no checkbox ${label}`);
  return found;
};
const input = (root: Root, label: string) => {
  const [found] = all(root, (n) => n.type === 'TextInput' && n.props.accessibilityLabel === label);
  if (!found) throw new Error(`no field ${label}`);
  return found;
};
/** Presses and lets the promises the press started settle. */
const pressAsync = (root: Root, label: string) =>
  act(async () => {
    button(root, label).props.onClick(CLICK);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const ok = (matched: number, total: number) => ({ status: 'ok', source: 'lyricstranslate', matched, total, url: 'https://example.test/t', title: 'Invented Translator' });
const row = (matched: number, total: number, over: Record<string, unknown> = {}) => ({
  songId: 1,
  source: 'lyricstranslate',
  url: 'https://example.test/t',
  title: 'LyricsTranslate',
  lines: { 0: 'Invented line' },
  matched,
  total,
  fetchedAt: '2026-12-21T00:00:00.000Z',
  ...over,
});

describe('Songs: the EN tag', () => {
  it('a song with a translation shows EN; one without does not', async () => {
    songs.listSongs.mockResolvedValue([song({}), song({ id: 2, lrclibId: 11, title: 'Tokyo Night', artist: 'Yuki' })]);
    stored.songsWithTranslation.mockResolvedValue(new Set([1]));
    const root = await mount();
    expect(texts(root)).toContain('0 new words · EN');
    expect(texts(root)).toContain('0 new words');
    expect(button(root, 'Candy Pop, TWICE, 0 new words, English translation')).toBeDefined();
  });
});

describe('Songs: machine translations', () => {
  it('a machine translation shows EN with an amber ✦, and the song is looked up again by Find translations', async () => {
    songs.listSongs.mockResolvedValue([song({})]);
    stored.songsWithTranslation.mockResolvedValue(new Set([1]));
    stored.songsWithMachineTranslation.mockResolvedValue(new Set([1]));
    const root = await mount();
    expect(texts(root)).toEqual(expect.arrayContaining(['0 new words · EN', ' ✦']));
    expect(button(root, 'Candy Pop, TWICE, 0 new words, English machine translation')).toBeDefined();
    expect(button(root, 'Find translations, 1 song')).toBeDefined();
  });

  async function openSheet() {
    songs.listSongs.mockResolvedValue([song({})]);
    const root = await mount();
    await press(root, 'Candy Pop menu');
    await press(root, 'Translation');
    return root;
  }

  it('offers Machine translation only when the phone has it and no translation exists', async () => {
    const without = await openSheet();
    expect(texts(without)).not.toContain('Machine translation');
    machine.machineTranslationAvailability.mockResolvedValue('supported');
    const offered = await openSheet();
    expect(texts(offered)).toContain('Machine translation');
    translation.fetchTranslationForSong.mockResolvedValue({ status: 'machine-not-downloaded' });
    await pressAsync(offered, 'Machine translation');
    expect(translation.fetchTranslationForSong).toHaveBeenCalledWith(1, { source: 'machine' });
    expect(texts(offered)).toContain('For a machine translation, download Japanese and English in Settings › Apps › Translate');
  });

  it('the sheet marks a stored machine translation ✦ and leaves the button out', async () => {
    machine.machineTranslationAvailability.mockResolvedValue('installed');
    stored.getSongTranslation.mockResolvedValue(row(3, 4, { source: 'machine', url: null, title: 'Apple Translation' }));
    const root = await openSheet();
    expect(texts(root)).toEqual(expect.arrayContaining(['Machine translation ', '✦', 'Apple · 3 / 4 lines']));
    expect(button(root, 'Find')).toBeDefined();
  });
});

describe('Songs: the Translation sheet', () => {
  async function openSheet() {
    songs.listSongs.mockResolvedValue([song({})]);
    const root = await mount();
    await press(root, 'Candy Pop menu');
    await press(root, 'Translation');
    return root;
  }

  it('shows None, Find fetches it and shows source, lines and the credit; Remove takes it away', async () => {
    const root = await openSheet();
    expect(texts(root)).toEqual(expect.arrayContaining(['Translation', 'No translation', 'Find', 'Other versions', 'Paste a translation']));
    expect(texts(root)).not.toContain('Remove');
    translation.fetchTranslationForSong.mockImplementation(async () => {
      stored.getSongTranslation.mockResolvedValue(row(46, 56, { title: 'Invented Translator' }));
      stored.songsWithTranslation.mockResolvedValue(new Set([1]));
      return ok(46, 56);
    });
    await pressAsync(root, 'Find');
    expect(translation.fetchTranslationForSong).toHaveBeenCalledWith(1);
    expect(texts(root)).toEqual(expect.arrayContaining(['LyricsTranslate · 46 / 56 lines', 'by Invented Translator', 'Remove']));
    expect(texts(root)).not.toContain('No translation');
    await act(async () => undefined);
    expect(texts(root)).toContain('0 new words · EN'); // the row behind the sheet follows

    stored.deleteSongTranslation.mockImplementation(async () => {
      stored.getSongTranslation.mockResolvedValue(null);
      stored.songsWithTranslation.mockResolvedValue(new Set());
    });
    const alert = jest.spyOn((jest.requireActual('react-native') as typeof import('react-native')).Alert, 'alert').mockImplementation(() => undefined);
    alert.mockClear();
    await pressAsync(root, 'Remove');
    expect(alert).toHaveBeenCalledWith('Remove translation?', undefined, expect.anything());
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((b) => [b.text, b.style])).toEqual([['Cancel', 'cancel'], ['Remove', 'destructive']]);
    expect(stored.deleteSongTranslation).not.toHaveBeenCalled();
    await act(async () => {
      buttons[1].onPress!();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(stored.deleteSongTranslation).toHaveBeenCalledWith(1);
    expect(texts(root)).toContain('No translation');
  });

  it('asks before a stored translation is looked for or written over again', async () => {
    stored.getSongTranslation.mockResolvedValue(row(46, 56, { title: 'Invented Translator' }));
    const alert = jest.spyOn((jest.requireActual('react-native') as typeof import('react-native')).Alert, 'alert').mockImplementation(() => undefined);
    alert.mockClear();
    translation.fetchTranslationForSong.mockClear().mockResolvedValue(ok(46, 56));
    translation.pasteTranslationForSong.mockClear();
    const root = await openSheet();
    await pressAsync(root, 'Find');
    expect(alert).toHaveBeenLastCalledWith('Find it again?', 'It replaces the translation you have.', expect.anything());
    expect(alert.mock.calls[0][2]!.map((b) => b.text)).toEqual(['Cancel', 'Find again']);
    expect(translation.fetchTranslationForSong).not.toHaveBeenCalled();
    await act(async () => {
      alert.mock.calls[0][2]![1].onPress!();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(translation.fetchTranslationForSong).toHaveBeenCalledWith(1);

    await pressAsync(root, 'Paste a translation');
    await act(async () => input(root, 'Translation text').props.onChangeText('invented'));
    await pressAsync(root, 'Save');
    expect(alert).toHaveBeenLastCalledWith('Replace the translation?', 'It replaces the translation you have.', expect.anything());
    expect(alert.mock.calls[alert.mock.calls.length - 1][2]!.map((b) => b.text)).toEqual(['Cancel', 'Replace']);
    expect(translation.pasteTranslationForSong).not.toHaveBeenCalled();
  });

  it.each([
    ['offline', 'No connection. Try again when you’re online.'],
    ['bad-response', 'LyricsTranslate is busy — try again later'],
    ['no-song', 'Song not found'],
    ['no-translation', 'No English translation found'],
    ['no-match', 'No translation matched this song'],
  ])('a %s answer is one amber line and keeps the buttons', async (status, line) => {
    const root = await openSheet();
    translation.fetchTranslationForSong.mockResolvedValue({ status });
    await pressAsync(root, 'Find');
    expect(texts(root)).toContain(line);
    const note = all(root, (n) => n.props.accessibilityLiveRegion === 'polite' && texts(n).includes(line))[0];
    expect(JSON.stringify(note.props.style)).toMatch(AMBER);
    expect(button(root, 'Find').props.accessibilityState).toEqual({ disabled: false });
  });

  it('Other versions lists the English versions and the Color Coded Lyrics posts; picking one fetches that page', async () => {
    const root = await openSheet();
    translation.listTranslationOptions.mockResolvedValue({
      lyricstranslate: [
        { label: 'English', ref: '/en/invented-1' },
        { label: 'English #2', ref: '/en/invented-2' },
      ],
      ccl: [{ label: 'Invented Song Lyrics', ref: 77 }],
    });
    await pressAsync(root, 'Other versions');
    expect(texts(root)).toEqual(expect.arrayContaining(['English', 'English #2', 'Color Coded Lyrics: Invented Song Lyrics']));
    translation.fetchTranslationForSong.mockResolvedValue(ok(20, 20));
    await pressAsync(root, 'English #2');
    expect(translation.fetchTranslationForSong).toHaveBeenCalledWith(1, { source: 'lyricstranslate', ref: '/en/invented-2' });
    expect(texts(root)).toContain('Find'); // back on the main view
    await pressAsync(root, 'Other versions');
    translation.fetchTranslationForSong.mockClear();
    await pressAsync(root, 'Color Coded Lyrics: Invented Song Lyrics');
    expect(translation.fetchTranslationForSong).toHaveBeenCalledWith(1, { source: 'ccl', ref: 77 });
  });

  it('Other versions says so when there are none', async () => {
    const root = await openSheet();
    translation.listTranslationOptions.mockResolvedValue({ lyricstranslate: [], ccl: [] });
    await pressAsync(root, 'Other versions');
    expect(texts(root)).toContain('No other versions found');
  });

  it('Paste a translation: Paste fills the field, Save pairs it and shows how many lines matched', async () => {
    const root = await openSheet();
    await pressAsync(root, 'Paste a translation');
    expect(button(root, 'Save').props.accessibilityState).toEqual({ disabled: true });
    Clipboard.getStringAsync.mockResolvedValue('invented japanese\ninvented english');
    await pressAsync(root, 'Paste');
    expect(input(root, 'Translation text').props.value).toBe('invented japanese\ninvented english');
    translation.pasteTranslationForSong.mockImplementation(async () => {
      stored.getSongTranslation.mockResolvedValue(row(3, 4, { source: 'paste', url: null, title: null }));
      return { status: 'ok', source: 'paste', matched: 3, total: 4, url: null, title: null };
    });
    await pressAsync(root, 'Save');
    expect(translation.pasteTranslationForSong).toHaveBeenCalledWith(1, 'invented japanese\ninvented english');
    expect(texts(root)).toContain('Pasted · 3 / 4 lines');
  });

  it('a paste that matches nothing says so and stays on the field', async () => {
    const root = await openSheet();
    await pressAsync(root, 'Paste a translation');
    await act(async () => input(root, 'Translation text').props.onChangeText('nothing'));
    translation.pasteTranslationForSong.mockResolvedValue({ status: 'no-translation' });
    await pressAsync(root, 'Save');
    expect(texts(root)).toContain('No English translation found');
    expect(input(root, 'Translation text').props.value).toBe('nothing');
  });
});

describe('Songs: PC English', () => {
  const file = { source: 'lrclib:10', profile: { model: 'invented-model:26b' } };
  const hints = { songId: 1, model: 'invented-model:26b', lines: { 0: 'Invented' }, count: 29, importedAt: '2026-12-25T00:00:00.000Z' };
  async function openSheet() {
    songs.listSongs.mockResolvedValue([song({})]);
    const root = await mount();
    await press(root, 'Candy Pop menu');
    await press(root, 'Translation');
    return root;
  }
  const summary = (root: Root) => texts(root).join('').includes('Onigi Reader ✦ · 29 lines');

  it('a song with only PC English shows EN with ✦ and is still looked up', async () => {
    songs.listSongs.mockResolvedValue([song({})]);
    pc.songsWithHints.mockResolvedValue(new Set([1]));
    const root = await mount();
    expect(texts(root)).toEqual(expect.arrayContaining(['0 new words · EN', ' ✦']));
    expect(button(root, 'Candy Pop, TWICE, 0 new words, English machine translation')).toBeDefined();
    expect(button(root, 'Find translations, 1 song')).toBeDefined();
  });

  it('beside a human translation EN has no ✦', async () => {
    songs.listSongs.mockResolvedValue([song({})]);
    stored.songsWithTranslation.mockResolvedValue(new Set([1]));
    pc.songsWithHints.mockResolvedValue(new Set([1]));
    const root = await mount();
    expect(button(root, 'Candy Pop, TWICE, 0 new words, English translation')).toBeDefined();
    expect(texts(root)).not.toContain(' ✦');
  });

  it('Cancel in the picker shows nothing', async () => {
    const root = await openSheet();
    await pressAsync(root, 'Open a PC file');
    expect(picker.pickHintFile).toHaveBeenCalled();
    expect(pc.checkSongHints).not.toHaveBeenCalled();
    expect(all(root, (n) => n.props.accessibilityLiveRegion === 'polite')).toHaveLength(0);
    expect(button(root, 'Open a PC file').props.accessibilityState).toEqual({ disabled: false });
  });

  it.each([
    [new HintFileError('not-hints'), 'Not an Onigi Reader file'],
    [new HintFileError('newer'), 'Made by a newer Onigi Reader. Update KanjiApp'],
    [new HintFileError('damaged'), 'The file is damaged. Save it again on the PC'],
    [new HintFileError('too-large'), 'The file is too large'],
    [new Error('no'), 'Could not read the file'],
  ])('says why a file is not taken (%s)', async (error, message) => {
    const root = await openSheet();
    picker.pickHintFile.mockRejectedValue(error);
    await pressAsync(root, 'Open a PC file');
    const note = all(root, (n) => n.props.accessibilityLiveRegion === 'polite' && texts(n).includes(message))[0];
    expect(JSON.stringify(note.props.style)).toMatch(AMBER);
    expect(pc.importSongHints).not.toHaveBeenCalled();
  });

  it('a file for other lyrics says so', async () => {
    const root = await openSheet();
    picker.pickHintFile.mockResolvedValue(file);
    pc.checkSongHints.mockResolvedValue({ status: 'no-fit' });
    await pressAsync(root, 'Open a PC file');
    expect(texts(root)).toContain('This file is for other lyrics');
    expect(pc.checkSongHints).toHaveBeenCalledWith(1, file);
  });

  it('asks before adding; Back writes nothing; a failed save says so', async () => {
    const root = await openSheet();
    picker.pickHintFile.mockResolvedValue(file);
    await pressAsync(root, 'Open a PC file');
    expect(summary(root)).toBe(true);
    expect(texts(root)).toContain('invented-model:26b');
    expect(texts(root)).not.toContain('The translation stays. This fills the cards it doesn’t fully cover');
    await press(root, 'Back');
    expect(pc.importSongHints).not.toHaveBeenCalled();
    expect(texts(root)).toContain('No translation');
    await pressAsync(root, 'Open a PC file');
    pc.importSongHints.mockRejectedValueOnce(new Error('full'));
    await pressAsync(root, 'Add');
    expect(texts(root)).toContain('Could not save it');
  });

  it('adds it, shows it, and removes it after asking', async () => {
    const haptics = jest.requireMock('expo-haptics') as { notificationAsync: jest.Mock };
    stored.getSongTranslation.mockResolvedValue(row(3, 4));
    const root = await openSheet();
    picker.pickHintFile.mockResolvedValue(file);
    expect(texts(root)).not.toContain('Remove PC English');
    await pressAsync(root, 'Open a PC file');
    expect(texts(root)).toContain('The translation stays. This fills the cards it doesn’t fully cover');
    pc.importSongHints.mockImplementation(async () => {
      pc.getSongHints.mockResolvedValue(hints);
      pc.songsWithHints.mockResolvedValue(new Set([1]));
      return { status: 'ok', lines: 29 };
    });
    haptics.notificationAsync.mockClear();
    await pressAsync(root, 'Add');
    expect(pc.importSongHints).toHaveBeenCalledWith(1, file);
    expect(haptics.notificationAsync).toHaveBeenCalledWith('success');
    expect(summary(root)).toBe(true);
    expect(texts(root)).toEqual(expect.arrayContaining(['LyricsTranslate · 3 / 4 lines', 'Open a PC file', 'Remove PC English']));

    pc.deleteSongHints.mockImplementation(async () => {
      pc.getSongHints.mockResolvedValue(null);
    });
    const alert = jest.spyOn((jest.requireActual('react-native') as typeof import('react-native')).Alert, 'alert').mockImplementation(() => undefined);
    alert.mockClear();
    await pressAsync(root, 'Remove PC English');
    expect(alert).toHaveBeenCalledWith('Remove PC English?', undefined, expect.anything());
    expect(pc.deleteSongHints).not.toHaveBeenCalled();
    await act(async () => {
      alert.mock.calls[0][2]![1].onPress!();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(pc.deleteSongHints).toHaveBeenCalledWith(1);
    expect(stored.deleteSongTranslation).not.toHaveBeenCalled();
    expect(summary(root)).toBe(false);
  });

  it('with only PC English there is no "No translation"', async () => {
    pc.getSongHints.mockResolvedValue(hints);
    const root = await openSheet();
    expect(summary(root)).toBe(true);
    expect(texts(root)).not.toContain('No translation');
  });
});

describe('Songs: Find translations for all', () => {
  const three = () => [song({ id: 1, lrclibId: 11 }), song({ id: 2, lrclibId: 12, title: 'Two' }), song({ id: 3, lrclibId: 13, title: 'Three' })];
  const flushTimers = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  afterEach(() => jest.useRealTimers());

  it('is hidden when every song has a translation', async () => {
    songs.listSongs.mockResolvedValue(three());
    stored.songsWithTranslation.mockResolvedValue(new Set([1, 2, 3]));
    const root = await mount();
    expect(all(root, (n) => String(n.props.accessibilityLabel ?? '').startsWith('Find translations'))).toHaveLength(0);
  });

  it('goes song by song with 3 s between them and shows 1 / 3, 2 / 3, 3 / 3', async () => {
    songs.listSongs.mockResolvedValue(three());
    const root = await mount();
    expect(button(root, 'Find translations, 3 songs')).toBeDefined();
    jest.useFakeTimers();
    translation.fetchTranslationForSong.mockResolvedValue(ok(5, 5));
    await act(async () => {
      button(root, 'Find translations, 3 songs').props.onClick(CLICK);
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(translation.fetchTranslationForSong.mock.calls).toEqual([[1]]);
    expect(button(root, 'Stop, 1 / 3')).toBeDefined();
    await flushTimers(2900);
    expect(translation.fetchTranslationForSong).toHaveBeenCalledTimes(1);
    await flushTimers(200);
    expect(translation.fetchTranslationForSong.mock.calls).toEqual([[1], [2]]);
    expect(button(root, 'Stop, 2 / 3')).toBeDefined();
    await flushTimers(3000);
    expect(translation.fetchTranslationForSong.mock.calls).toEqual([[1], [2], [3]]);
    await flushTimers(10);
    expect(all(root, (n) => String(n.props.accessibilityLabel ?? '').startsWith('Stop'))).toHaveLength(0);
  });

  it('stops when LyricsTranslate is busy, keeps what was done, and says so in amber', async () => {
    songs.listSongs.mockResolvedValue(three());
    const root = await mount();
    jest.useFakeTimers();
    translation.fetchTranslationForSong.mockResolvedValueOnce(ok(5, 5)).mockResolvedValueOnce({ status: 'bad-response' });
    await act(async () => {
      button(root, 'Find translations, 3 songs').props.onClick(CLICK);
      await jest.advanceTimersByTimeAsync(0);
    });
    await flushTimers(3000);
    await flushTimers(10000);
    expect(translation.fetchTranslationForSong).toHaveBeenCalledTimes(2); // the third song was not tried
    const note = all(root, (n) => n.props.accessibilityLiveRegion === 'polite' && texts(n).includes('LyricsTranslate is busy — try again later'))[0];
    expect(note).toBeDefined();
    expect(JSON.stringify(note.props.style)).toMatch(AMBER);
    expect(button(root, 'Find translations, 3 songs')).toBeDefined(); // the button is back
  });

  it('Stop ends the loop after the song it is on', async () => {
    songs.listSongs.mockResolvedValue(three());
    const root = await mount();
    jest.useFakeTimers();
    translation.fetchTranslationForSong.mockResolvedValue(ok(5, 5));
    await act(async () => {
      button(root, 'Find translations, 3 songs').props.onClick(CLICK);
      await jest.advanceTimersByTimeAsync(0);
    });
    await act(async () => button(root, 'Stop, 1 / 3').props.onClick(CLICK));
    await flushTimers(10000);
    expect(translation.fetchTranslationForSong).toHaveBeenCalledTimes(1);
  });
});

describe('Songs: Add albums', () => {
  const starter: StarterList = {
    version: 1,
    albums: [
      {
        title: 'Invented Album One',
        year: 2021,
        tracks: [
          { n: 1, artist: 'TWICE', title: 'Alpha', lrclibId: 101, synced: true, durationSec: 200, videoId: 'aaaaaaaaaaa', videoKind: 'mv', videoDurationSec: 0, ltPath: null, ltEnglish: 1, cclPostId: null, alsoOn: [], note: '' },
          { n: 2, artist: 'TWICE', title: 'Beta', lrclibId: 102, synced: true, durationSec: 200, videoId: null, videoKind: null, videoDurationSec: 0, ltPath: null, ltEnglish: 0, cclPostId: null, alsoOn: [], note: '' },
          { n: 3, artist: 'TWICE', title: 'Gamma', lrclibId: null, synced: false, durationSec: 0, videoId: null, videoKind: null, videoDurationSec: 0, ltPath: null, ltEnglish: 0, cclPostId: null, alsoOn: [], note: '' },
        ],
      },
      {
        title: 'Invented Album Two',
        year: 2022,
        tracks: [
          { n: 1, artist: 'TWICE', title: 'Delta', lrclibId: 201, synced: true, durationSec: 200, videoId: null, videoKind: null, videoDurationSec: 0, ltPath: null, ltEnglish: 0, cclPostId: null, alsoOn: [], note: '' },
          { n: 2, artist: 'TWICE', title: 'Epsilon', lrclibId: 202, synced: true, durationSec: 200, videoId: null, videoKind: null, videoDurationSec: 0, ltPath: null, ltEnglish: 0, cclPostId: null, alsoOn: [], note: '' },
        ],
      },
    ],
  };
  let db: Song[];
  let calls: string[];
  const flushTimers = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  beforeEach(() => {
    db = [song({ id: 9, lrclibId: 202, title: 'Epsilon' })]; // Epsilon is added already
    calls = [];
    starterModule.loadStarter.mockReturnValue(starter);
    songs.listSongs.mockImplementation(async () => [...db]);
    imports.importSong.mockImplementation(async (lrclibId: number) => {
      calls.push(`import:${lrclibId}`);
      if (lrclibId === 102) throw new imports.SongImportError();
      const id = 100 + lrclibId;
      db.push(song({ id, lrclibId, title: `Song ${lrclibId}` }));
      return id;
    });
    songs.setSongVideo.mockImplementation(async (id: number, video: string | null) => {
      calls.push(`video:${id}:${video}`);
    });
    translation.fetchTranslationForSong.mockImplementation(async (id: number) => {
      calls.push(`translate:${id}`);
      return ok(5, 5);
    });
  });
  afterEach(() => jest.useRealTimers());

  it('offers the tracks not added yet and opens a sheet with albums, Added and No lyrics', async () => {
    const root = await mount();
    expect(button(root, 'Add albums, 3 not added')).toBeDefined();
    await press(root, 'Add albums, 3 not added');
    const strings = texts(root);
    expect(strings).toEqual(expect.arrayContaining(['Invented Album One', 'Invented Album Two', 'Alpha', 'Delta', 'Added', 'No lyrics', 'Add 3 songs']));
    expect(strings).toContain('TWICE · 2021 · 3 tracks · 2 new');
    expect(strings).toContain('TWICE · 2022 · 2 tracks · 1 new');
    expect(checkbox(root, 'Invented Album One, 3 tracks').props.accessibilityState.checked).toBe(true);
    // the greyed titles are Epsilon (Added) and Gamma (No lyrics): the secondary text colour, not a faded row
    const colourOf = (title: string) => JSON.stringify(all(root, (n) => n.type === 'Text' && texts(n).join('') === title).map((n) => n.props.style));
    const grey = ['Alpha', 'Delta', 'Epsilon', 'Gamma'].filter((t) => /#(6F685E|A39A8D)/i.test(colourOf(t)));
    expect(grey).toEqual(['Epsilon', 'Gamma']);
    // and each row says why, so the colour is not the only cue
    const rowOf = (title: string) => all(root, (n) => texts(n).join(' ').startsWith(`${title} `)).map((n) => texts(n).join(' '));
    expect(rowOf('Epsilon')).toContain('Epsilon Added');
    expect(rowOf('Gamma')).toContain('Gamma No lyrics');
    await act(async () => checkbox(root, 'Invented Album Two, 2 tracks').props.onClick(CLICK));
    expect(texts(root)).toContain('Add 2 songs');
    expect(checkbox(root, 'Invented Album Two, 2 tracks').props.accessibilityState.checked).toBe(false);
  });

  it('is hidden when everything is added or has no lyrics', async () => {
    db = [101, 102, 201, 202].map((lrclibId, n) => song({ id: n + 1, lrclibId }));
    const root = await mount();
    expect(all(root, (n) => String(n.props.accessibilityLabel ?? '').startsWith('Add albums'))).toHaveLength(0);
  });

  it('Add N songs runs import, video, translation per song in order and reports what had no lyrics', async () => {
    const root = await mount();
    await press(root, 'Add albums, 3 not added');
    jest.useFakeTimers();
    await act(async () => {
      button(root, 'Add 3 songs').props.onClick(CLICK);
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(calls).toEqual(['import:101', 'video:201:aaaaaaaaaaa', 'translate:201']);
    expect(texts(root)).toContain('Adding 1 / 3 · Alpha');
    await flushTimers(600); // Beta has no lyrics: nothing more for it
    expect(calls.slice(3)).toEqual(['import:102']);
    await flushTimers(600);
    expect(calls.slice(4)).toEqual(['import:201']); // Delta: no video, translation waits for the 3 s gap
    await flushTimers(3100);
    expect(calls.slice(5)).toEqual(['translate:301']);
    await flushTimers(10);
    expect(texts(root)).toEqual(expect.arrayContaining(['Added 2 songs · 2 with a translation', '1 song had no lyrics', 'Done']));
    // the screen read its list again: the added songs have an EN tag source and the sheet greys them
    expect(texts(root).filter((t) => t === 'Added')).toHaveLength(3);
    expect(all(root, (n) => String(n.props.accessibilityLabel ?? '').startsWith('Add albums'))).toHaveLength(1);
  });

  it('Cancel stops after the song it is on; a second run adds only what is left', async () => {
    const root = await mount();
    await press(root, 'Add albums, 3 not added');
    jest.useFakeTimers();
    await act(async () => {
      button(root, 'Add 3 songs').props.onClick(CLICK);
      await jest.advanceTimersByTimeAsync(0);
    });
    await act(async () => button(root, 'Cancel').props.onClick(CLICK));
    await flushTimers(10000);
    expect(calls).toEqual(['import:101', 'video:201:aaaaaaaaaaa', 'translate:201']);
    expect(texts(root)).toEqual(expect.arrayContaining(['Added 1 song · 1 with a translation', 'Stopped']));
    expect(button(root, 'Add 2 songs')).toBeDefined();
    calls.length = 0;
    await act(async () => {
      button(root, 'Add 2 songs').props.onClick(CLICK);
      await jest.advanceTimersByTimeAsync(0);
    });
    await flushTimers(10000);
    expect(calls.filter((c) => c.startsWith('import:'))).toEqual(['import:102', 'import:201']);
  });

  it('stops asking for translations when LyricsTranslate is busy, but still adds the songs', async () => {
    translation.fetchTranslationForSong.mockResolvedValue({ status: 'bad-response' });
    const root = await mount();
    await press(root, 'Add albums, 3 not added');
    jest.useFakeTimers();
    await act(async () => {
      button(root, 'Add 3 songs').props.onClick(CLICK);
      await jest.advanceTimersByTimeAsync(0);
    });
    await flushTimers(20000);
    expect(translation.fetchTranslationForSong).toHaveBeenCalledTimes(1);
    expect(calls.filter((c) => c.startsWith('import:'))).toEqual(['import:101', 'import:102', 'import:201']);
    expect(texts(root)).toEqual(expect.arrayContaining(['Added 2 songs', 'LyricsTranslate is busy — try again later']));
  });
});
