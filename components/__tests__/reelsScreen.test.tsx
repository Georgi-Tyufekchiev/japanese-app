import { act } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createRoot, type TestInstance } from 'test-renderer';

import { ReelsScreen } from '@/components/songs/reels/ReelsScreen';
import type { ReelSong } from '@/services/db/songImport';
import type { FeedLine, SongPiece } from '@/utils/reelsFeed';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(() => Promise.resolve()), ImpactFeedbackStyle: { Light: 'light' } }));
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
jest.mock('@/services/db/wordStates', () => ({ getWordKnowledge: jest.fn(), setWordKnown: jest.fn() }));
jest.mock('@/services/db/deviceState', () => ({ getReelsFurigana: jest.fn(), setReelsFurigana: jest.fn() }));

const Haptics = jest.requireMock('expo-haptics') as { impactAsync: jest.Mock };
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
  offsetMs: 0,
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
  Object.values(deviceState).forEach((m) => m.mockReset());
  speech.speakJapanese.mockClear();
  Haptics.impactAsync.mockClear();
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
