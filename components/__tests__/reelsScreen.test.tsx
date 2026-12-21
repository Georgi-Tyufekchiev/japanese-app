import { act } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FlatList } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import { ReelsScreen } from '@/components/songs/reels/ReelsScreen';
import type { ReelSong } from '@/services/db/songImport';
import { Colors } from '@/constants/theme';
import type { FeedCard, FeedLine, QuizCard, SongPiece } from '@/utils/reelsFeed';
import { pieceChars, reelClip } from '@/utils/reelsPlay';
import { startSession } from '@/utils/reelsSession';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@/utils/speech', () => ({ speakJapanese: jest.fn(() => Promise.resolve()), stopSpeaking: jest.fn(() => Promise.resolve()), speakableReading: (s: string) => s }));
jest.mock('@/services/db/songImport', () => ({ loadReelSong: jest.fn() }));
jest.mock('@/services/db/songs', () => ({
  listSongs: jest.fn(),
  getMeets: jest.fn(),
  bumpMeet: jest.fn(),
  saveSongWord: jest.fn(),
  undoSongWord: jest.fn(),
  setSongOffset: jest.fn(),
}));
jest.mock('@/services/db/myWords', () => ({ myWordIdsAmong: jest.fn(), removeMyWord: jest.fn(), addMyWords: jest.fn() }));
jest.mock('@/services/db/wordStates', () => ({ getWordKnowledge: jest.fn(), setWordKnown: jest.fn() }));
jest.mock('@/services/db/deviceState', () => ({ getReelsFurigana: jest.fn(), setReelsFurigana: jest.fn() }));

const Haptics = jest.requireMock('expo-haptics') as { impactAsync: jest.Mock; notificationAsync: jest.Mock };
const myWords = jest.requireMock('@/services/db/myWords') as Record<'myWordIdsAmong' | 'removeMyWord' | 'addMyWords', jest.Mock>;
const songImport = jest.requireMock('@/services/db/songImport') as { loadReelSong: jest.Mock };
const songs = jest.requireMock('@/services/db/songs') as Record<'listSongs' | 'getMeets' | 'bumpMeet' | 'saveSongWord' | 'undoSongWord' | 'setSongOffset', jest.Mock>;
const wordStates = jest.requireMock('@/services/db/wordStates') as Record<'getWordKnowledge' | 'setWordKnown', jest.Mock>;
const deviceState = jest.requireMock('@/services/db/deviceState') as Record<'getReelsFurigana' | 'setReelsFurigana', jest.Mock>;
const speech = jest.requireMock('@/utils/speech') as { speakJapanese: jest.Mock };
const injectJavaScript = (globalThis as unknown as { __webViewInject: jest.Mock }).__webViewInject;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CLICK = { stopPropagation: () => undefined, nativeEvent: {} };
const VIDEO = 'dQw4w9WgXcQ';
const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

// Invented lines. Word 1 is new, word 2 is saved, word 3 is known.
const piece = (id: number, surface: string, gloss: string): SongPiece => ({
  surface,
  reading: null,
  kind: 'word',
  wordId: id,
  gloss,
  furigana: [{ text: surface, reading: null }],
});
const lines: FeedLine[] = [
  { i: 0, tMs: 10_000, text: 'ほし ひかり うた', jp: true, repeat: 1, firstIndex: 0, pieces: [piece(1, 'ほし', 'star; (a gloss)'), piece(2, 'ひかり', 'light'), piece(3, 'うた', 'song')] },
  { i: 1, tMs: 15_000, text: 'そら', jp: true, repeat: 1, firstIndex: 1, pieces: [piece(4, 'そら', 'sky')] },
  { i: 2, tMs: 20_000, text: 'つき', jp: true, repeat: 1, firstIndex: 2, pieces: [piece(5, 'つき', 'moon')] },
];
const reelSong = (videoId: string | null): ReelSong => ({
  slug: '1',
  songId: 1,
  artist: 'Invented',
  title: 'Invented - Night',
  durationSec: 30,
  synced: true,
  videoId,
  offsetMs: null,
  listId: null,
  lines,
});

function all(root: { container: TestInstance }, pred: (n: TestInstance) => boolean) {
  return root.container.queryAll(pred, { includeSelf: true });
}
function texts(root: { container: TestInstance }): string[] {
  const out: string[] = [];
  const walk = (n: TestInstance | string) => {
    if (typeof n === 'string') out.push(n);
    else n.children.forEach(walk);
  };
  walk(root.container);
  return out;
}
const button = (root: { container: TestInstance }, label: string) => {
  const found = all(root, (n) => n.props.accessibilityRole === 'button' && (n.props.accessibilityLabel === label || texts({ container: n }).includes(label)));
  if (found.length === 0) throw new Error(`no button ${label}`);
  return found[0];
};
const press = (root: { container: TestInstance }, label: string) => act(async () => button(root, label).props.onClick(CLICK));
/** A word of the first line, found by its label ("ほし, star"). */
const word = (root: { container: TestInstance }, label: string) => button(root, label);
const flush = () => act(async () => undefined);
/** Lets timers run inside act: the list's batching, and a tapped word's measure (it gives up after 200 ms in a test). */
const wait = (ms: number) => act(async () => new Promise<void>((resolve) => setTimeout(resolve, ms)));

const roots: { unmount: () => void }[] = [];

const tree = (props: { songId?: number; onBack?: () => void; focused?: boolean }) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <ReelsScreen songId={props.songId} focused={props.focused ?? true} onBack={props.onBack ?? (() => undefined)} />
  </SafeAreaProvider>
);

async function mount(props: { songId?: number; onBack?: () => void; focused?: boolean } = {}) {
  const root = createRoot();
  roots.push(root);
  await act(async () => {
    root.render(tree(props));
  });
  await wait(60);
  return root;
}

const web = (root: { container: TestInstance }) => all(root, (n) => n.type === 'WebView')[0];
const send = (root: { container: TestInstance }, o: object) => act(async () => web(root).props.onMessage({ nativeEvent: { data: JSON.stringify(o) } }));
const sent = () => injectJavaScript.mock.calls.map((c) => String(c[0]));

let now = 1_000_000;
// Leaving the screen stops its timers (the toast, the flights).
afterEach(async () => {
  await act(async () => roots.splice(0).forEach((r) => r.unmount()));
});
beforeEach(() => {
  jest.restoreAllMocks();
  // RN's own jest setup mocks this; an earlier test's answer must not stay.
  (jest.requireActual('react-native') as typeof import('react-native')).AccessibilityInfo.isReduceMotionEnabled = jest.fn(() => Promise.resolve(false));
  now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  injectJavaScript.mockClear();
  Object.values(songs).forEach((m) => m.mockReset());
  Object.values(wordStates).forEach((m) => m.mockReset());
  Object.values(myWords).forEach((m) => m.mockReset());
  Object.values(deviceState).forEach((m) => m.mockReset());
  speech.speakJapanese.mockClear();
  Haptics.impactAsync.mockClear();
  Haptics.notificationAsync.mockClear();
  songImport.loadReelSong.mockReset();
  songImport.loadReelSong.mockResolvedValue(reelSong(VIDEO));
  songs.listSongs.mockResolvedValue([{ id: 1 }]);
  songs.getMeets.mockResolvedValue(new Map([[2, 1]]));
  songs.bumpMeet.mockResolvedValue(2);
  songs.setSongOffset.mockResolvedValue(undefined);
  songs.saveSongWord.mockImplementation(async (s: { wordId: number }) => ({ songId: 1, wordId: s.wordId, listId: 7, addedToMyWords: true, addedToList: true, savedLineKey: `k${s.wordId}` }));
  songs.undoSongWord.mockResolvedValue(undefined);
  deviceState.getReelsFurigana.mockResolvedValue(true);
  deviceState.setReelsFurigana.mockResolvedValue(undefined);
  const knowledge = new Map<number, string>([
    [1, 'new'],
    [2, 'learning'],
    [3, 'known'],
    [4, 'new'],
    [5, 'new'],
  ]);
  wordStates.getWordKnowledge.mockImplementation(async () => new Map(knowledge));
  // My words = the words that are being learned (as a learner who saved them in the app)
  myWords.myWordIdsAmong.mockImplementation(async (ids: number[]) => new Set(ids.filter((id) => knowledge.get(id) === 'learning')));
  myWords.removeMyWord.mockImplementation(async (id: number) => {
    knowledge.set(id, 'new');
  });
  myWords.addMyWords.mockImplementation(async (ids: number[]) => {
    for (const id of ids) knowledge.set(id, 'learning');
    return ids.length;
  });
  wordStates.setWordKnown.mockImplementation(async (id: number, known: boolean) => {
    knowledge.set(id, known ? 'known' : 'new');
    return known ? 'known' : 'new';
  });
  songs.saveSongWord.mockImplementation(async (s: { wordId: number }) => {
    knowledge.set(s.wordId, 'learning');
    return { songId: 1, wordId: s.wordId, listId: 7, addedToMyWords: true, addedToList: true, savedLineKey: `k${s.wordId}` };
  });
});

describe('Reels screen', () => {
  it('with no songs says so in one line and goes back to Songs', async () => {
    songs.listSongs.mockResolvedValue([]);
    const back = jest.fn();
    const root = await mount({ onBack: back });
    expect(texts(root)).toContain('No songs yet');
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(0);
    await press(root, 'Back to Songs');
    expect(back).toHaveBeenCalled();
  });

  it('loads one song when it has an id, all of them mixed without', async () => {
    await mount({ songId: 1 });
    expect(songImport.loadReelSong).toHaveBeenCalledWith(1);
    expect(songs.listSongs).not.toHaveBeenCalled();
    songImport.loadReelSong.mockClear();
    await mount();
    expect(songs.listSongs).toHaveBeenCalled();
    expect(songImport.loadReelSong).toHaveBeenCalledWith(1);
  });

  it('shows the line, the song, the status and the labelled rail over one player', async () => {
    const root = await mount({ songId: 1 });
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(1);
    expect(texts(root)).toEqual(expect.arrayContaining(['ほし', 'ひかり', 'うた', 'Invented · Night']));
    for (const label of ['Explain', 'Save all new words', 'Replay', 'Timing', 'Settings']) expect(button(root, label)).toBeDefined();
    expect(button(root, 'Sound on, tap to turn off')).toBeDefined();
    expect(button(root, 'Words')).toBeDefined();
    // 1 new word (ほし) and 1 saved (ひかり): each in its colour, in one text
    expect(texts(root)).toEqual(expect.arrayContaining(['1 new word', ' · ', '1 saved']));
    // the word "ひかり" is saved: the rail's Words badge counts it
    expect(texts(root)).toContain('1');
  });

  it('shows the video thumbnail as the poster and a gradient behind it', async () => {
    const root = await mount({ songId: 1 });
    const images = all(root, (n) => n.type === 'Image');
    expect(images.length).toBeGreaterThan(0);
    expect(images[0].props.source.uri).toBe(`https://i.ytimg.com/vi/${VIDEO}/hqdefault.jpg`);
  });

  it('a song without a video has no player and no thumbnail; Replay speaks the line', async () => {
    songImport.loadReelSong.mockResolvedValue(reelSong(null));
    const root = await mount({ songId: 1 });
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(0);
    expect(all(root, (n) => n.type === 'Image')).toHaveLength(0);
    expect(texts(root)).toContain('ほし');
    await press(root, 'Replay');
    expect(speech.speakJapanese).toHaveBeenCalledWith('ほし ひかり うた');
  });

  it('seeks to the clip and plays when a card settles; the poster leaves when the player plays; the clip ends in a pause and a meet', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    // clip of line 0: 300 ms lead-in before 10 s, 5 s long (to the next line)
    expect(sent()).toEqual(expect.arrayContaining(['window.kp&&window.kp.seek(9.7);true;', 'window.kp&&window.kp.play();true;']));
    const poster = () => all(root, (n) => n.type === 'Image')[0];
    expect(poster()).toBeDefined();

    await send(root, { t: 'state', s: 1 });
    now += 900;
    await send(root, { t: 'time', ms: 10_400 });
    await act(async () => undefined);
    injectJavaScript.mockClear();
    now += 4000;
    await send(root, { t: 'time', ms: 14_800 });
    expect(sent()).toEqual([]);
    now += 400;
    await send(root, { t: 'time', ms: 15_100 });
    expect(sent()).toContain('window.kp&&window.kp.pause();true;');
    await flush();
    // the saved word of the line (2) is met again, once
    expect(songs.bumpMeet).toHaveBeenCalledTimes(1);
    expect(songs.bumpMeet).toHaveBeenCalledWith(2);
    // a second report past the end does nothing more
    now += 300;
    await send(root, { t: 'time', ms: 15_400 });
    expect(songs.bumpMeet).toHaveBeenCalledTimes(1);
  });

  it('a tap on a new word opens a bubble with the gloss, Save, Hear it and I know this', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(230);
    expect(texts(root)).toEqual(expect.arrayContaining(['star; (a gloss)', 'Save', 'Hear it', 'I know this']));
    // a second tap on the same word later closes it
    now += 1000;
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(230);
    expect(texts(root)).not.toContain('Hear it');
  });

  it('Save keeps the clip times, shows Saved ✓ at once, and Undo takes it back', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(230);
    await press(root, 'Save');
    await flush();
    expect(songs.saveSongWord).toHaveBeenCalledWith({ songId: 1, wordId: 1, lineText: 'ほし ひかり うた', startMs: 9700, endMs: 15_000 });
    expect(wordStates.getWordKnowledge.mock.calls.length).toBeGreaterThan(1); // knowledge was read again after the save
    expect(texts(root)).toEqual(expect.arrayContaining(['Saved ✓', 'Undo']));
    await press(root, 'Undo');
    await flush();
    expect(songs.undoSongWord).toHaveBeenCalledWith(expect.objectContaining({ wordId: 1, savedLineKey: 'k1' }));
    expect(texts(root)).toContain('Taken back');
  });

  it('a second tap on the same word within 300 ms saves it and closes the bubble', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(230);
    now += 150;
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(230);
    expect(songs.saveSongWord).toHaveBeenCalledTimes(1);
    expect(texts(root)).not.toContain('Hear it');
    expect(texts(root)).toContain('Undo');
    // the light haptic of a "like"
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
  });

  it('"I know this" marks the word known', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(230);
    await press(root, 'I know this');
    await flush();
    expect(wordStates.setWordKnown).toHaveBeenCalledWith(1, true);
    expect(texts(root)).toContain('Marked known');
  });

  it('a saved word shows Saved ✓ and its pips in the bubble; there is no second Save', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ひかり, light').props.onClick(CLICK));
    await wait(230);
    expect(texts(root)).toContain('Saved ✓');
    expect(texts(root)).not.toContain('Save');
    expect(all(root, (n) => n.props.accessibilityLabel === '1 of 3 meetings').length).toBeGreaterThan(0);
  });

  it('Save all saves every new word of the line and says Saved all; tapping again takes them back', async () => {
    const root = await mount({ songId: 1 });
    await press(root, 'Save all new words');
    await flush();
    expect(songs.saveSongWord).toHaveBeenCalledTimes(1);
    expect(songs.saveSongWord).toHaveBeenCalledWith(expect.objectContaining({ wordId: 1 }));
    expect(texts(root)).toContain('Saved all');
    await press(root, 'Saved all, tap to take back');
    await flush();
    expect(songs.undoSongWord).toHaveBeenCalledTimes(1);
  });

  it('Explain shows a gloss under every word', async () => {
    const root = await mount({ songId: 1 });
    expect(texts(root)).not.toContain('light');
    await press(root, 'Explain');
    expect(texts(root)).toEqual(expect.arrayContaining(['star', 'light', 'song']));
  });

  it('the gear opens Furigana and Back', async () => {
    const back = jest.fn();
    const root = await mount({ songId: 1, onBack: back });
    await press(root, 'Settings');
    expect(texts(root)).toEqual(expect.arrayContaining(['Furigana', 'Back']));
    const [toggle] = all(root, (n) => n.props.accessibilityLabel === 'Furigana' && typeof n.props.onChange === 'function');
    await act(async () => toggle.props.onChange({ nativeEvent: { value: false } }));
    expect(deviceState.setReelsFurigana).toHaveBeenCalledWith(false);
    await press(root, 'Back');
    expect(back).toHaveBeenCalled();
  });

  it('Timing moves the lyrics by half a second and plays the clip again', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    await press(root, 'Timing');
    expect(texts(root)).toContain('0 s');
    injectJavaScript.mockClear();
    await press(root, 'Later by half a second');
    await flush();
    expect(songs.setSongOffset).toHaveBeenCalledWith(1, 500);
    expect(texts(root)).toContain('+0.5 s');
    expect(sent()).toContain('window.kp&&window.kp.seek(10.2);true;');
  });

  it('Sound mutes and unmutes the player', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    await press(root, 'Sound on, tap to turn off');
    expect(sent()).toContain('window.kp&&window.kp.mute();true;');
    await press(root, 'Sound off, tap to turn on');
    expect(sent()).toContain('window.kp&&window.kp.unmute();true;');
  });

  it('Words opens a simple list of the saved words', async () => {
    const root = await mount({ songId: 1 });
    await press(root, 'Words, 1 saved');
    expect(texts(root)).toEqual(expect.arrayContaining(['My words (1)', 'ひかり', 'light']));
  });

  it('the card has VoiceOver actions for the next and the previous line', async () => {
    const root = await mount({ songId: 1 });
    const [card] = all(root, (n) => Array.isArray(n.props.accessibilityActions));
    expect(card.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(expect.arrayContaining(['next', 'previous']));
  });

  it('pauses the video when the app goes to the background', async () => {
    const { AppState } = jest.requireActual('react-native') as typeof import('react-native');
    const listeners: ((s: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
      listeners.push(fn);
      return { remove: () => undefined };
    }) as never);
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    injectJavaScript.mockClear();
    await act(async () => listeners.forEach((fn) => fn('background')));
    expect(sent()).toContain('window.kp&&window.kp.pause();true;');
  });

  it('says the video cannot be embedded and leaves the thumbnail', async () => {
    const root = await mount({ songId: 1 });
    await send(root, { t: 'error', code: 101 });
    expect(texts(root)).toContain('This video cannot be embedded');
  });

  it('leaving the screen (another screen over it) pauses the video', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    injectJavaScript.mockClear();
    await act(async () => root.render(tree({ songId: 1, focused: false })));
    expect(sent()).toContain('window.kp&&window.kp.pause();true;');
  });

  it('a known duration longer than the song by an intro shifts the lyrics and plays the clip again', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    injectJavaScript.mockClear();
    await send(root, { t: 'duration', sec: 42 }); // the song is 30 s: 12 s of intro
    expect(texts(root)).toContain('Timing adjusted +12.0 s. Fix it in Timing');
    expect(sent()).toContain('window.kp&&window.kp.seek(21.7);true;');
  });

  it('a stored offset is used as it is', async () => {
    songImport.loadReelSong.mockResolvedValue({ ...reelSong(VIDEO), offsetMs: 2000 });
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    expect(sent()).toContain('window.kp&&window.kp.seek(11.7);true;');
  });

  it('the thumbnail cover goes when the player plays (and a tap on the card then pauses and resumes it)', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    const cover = () => all(root, (n) => n.props.testID === 'cover' || n.props.testID === 'cover-gone')[0].props.testID;
    expect(cover()).toBe('cover');
    await send(root, { t: 'state', s: 1 });
    now += 900;
    await send(root, { t: 'time', ms: 10_400 });
    await wait(20);
    expect(cover()).toBe('cover-gone');
    // tap the card: pause; tap again: play
    injectJavaScript.mockClear();
    const background = all(root, (n) => n.props.accessibilityRole === undefined && typeof n.props.onClick === 'function' && n.props.importantForAccessibility === 'no')[0];
    await act(async () => background.props.onClick(CLICK));
    expect(sent()).toContain('window.kp&&window.kp.pause();true;');
    expect(all(root, (n) => n.type === 'Play').length).toBeGreaterThan(0);
    await act(async () => background.props.onClick(CLICK));
    expect(sent()).toContain('window.kp&&window.kp.play();true;');
  });

  it('a video the phone holds back does not leave the line dim: after a while it asks for a tap', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    await wait(3300);
    expect(texts(root)).toContain('Tap the card to play');
  }, 10_000);

  it('changing song mid-feed loads the other video at its clip; the same song just seeks', async () => {
    const other: ReelSong = { ...reelSong('9bZkp7q19f0'), slug: '2', songId: 2, title: 'Invented - Dawn', lines: lines.map((l) => ({ ...l, pieces: l.pieces.map((p) => ({ ...p, wordId: (p.wordId ?? 0) + 10 })) })) };
    songs.listSongs.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    songImport.loadReelSong.mockImplementation(async (id: number) => (id === 2 ? other : reelSong(VIDEO)));
    const root = await mount();
    await act(async () => web(root).props.onLoadEnd());
    const list = all(root, (n) => typeof n.props.onMomentumScrollEnd === 'function')[0];
    const first = sent();
    expect(first.some((c) => c.includes('seek('))).toBe(true);
    let loaded: string[] = [];
    for (let k = 1; k < 12 && loaded.length === 0; k++) {
      injectJavaScript.mockClear();
      await act(async () => list.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: 0, y: k * 844 } } }));
      loaded = sent().filter((c) => c.includes('.load('));
      if (loaded.length === 0) expect(sent().some((c) => c.includes('.seek('))).toBe(true); // same video: seek + play only
    }
    // within the first dozen cards the feed reaches the other song, and its video is loaded in place
    expect(loaded.length).toBeGreaterThan(0);
    expect(loaded[0]).toMatch(/9bZkp7q19f0|dQw4w9WgXcQ/);
  });

  it('with Reduce Motion the line does not sweep: every piece stays fully bright', async () => {
    const { AccessibilityInfo } = jest.requireActual('react-native') as typeof import('react-native');
    AccessibilityInfo.isReduceMotionEnabled = jest.fn(() => Promise.resolve(true));
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    const opacityOf = (label: string) => {
      const node = word(root, label);
      let n: TestInstance | null = node.parent;
      while (n) {
        const style = n.props.style;
        const flat = Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity).filter(Boolean)) : style;
        if (flat && typeof flat.opacity === 'number') return flat.opacity;
        n = n.parent;
      }
      return undefined;
    };
    expect(opacityOf('ひかり, light')).toBe(1);
  });

  it('without Reduce Motion the line waits dim until it is sung', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    const node = word(root, 'うた, song');
    let n: TestInstance | null = node.parent;
    let opacity: number | undefined;
    while (n && opacity === undefined) {
      const style = n.props.style;
      const flat = Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity).filter(Boolean)) : style;
      if (flat && typeof flat.opacity === 'number') opacity = flat.opacity;
      n = n.parent;
    }
    expect(opacity).toBeCloseTo(0.7);
  });
});

// ---- R6: quizzes, Remember cards, pips, the Words sheet ----

const R = Colors.dark;
const flat = (n: TestInstance): Record<string, unknown> => {
  const style = n.props.style;
  return Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity).filter(Boolean)) : (style ?? {});
};
const listOf = (root: { container: TestInstance }) => all(root, (n) => typeof n.props.onMomentumScrollEnd === 'function')[0];
const dataOf = (root: { container: TestInstance }) => listOf(root).props.data as FeedCard[];
/** Scrolls the pager to card `k` the way a swipe does: the list is told its size, then the scroll, so it draws the cards around it. */
const scrollTo = async (root: { container: TestInstance }, k: number) => {
  const list = listOf(root);
  const length = list.props.getItemLayout(null, 0).length as number;
  const y = list.props.getItemLayout(null, k).offset as number;
  await act(async () => {
    list.props.onLayout?.({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: length } } });
    list.props.onContentSizeChange?.(390, length * dataOf(root).length);
  });
  await act(async () => {
    list.props.onScroll?.({ nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 390, height: length * dataOf(root).length }, layoutMeasurement: { width: 390, height: length }, velocity: { x: 0, y: 0 } } });
    list.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: 0, y } } });
  });
  await wait(150);
};
const choicesOf = (root: { container: TestInstance }) => {
  const group = all(root, (n) => n.props.accessibilityLabel === 'Choices')[0];
  return all({ container: group }, (n) => n.props.accessibilityRole === 'button');
};
const choiceNamed = (root: { container: TestInstance }, label: string) => choicesOf(root).find((n) => n.props.accessibilityLabel === label) as TestInstance;
const hasButton = (root: { container: TestInstance }, label: string) => all(root, (n) => n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === label).length > 0;
const gloss = (g: string | null) => String(g ?? '').split(/[;,(]/)[0].trim();

/** The feed the screen starts with, made the same way (the clock is fixed, so the seed is). */
const feedOf = (song: ReelSong, knowledge: Map<number, string>, video: boolean) =>
  startSession([song], { knowledge: knowledge as never, video: video ? [song.slug] : [], savedFrom: {} }, 1_000_000).cards;

/** Twenty invented lines; each word is in two lines (a Remember card can come back in another line), so every card type can come. */
const bigLines: FeedLine[] = Array.from({ length: 20 }, (_, i) => ({
  i,
  tMs: 10_000 + i * 5000,
  text: `ことば${i}`,
  jp: true,
  repeat: 1,
  firstIndex: i,
  pieces: [piece(100 + i, `かたち${100 + i}`, `form ${100 + i}`), piece(100 + ((i + 1) % 20), `かたち${100 + ((i + 1) % 20)}`, `form ${100 + ((i + 1) % 20)}`)],
}));
const bigSong = (videoId: string | null): ReelSong => ({ ...reelSong(videoId), durationSec: 200, lines: bigLines });
const setKnowledge = (entries: [number, string][]) => {
  const map = new Map(entries);
  wordStates.getWordKnowledge.mockImplementation(async () => new Map(map));
  myWords.myWordIdsAmong.mockImplementation(async (ids: number[]) => new Set(ids.filter((id) => map.get(id) === 'learning')));
  return map;
};
const bigIds = bigLines.flatMap((l) => l.pieces.map((p) => p.wordId as number));

describe('Reels quiz cards', () => {
  /** The big song on screen with its first quiz card (the feed is the same one the screen makes). */
  async function onQuiz(videoId: string | null, entries: [number, string][] = [], reduceMotion = false) {
    if (reduceMotion) {
      const { AccessibilityInfo } = jest.requireActual('react-native') as typeof import('react-native');
      AccessibilityInfo.isReduceMotionEnabled = jest.fn(() => Promise.resolve(true));
    }
    const knowledge = setKnowledge(entries);
    const song = bigSong(videoId);
    songImport.loadReelSong.mockResolvedValue(song);
    const cards = feedOf(song, knowledge, !!videoId);
    const at = cards.findIndex((c) => c.type === 'quiz');
    const card = cards[at] as QuizCard;
    return { song, cards, at, card, mountRoot: () => mount({ songId: 1 }) };
  }
  const wrongOnes = (card: QuizCard, label: (p: SongPiece) => string) => card.choices.filter((c) => label(c) !== label(card.answerPiece));
  const surface = (p: SongPiece) => p.surface;

  it('a hearing quiz has the blank, three choices and only Replay, Timing and Sound on the rail', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO);
    expect(at).toBe(4);
    expect(card.kind).toBe('hear');
    const root = await mountRoot();
    await scrollTo(root, at);
    expect(texts(root)).toContain('Which word did you hear?');
    expect(choicesOf(root)).toHaveLength(3);
    expect(choiceNamed(root, card.answerPiece.surface)).toBeDefined();
    for (const label of ['Replay', 'Timing', 'Sound on, tap to turn off']) expect(hasButton(root, label)).toBe(true);
    for (const label of ['Explain', 'Save all new words', 'Words']) expect(hasButton(root, label)).toBe(false);
    expect(all(root, (n) => String(n.props.accessibilityLabel ?? '').startsWith('Words')).length).toBe(0);
    // the line stands behind a blank: the answer is not in the spoken label until it is answered
    const spoken = all(root, (n) => String(n.props.accessibilityLabel ?? '').startsWith('Which word did you hear?'))[0];
    expect(spoken.props.accessibilityLabel).toContain('blank');
    expect(spoken.props.accessibilityLabel).not.toContain(card.answerPiece.surface);
    // each choice is a dark pill at least 56 tall
    for (const choice of choicesOf(root)) expect(flat(choice).minHeight).toBeGreaterThanOrEqual(56);
  });

  it('a right pick is sage with the gloss under the line, a success haptic and a Next button; no pip for a word that is not saved', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO);
    const root = await mountRoot();
    await scrollTo(root, at);
    expect(hasButton(root, 'Next')).toBe(false);
    await act(async () => choiceNamed(root, card.answerPiece.surface).props.onClick(CLICK));
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    expect(flat(choiceNamed(root, card.answerPiece.surface)).backgroundColor).toBe(R.sageFill);
    expect(texts(root)).toContain(gloss(card.answerPiece.gloss));
    expect(hasButton(root, 'Next')).toBe(true);
    await flush();
    expect(songs.bumpMeet).not.toHaveBeenCalled();
    // one answer: a second pick does nothing
    Haptics.notificationAsync.mockClear();
    await act(async () => choiceNamed(root, wrongOnes(card, surface)[0].surface).props.onClick(CLICK));
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it('a wrong pick is vermilion, the right one sage, then Next; no timer, no pip, and the clip plays again', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO);
    const root = await mountRoot();
    await act(async () => web(root).props.onLoadEnd());
    await scrollTo(root, at);
    const wrong = wrongOnes(card, surface);
    injectJavaScript.mockClear();
    await act(async () => choiceNamed(root, wrong[0].surface).props.onClick(CLICK));
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('warning');
    expect(flat(choiceNamed(root, wrong[0].surface)).backgroundColor).toBe(R.vermilionFill);
    expect(flat(choiceNamed(root, card.answerPiece.surface)).backgroundColor).toBe(R.sageFill);
    expect(flat(choiceNamed(root, wrong[1].surface)).opacity).toBe(0.5);
    expect(hasButton(root, 'Next')).toBe(true);
    expect(sent().some((c) => c.includes('.seek('))).toBe(true); // the line again, so the answer is heard
    await flush();
    expect(songs.bumpMeet).not.toHaveBeenCalled();
    // nothing moves on its own
    await wait(300);
    expect(hasButton(root, 'Next')).toBe(true);
    // Next goes to the next card
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    await press(root, 'Next');
    expect(scroll).toHaveBeenCalledWith({ index: at + 1, animated: true });
  });

  it('vermilion is only on a wrong quiz pick: a right pick has none', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO);
    const root = await mountRoot();
    await scrollTo(root, at);
    await act(async () => choiceNamed(root, card.answerPiece.surface).props.onClick(CLICK));
    const colours = choicesOf(root).flatMap((n) => [flat(n).backgroundColor, flat(n).borderColor]);
    expect(colours).not.toContain(R.vermilionFill);
    expect(colours).not.toContain(R.vermilionText);
  });

  it('a right answer on a saved word fills one pip, pulses when the third fills, and the clip end does not count it again', async () => {
    const { song, card, at, mountRoot } = await onQuiz(VIDEO, bigIds.map((id) => [id, 'learning']));
    const id = card.answerPiece.wordId as number;
    songs.getMeets.mockResolvedValue(new Map([[id, 2]]));
    const root = await mountRoot();
    await act(async () => web(root).props.onLoadEnd());
    await scrollTo(root, at);
    await act(async () => choiceNamed(root, card.answerPiece.surface).props.onClick(CLICK));
    await flush();
    expect(songs.bumpMeet).toHaveBeenCalledTimes(1);
    expect(songs.bumpMeet).toHaveBeenCalledWith(id);
    const pips = all(root, (n) => n.props.accessibilityLabel === '3 of 3 meetings');
    expect(pips.length).toBeGreaterThan(0);
    expect(flat(pips[0]).shadowOpacity).toBe(0.9); // the pulse
    // the clip played to its end on the same card: no second pip
    const clip = reelClip(song.lines, card.line.i, 0, pieceChars(card.line.pieces));
    expect(clip).not.toBeNull();
    await send(root, { t: 'state', s: 1 });
    now += 900;
    await send(root, { t: 'time', ms: (clip?.startMs ?? 0) + 400 });
    now += 400;
    await send(root, { t: 'time', ms: (clip?.endMs ?? 0) + 100 });
    await flush();
    expect(songs.bumpMeet).toHaveBeenCalledTimes(1);
  });

  it('under Reduce Motion the full pips do not pulse', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO, bigIds.map((id) => [id, 'learning']), true);
    songs.getMeets.mockResolvedValue(new Map([[card.answerPiece.wordId as number, 2]]));
    const root = await mountRoot();
    await scrollTo(root, at);
    await act(async () => choiceNamed(root, card.answerPiece.surface).props.onClick(CLICK));
    await flush();
    const pips = all(root, (n) => n.props.accessibilityLabel === '3 of 3 meetings');
    expect(pips.length).toBeGreaterThan(0);
    expect(flat(pips[0]).shadowOpacity).toBeUndefined();
  });

  it('a song without a video has meaning quizzes only: the word highlighted and three glosses', async () => {
    const { cards, card, at, mountRoot } = await onQuiz(null);
    const root = await mountRoot();
    const quizzes = dataOf(root).filter((c): c is QuizCard => c.type === 'quiz');
    expect(quizzes.length).toBeGreaterThan(0);
    expect(quizzes.every((c) => c.kind === 'meaning')).toBe(true);
    expect(cards[at]).toBe(card);
    await scrollTo(root, at);
    expect(texts(root)).toContain('What does this mean?');
    expect(texts(root)).not.toContain('Which word did you hear?');
    expect(choicesOf(root).map((n) => n.props.accessibilityLabel).sort()).toEqual(card.choices.map((c) => gloss(c.gloss)).sort());
    await act(async () => choiceNamed(root, gloss(card.answerPiece.gloss)).props.onClick(CLICK));
    expect(flat(choiceNamed(root, gloss(card.answerPiece.gloss))).backgroundColor).toBe(R.sageFill);
    expect(hasButton(root, 'Next')).toBe(true);
  });

  it('a quiz with fewer than three distinct choices comes as a plain line', async () => {
    // two words in the whole song: no quiz can have three choices
    songImport.loadReelSong.mockResolvedValue({ ...reelSong(VIDEO), lines: [lines[0]].map((l) => ({ ...l, pieces: l.pieces.slice(0, 2) })) });
    const root = await mount({ songId: 1 });
    const cards = dataOf(root);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((c) => c.type === 'line')).toBe(true);
  });

  it('every card type comes where the feed puts it: a quiz every 5th card, saved lines every 3rd, Remember every 7th', async () => {
    const knowledge = setKnowledge(bigIds.map((id) => [id, 'learning']));
    songImport.loadReelSong.mockResolvedValue(bigSong(VIDEO));
    const root = await mount({ songId: 1 });
    const cards = dataOf(root);
    const expected = feedOf(bigSong(VIDEO), knowledge, true);
    expect(cards.slice(0, 30).map((c) => c.type)).toEqual(expected.slice(0, 30).map((c) => c.type));
    expect(cards[4].type).toBe('quiz');
    expect(cards[6].type).toBe('remember');
    expect(cards.slice(0, 20).some((c) => c.type === 'line' && c.why === 'saved')).toBe(true);
  });
});

describe('Reels Remember cards', () => {
  const rememberAt = 6;
  async function onRemember() {
    setKnowledge(bigIds.map((id) => [id, 'learning']));
    songImport.loadReelSong.mockResolvedValue(bigSong(VIDEO));
    const root = await mount({ songId: 1 });
    await scrollTo(root, rememberAt);
    return root;
  }

  it('a saved word comes back as "Remember this word?" with its line; tap reveals the meaning', async () => {
    const root = await onRemember();
    const card = dataOf(root)[rememberAt];
    expect(card.type).toBe('remember');
    if (card.type !== 'remember') return;
    expect(texts(root)).toContain('Remember this word?');
    expect(texts(root)).not.toContain(gloss(card.answerPiece.gloss));
    expect(hasButton(root, 'Got it')).toBe(false);
    await press(root, 'Show meaning');
    expect(texts(root)).toContain(gloss(card.answerPiece.gloss));
    expect(hasButton(root, 'Got it')).toBe(true);
    expect(hasButton(root, 'Not yet')).toBe(true);
    expect(hasButton(root, 'Show meaning')).toBe(false);
  });

  it('Got it moves on and brings nothing back', async () => {
    const root = await onRemember();
    await press(root, 'Show meaning');
    const before = dataOf(root).length;
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    await press(root, 'Got it');
    expect(dataOf(root)).toHaveLength(before);
    expect(scroll).toHaveBeenCalledWith({ index: rememberAt + 1, animated: true });
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
  });

  it('Not yet brings the word back as another Remember card five cards on, and answering twice does not add two', async () => {
    const root = await onRemember();
    const card = dataOf(root)[rememberAt];
    await press(root, 'Show meaning');
    const before = dataOf(root).length;
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    await press(root, 'Not yet');
    const after = dataOf(root);
    expect(after).toHaveLength(before + 1);
    const again = after[rememberAt + 5];
    expect(again.type).toBe('remember');
    if (card.type === 'remember' && again.type === 'remember') expect(again.answerPiece.wordId).toBe(card.answerPiece.wordId);
    expect(scroll).toHaveBeenCalledWith({ index: rememberAt + 1, animated: true });
    expect(hasButton(root, 'Not yet')).toBe(false); // answered: the buttons are gone
  });
});

describe('Reels Words sheet', () => {
  it('lists My words in the songs with furigana, the meaning, the song, the pips, play and remove; the badge matches', async () => {
    const root = await mount({ songId: 1 });
    await press(root, 'Words, 1 saved');
    expect(texts(root)).toEqual(expect.arrayContaining(['My words (1)', 'ひかり', 'light', 'Night']));
    expect(all(root, (n) => n.props.accessibilityLabel === '1 of 3 meetings').length).toBe(1);
    expect(hasButton(root, 'Play the line of ひかり')).toBe(true);
    expect(hasButton(root, 'Remove ひかり from My words')).toBe(true);
  });

  it('a word that only has a flashcard is not in the list, and not in the badge', async () => {
    myWords.myWordIdsAmong.mockResolvedValue(new Set());
    const root = await mount({ songId: 1 });
    await press(root, 'Words');
    expect(texts(root)).toContain('My words (0)');
    expect(texts(root)).toContain('Nothing saved yet. Tap a word in a line.');
  });

  it('remove takes the word out of My words with a 4 s Undo that puts it back', async () => {
    const root = await mount({ songId: 1 });
    await press(root, 'Words, 1 saved');
    await press(root, 'Remove ひかり from My words');
    await flush();
    expect(myWords.removeMyWord).toHaveBeenCalledWith(2);
    expect(texts(root)).toEqual(expect.arrayContaining(['Removed', 'Undo', 'My words (0)']));
    await press(root, 'Undo');
    await flush();
    expect(myWords.addMyWords).toHaveBeenCalledWith([2]);
    expect(texts(root)).toContain('My words (1)');
    expect(texts(root)).toContain('Taken back');
  });

  it('play puts the word\'s line next in the feed and goes to it', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    const before = dataOf(root).length;
    await press(root, 'Words, 1 saved');
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    injectJavaScript.mockClear();
    await press(root, 'Play the line of ひかり');
    await flush();
    expect(texts(root)).not.toContain('My words (1)'); // the sheet closed
    const cards = dataOf(root);
    expect(cards).toHaveLength(before + 1);
    expect(cards[1]).toMatchObject({ type: 'line', key: '1:0' });
    expect(scroll).toHaveBeenCalledWith({ index: 1, animated: true });
  });
});

describe('Reels timing and insets', () => {
  it('pauses right at the clip end from a timer, not at the next report', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    await send(root, { t: 'state', s: 1 });
    now += 900;
    await send(root, { t: 'time', ms: 10_400 });
    injectJavaScript.mockClear();
    now += 4300;
    await send(root, { t: 'time', ms: 14_800 }); // the clip ends at 15 000: 200 ms to go, no further report
    expect(sent()).not.toContain('window.kp&&window.kp.pause();true;');
    await wait(260);
    expect(sent()).toContain('window.kp&&window.kp.pause();true;');
    await flush();
    expect(songs.bumpMeet).toHaveBeenCalledWith(2); // the meet came with it
  });

  it('a stored offset of exactly 0 is used, not replaced by the video length', async () => {
    songImport.loadReelSong.mockResolvedValue({ ...reelSong(VIDEO), offsetMs: 0 });
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    injectJavaScript.mockClear();
    await send(root, { t: 'duration', sec: 42 }); // 12 s longer than the song, but the learner's 0 stands
    expect(texts(root)).not.toContain('Timing adjusted +12.0 s. Fix it in Timing');
    expect(sent().some((c) => c.includes('.seek('))).toBe(false);
  });

  it('the gear, the rail and the toast clear the status bar and the home indicator', async () => {
    const root = await mount({ songId: 1 });
    expect(flat(button(root, 'Settings')).top).toBe(METRICS.insets.top + 8);
    const rail = all(root, (n) => flat(n).position === 'absolute' && flat(n).bottom === METRICS.insets.bottom + 76)[0];
    expect(rail).toBeDefined();
    await press(root, 'Sound on, tap to turn off');
    const toast = all(root, (n) => n.props.accessibilityLiveRegion === 'polite')[0];
    expect(flat(toast).top).toBe(METRICS.insets.top + 12);
  });
});
