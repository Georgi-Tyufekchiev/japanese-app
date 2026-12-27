import { act } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Dimensions } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import { ReelsScreen } from '@/components/songs/reels/ReelsScreen';
import { loadBoot } from '@/components/songs/reels/reelsBoot';
import * as connection from '@/services/db/connection';
import type { ReelSong } from '@/services/db/songImport';
import type { SongTranslation } from '@/services/db/songTranslations';
import * as songTranslation from '@/services/songTranslation';
import { Colors } from '@/constants/theme';
import * as lineBreakdownModule from '@/utils/lineBreakdown';
import type { FeedCard, FeedLine, QuizCard, SongPiece } from '@/utils/reelsFeed';
import { pieceChars, reelClip } from '@/utils/reelsPlay';
import { answerQuiz, FRESH_UI, isRightChoice } from '@/utils/reelsQuiz';
import { phraseTranslation } from '@/utils/reelsPhrases';
import { startSession } from '@/utils/reelsSession';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@/utils/speech', () => ({ speakAutomatically: jest.fn(), speakJapanese: jest.fn(() => Promise.resolve()), stopSpeaking: jest.fn(() => Promise.resolve()), isSpeaking: jest.fn(() => Promise.resolve(false)), speakableReading: (s: string) => s }));
jest.mock('@/services/db/grammarSettings', () => ({ getGrammarSettings: jest.fn(async () => ({ lesson: 10, view: 'level', lessonLists: {} })) }));
jest.mock('@/services/db/songImport', () => ({ loadReelSong: jest.fn() }));
jest.mock('@/services/db/songs', () => ({
  listSongs: jest.fn(),
  bumpMeet: jest.fn(),
  saveSongWord: jest.fn(),
  undoSongWord: jest.fn(),
  getSongLineKey: jest.fn(),
  saveSongLine: jest.fn(),
  removeSongLine: jest.fn(),
  setSongOffset: jest.fn(),
  setSongOffsetMarks: jest.fn(),
  getRecentKeys: jest.fn(),
  getGroupSeen: jest.fn(),
  getWordQuiz: jest.fn(),
  markGroupsSeen: jest.fn(),
  recordWordQuiz: jest.fn(),
  setRecentKeys: jest.fn(),
  songListName: (song: { artist: string; title: string }) => `${song.artist} · ${song.title}`,
}));
// The Breakdown's explanation: nothing kept, and no service until a test says so.
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useSegments: () => [] }));
jest.mock('@/services/db/explanations', () => ({ getExplanation: jest.fn(async () => null), getFollowUps: jest.fn(async () => []) }));
jest.mock('@/services/explain', () => ({
  explainLine: jest.fn(async () => 'no-key'),
  withContext: async (line: object) => line,
  loadExplain: jest.fn(async () => undefined),
  problemText: () => 'Problem.',
  useExplain: (pick: (state: object) => unknown) => pick({ version: 0, settings: { models: { line: 'gpt-6.2-sol', again: 'claude-opus-5-6', songs: 'gpt-6-luna' } }, keys: {}, busy: new Set() }),
}));
jest.mock('@/services/db/practiceLog', () => ({ recordSongAnswer: jest.fn(async () => undefined) }));
jest.mock('@/services/db/myWords', () => ({ myWordIdsAmong: jest.fn() }));
jest.mock('@/services/db/wordStates', () => ({ getWordKnowledge: jest.fn(), markWordKnown: jest.fn(), restoreWordMark: jest.fn() }));
jest.mock('@/services/db/deviceState', () => ({ getReelsFurigana: jest.fn(), setReelsFurigana: jest.fn(), getReelsTranslation: jest.fn(), setReelsTranslation: jest.fn(), getReelsCues: jest.fn(), setReelsCues: jest.fn(), getSongSaveTo: jest.fn(async () => 'song'), setSongSaveTo: jest.fn(async () => undefined) }));
jest.mock('@/services/db/queries', () => ({ getCustomList: jest.fn(async () => null), getCustomLists: jest.fn(async () => []), createCustomList: jest.fn() }));
jest.mock('@/services/db/songTranslations', () => ({ getSongTranslation: jest.fn() }));
jest.mock('@/services/db/songHints', () => ({ getSongHints: jest.fn() }));
jest.mock('@/services/clipFiles', () => ({ loadShownClips: jest.fn(async () => new Map()) }));
jest.mock('@/services/db/songClips', () => ({ getHiddenClips: jest.fn(async () => new Set()) }));
jest.mock('@/components/songs/reels/OwnClipLayer', () => ({ canPlayOwn: true, OwnClipLayer: 'OwnClipLayer' }));
jest.mock('@/services/db/likedLines', () => ({ isLiked: jest.fn(), likeLine: jest.fn(), unlikeLine: jest.fn(), getLikedLines: jest.fn() }));

const liked = jest.requireMock('@/services/db/likedLines') as Record<'isLiked' | 'likeLine' | 'unlikeLine' | 'getLikedLines', jest.Mock>;
const explain = jest.requireMock('@/services/explain') as { explainLine: jest.Mock };
const Haptics = jest.requireMock('expo-haptics') as { impactAsync: jest.Mock; notificationAsync: jest.Mock };
const myWords = jest.requireMock('@/services/db/myWords') as { myWordIdsAmong: jest.Mock };
const songImport = jest.requireMock('@/services/db/songImport') as { loadReelSong: jest.Mock };
const songs = jest.requireMock('@/services/db/songs') as Record<'listSongs' | 'bumpMeet' | 'saveSongWord' | 'undoSongWord' | 'getSongLineKey' | 'saveSongLine' | 'removeSongLine' | 'setSongOffset' | 'setSongOffsetMarks' | 'getRecentKeys' | 'getGroupSeen' | 'getWordQuiz' | 'markGroupsSeen' | 'recordWordQuiz' | 'setRecentKeys', jest.Mock>;
const wordStates = jest.requireMock('@/services/db/wordStates') as Record<'getWordKnowledge' | 'markWordKnown' | 'restoreWordMark', jest.Mock>;
const deviceState = jest.requireMock('@/services/db/deviceState') as Record<'getReelsFurigana' | 'setReelsFurigana' | 'getReelsTranslation' | 'setReelsTranslation' | 'getReelsCues' | 'setReelsCues', jest.Mock>;
const translations = jest.requireMock('@/services/db/songTranslations') as { getSongTranslation: jest.Mock };
const pc = jest.requireMock('@/services/db/songHints') as { getSongHints: jest.Mock };
const speech = jest.requireMock('@/utils/speech') as { speakJapanese: jest.Mock; speakAutomatically: jest.Mock; stopSpeaking: jest.Mock; isSpeaking: jest.Mock };
const injectJavaScript = (globalThis as unknown as { __webViewInject: jest.Mock }).__webViewInject;

const reelsCues = jest.requireActual('@/utils/reelsCues') as typeof import('@/utils/reelsCues');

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
const toggle = (root: { container: TestInstance }, label: string, value: boolean) =>
  act(async () => all(root, (n) => n.props.accessibilityLabel === label && typeof n.props.onChange === 'function')[0].props.onChange({ nativeEvent: { value } }));
/** Settings › Timing. */
const openTiming = async (root: { container: TestInstance }) => {
  await press(root, 'Settings');
  await press(root, 'Timing');
};
/** Everything the screen writes and VoiceOver says. How often a word was met is counted, never shown (docs/songs.md 13.10). */
const said = (root: { container: TestInstance }) => [...texts(root), ...all(root, () => true).map((n) => String(n.props.accessibilityLabel ?? ''))].join('\n');
const MET = /\bmet\b|recognised/i;
const flush = () => act(async () => undefined);
/** Lets timers run inside act: the list's batching, and a tapped word's measure (it gives up after 200 ms in a test). */
const wait = (ms: number) => act(async () => new Promise<void>((resolve) => setTimeout(resolve, ms)));

/** A new word's panel waits out the second tap (300 ms). */
const OPEN_MS = 330;

const roots: { unmount: () => void }[] = [];

interface MountProps {
  songId?: number;
  line?: number;
  onBack?: () => void;
  focused?: boolean;
  onAddSongs?: () => void;
  onPlayAll?: () => void;
}
const tree = (props: MountProps) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <ReelsScreen songId={props.songId} line={props.line} focused={props.focused ?? true} onBack={props.onBack ?? (() => undefined)} onOpenPattern={() => undefined} onAddSongs={props.onAddSongs ?? (() => undefined)} onPlayAll={props.onPlayAll ?? (() => undefined)} />
  </SafeAreaProvider>
);

async function mount(props: MountProps = {}) {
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
// Leaving the screen stops its timers (the toast).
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
  Object.values(songs).filter(jest.isMockFunction).forEach((m) => m.mockReset());
  Object.values(wordStates).forEach((m) => m.mockReset());
  Object.values(myWords).forEach((m) => m.mockReset());
  Object.values(deviceState).forEach((m) => m.mockReset());
  speech.speakJapanese.mockClear();
  speech.speakAutomatically.mockClear();
  Haptics.impactAsync.mockClear();
  Haptics.notificationAsync.mockClear();
  songImport.loadReelSong.mockReset();
  songImport.loadReelSong.mockResolvedValue(reelSong(VIDEO));
  songs.listSongs.mockResolvedValue([{ id: 1 }]);
  songs.bumpMeet.mockResolvedValue(2);
  songs.setSongOffset.mockResolvedValue(undefined);
  songs.setSongOffsetMarks.mockReset().mockResolvedValue(undefined);
  songs.getRecentKeys.mockResolvedValue([]);
  songs.getGroupSeen.mockResolvedValue(new Map());
  songs.getWordQuiz.mockResolvedValue(new Map());
  songs.markGroupsSeen.mockResolvedValue(undefined);
  songs.recordWordQuiz.mockResolvedValue(undefined);
  songs.setRecentKeys.mockResolvedValue(undefined);
  songs.saveSongWord.mockImplementation(async (s: { wordId: number }) => ({ songId: 1, wordId: s.wordId, listId: 7, addedToMyWords: true, addedToList: true, savedLineKey: `k${s.wordId}` }));
  songs.undoSongWord.mockResolvedValue(undefined);
  songs.getSongLineKey.mockResolvedValue(null);
  songs.saveSongLine.mockResolvedValue({ key: 'youtube:v:0:line:aa', created: true });
  songs.removeSongLine.mockResolvedValue(undefined);
  liked.isLiked.mockReset().mockResolvedValue(false);
  liked.likeLine.mockReset().mockResolvedValue(undefined);
  liked.unlikeLine.mockReset().mockResolvedValue(undefined);
  liked.getLikedLines.mockReset().mockResolvedValue([]);
  explain.explainLine.mockClear();
  mockPush.mockClear();
  deviceState.getReelsFurigana.mockResolvedValue(true);
  deviceState.setReelsFurigana.mockResolvedValue(undefined);
  deviceState.getReelsTranslation.mockResolvedValue(true);
  deviceState.setReelsTranslation.mockResolvedValue(undefined);
  deviceState.getReelsCues.mockResolvedValue(null);
  deviceState.setReelsCues.mockResolvedValue(undefined);
  translations.getSongTranslation.mockReset().mockResolvedValue(null);
  pc.getSongHints.mockReset().mockResolvedValue(null);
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
  wordStates.markWordKnown.mockImplementation(async (id: number) => {
    knowledge.set(id, 'known');
    return null;
  });
  wordStates.restoreWordMark.mockImplementation(async (id: number) => {
    knowledge.set(id, 'new');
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
    for (const label of ['Breakdown', 'Save all new words', 'Replay', 'Back', 'Settings']) expect(button(root, label)).toBeDefined();
    // 1 new word (ほし) and 1 saved (ひかり): each in its colour, in one text
    expect(texts(root)).toEqual(expect.arrayContaining(['1 new word', ' · ', '1 saved']));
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
    expect(all(root, (n) => n.props.testID === 'sleeve').length).toBeGreaterThan(0); // a cover made of its title
    expect(texts(root)).toEqual(expect.arrayContaining(['ほし', ' · read aloud']));
    await press(root, 'Replay');
    expect(speech.speakJapanese).toHaveBeenCalledWith('ほし ひかり うた');
  });

  it('seeks to the clip and plays when a card settles; the poster leaves when the player plays; at its end the clip goes round, with one meet', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    // clip of line 0: 600 ms before 10 s, to 800 ms after the next line starts
    expect(sent()).toEqual(expect.arrayContaining(['window.kp&&window.kp.seek(9.4);true;', 'window.kp&&window.kp.play();true;']));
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
    await send(root, { t: 'time', ms: 15_900 });
    // it goes round, as a reel does: back to the start of the clip, no pause
    expect(sent()).toEqual(['window.kp&&window.kp.seek(9.4);true;', 'window.kp&&window.kp.play();true;']);
    await flush();
    // the saved word of the line (2) is met again, once
    expect(songs.bumpMeet).toHaveBeenCalledTimes(1);
    expect(songs.bumpMeet).toHaveBeenCalledWith(2);
    // a second report past the end does nothing more
    now += 300;
    await send(root, { t: 'time', ms: 15_400 });
    expect(songs.bumpMeet).toHaveBeenCalledTimes(1);
  });

  it('a tap on a new word opens a panel with the gloss, Save, Hear it and I know this', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(OPEN_MS);
    expect(texts(root)).toEqual(expect.arrayContaining(['star; (a gloss)', 'Save', 'Hear it', 'I know this']));
    // a second tap on the same word later closes it
    now += 1000;
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(OPEN_MS);
    expect(texts(root)).not.toContain('Hear it');
  });

  it('Save keeps the clip times, shows Saved at once, and Undo takes it back', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(OPEN_MS);
    await press(root, 'Save');
    await flush();
    expect(songs.saveSongWord).toHaveBeenCalledWith({ songId: 1, wordId: 1, lineText: 'ほし ひかり うた', startMs: 9400, endMs: 15_300, to: 'song' });
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(wordStates.getWordKnowledge.mock.calls.length).toBeGreaterThan(1); // knowledge was read again after the save
    expect(texts(root)).toEqual(expect.arrayContaining(['Saved', 'Undo']));
    await press(root, 'Undo');
    await flush();
    expect(songs.undoSongWord).toHaveBeenCalledWith(expect.objectContaining({ wordId: 1, savedLineKey: 'k1' }));
    expect(texts(root)).toContain('Taken back');
  });

  it('a second tap on the same word within 300 ms saves it and closes the bubble', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(OPEN_MS);
    now += 150;
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(OPEN_MS);
    expect(songs.saveSongWord).toHaveBeenCalledTimes(1);
    expect(texts(root)).not.toContain('Hear it');
    expect(texts(root)).toContain('Undo');
    // the light haptic of a "like"
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
  });

  it('"I know this" marks the word known', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(OPEN_MS);
    await press(root, 'I know this');
    await flush();
    expect(wordStates.markWordKnown).toHaveBeenCalledWith(1);
    expect(texts(root)).toContain('Marked known');
  });

  it.each([null, 'unknown'])('Undo of "I know this" puts back the mark the word had (%s)', async (before) => {
    wordStates.markWordKnown.mockResolvedValue(before);
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(OPEN_MS);
    await press(root, 'I know this');
    await flush();
    await press(root, 'Undo');
    await flush();
    expect(wordStates.restoreWordMark).toHaveBeenCalledTimes(1);
    expect(wordStates.restoreWordMark).toHaveBeenCalledWith(1, before);
  });

  it('says so when the Undo of "I know this" could not be saved', async () => {
    wordStates.restoreWordMark.mockRejectedValue(new Error('locked'));
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(OPEN_MS);
    await press(root, 'I know this');
    await flush();
    await press(root, 'Undo');
    await flush();
    expect(texts(root)).toContain('Could not save');
  });

  it('a saved word shows Saved in the bubble; there is no second Save', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ひかり, light').props.onClick(CLICK));
    await wait(OPEN_MS);
    expect(texts(root)).toContain('Saved');
    expect(texts(root)).not.toContain('Save');
    expect(said(root)).not.toMatch(MET);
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

  it('Breakdown opens the line phrase by phrase, its English beside it and a label for each particle', async () => {
    const grammar: SongPiece = { surface: 'の', reading: null, kind: 'grammar', wordId: null, gloss: "possessive 's / of", grammarKind: 'particle', patterns: ['no-possessive'], furigana: [{ text: 'の', reading: null }] };
    const line = { ...lines[0], text: 'ほしのひかり', pieces: [lines[0].pieces[0], grammar, lines[0].pieces[1]] };
    songImport.loadReelSong.mockResolvedValue({ ...reelSong(VIDEO), lines: [line] });
    const root = await mount({ songId: 1 });
    expect(texts(root)).not.toContain('light');
    await press(root, 'Breakdown');
    expect(texts(root)).toEqual(expect.arrayContaining(['light', 'of', 'star', 'の', '  of']));
    expect(texts(root)).not.toContain('In English order');
    await press(root, 'Close');
    await wait(260);
    expect(texts(root)).not.toContain('In English order');
  });

  it('Back leaves; the gear opens Sound, Furigana, Timing and the underlines', async () => {
    const back = jest.fn();
    const root = await mount({ songId: 1, onBack: back });
    await press(root, 'Settings');
    expect(texts(root)).toEqual(expect.arrayContaining(['Sound', 'Furigana', 'Timing']));
    expect(texts(root)).not.toContain('New word');
    await press(root, 'About underlines');
    expect(texts(root)).toEqual(expect.arrayContaining(['New word', 'Saved, still learning']));
    await toggle(root, 'Furigana', false);
    expect(deviceState.setReelsFurigana).toHaveBeenCalledWith(false);
    await press(root, 'Back');
    expect(back).toHaveBeenCalled();
  });

  it('Timing plays the song on from before the line; half a second plays the line again', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    injectJavaScript.mockClear();
    await openTiming(root);
    expect(sent()).toContain('window.kp&&window.kp.seek(6.4);true;'); // the clip starts at 9.4 s
    expect(texts(root)).toContain('0 s');
    injectJavaScript.mockClear();
    await press(root, 'Later by half a second');
    await flush();
    expect(songs.setSongOffset).toHaveBeenCalledWith(1, 500);
    expect(texts(root)).toContain('+0.5 s');
    expect(sent()).toContain('window.kp&&window.kp.seek(8.5);true;');
    // the clip's end does not stop the song while the sheet is open
    await send(root, { t: 'state', s: 1 });
    injectJavaScript.mockClear();
    now += 9000;
    await send(root, { t: 'time', ms: 17_000 });
    expect(sent()).not.toContain('window.kp&&window.kp.pause();true;');
    await press(root, 'Close');
    await wait(260);
    expect(sent()).toContain('window.kp&&window.kp.seek(9.9);true;');
  });

  it('tapping the line that is sung sets the timing of the whole song', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    await openTiming(root);
    await send(root, { t: 'time', ms: 12_000 }); // the line's own time is 10 s
    injectJavaScript.mockClear();
    await press(root, 'Sung now: ほし ひかり うた');
    expect(songs.setSongOffset).toHaveBeenCalledWith(1, 2000);
    expect(songs.setSongOffsetMarks).not.toHaveBeenCalled();
    expect(sent()).toEqual([]); // the song goes on
  });

  it('"From this line" leaves the lines before it alone', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    await openTiming(root);
    await act(async () => all(root, (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === 'From this line')[0].props.onClick(CLICK));
    await send(root, { t: 'time', ms: 13_400 }); // the second line's own time is 15 s
    await press(root, 'Sung now: そら');
    expect(songs.setSongOffsetMarks).toHaveBeenCalledWith(1, [{ fromMs: 15_000, offsetMs: -1600 }]);
    expect(songs.setSongOffset).not.toHaveBeenCalled();
    expect(texts(root)).toContain('-1.6 s');
    // the first card's clip is where it was
    injectJavaScript.mockClear();
    await press(root, 'Close');
    await wait(260);
    expect(sent()).toContain('window.kp&&window.kp.seek(9.4);true;');
  });

  it('a song with a second timing plays each line by its own part; Reset takes it all back', async () => {
    songImport.loadReelSong.mockResolvedValue({ ...reelSong(VIDEO), offsetMs: 1000, offsetMarks: [{ fromMs: 15_000, offsetMs: 4000 }] });
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    injectJavaScript.mockClear();
    const next = dataOf(root).findIndex((c) => c.line.i === 1);
    await scrollTo(root, next);
    expect(sent()).toContain('window.kp&&window.kp.seek(18.4);true;'); // 15 + 4 - 0.6
    await openTiming(root);
    await press(root, 'Reset timing');
    await flush();
    expect(songs.setSongOffset).toHaveBeenCalledWith(1, null);
    expect(songs.setSongOffsetMarks).toHaveBeenCalledWith(1, []);
    expect(texts(root)).toContain('0 s');
  });

  it('Save to: the place chosen in the bubble is remembered and used', async () => {
    const { setSongSaveTo } = jest.requireMock('@/services/db/deviceState') as { setSongSaveTo: jest.Mock };
    setSongSaveTo.mockResolvedValue(undefined);
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(OPEN_MS);
    const [chooser] = all(root, (n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Choose where to save'));
    await act(async () => chooser.props.onClick(CLICK));
    await press(root, 'My words only');
    expect(setSongSaveTo).toHaveBeenCalledWith('mine');
    await press(root, 'Save');
    await flush();
    expect(songs.saveSongWord).toHaveBeenCalledWith(expect.objectContaining({ wordId: 1, to: 'mine' }));
    expect(texts(root)).toContain('Saved to My words');
  });

  it('a word that cannot be saved says so and changes nothing', async () => {
    songs.saveSongWord.mockRejectedValue(new Error('no'));
    const root = await mount({ songId: 1 });
    await press(root, 'Save all new words');
    await flush();
    expect(texts(root)).toContain('Could not save');
    expect(texts(root)).not.toContain('Undo');
  });

  it('Sound mutes and unmutes the player', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    await press(root, 'Settings');
    await toggle(root, 'Sound', false);
    expect(sent()).toContain('window.kp&&window.kp.mute();true;');
    await toggle(root, 'Sound', true);
    expect(sent()).toContain('window.kp&&window.kp.unmute();true;');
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

  it('a video of another length than the lyrics plays no wrong clip: it stops, and the line is read aloud', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    injectJavaScript.mockClear();
    speech.speakAutomatically.mockClear();
    await send(root, { t: 'duration', sec: 42 }); // the song is 30 s
    expect(sent()).toEqual(['window.kp&&window.kp.pause();true;']);
    expect(speech.speakAutomatically).toHaveBeenCalledWith('ほし ひかり うた');
    expect(texts(root)).toContain(' · read aloud');
    // set by the learner, the clip plays
    await openTiming(root);
    injectJavaScript.mockClear();
    await press(root, 'Timing is right');
    expect(sent()).toContain('window.kp&&window.kp.seek(21.4);true;');
  });

  it('a stored offset is used as it is', async () => {
    songImport.loadReelSong.mockResolvedValue({ ...reelSong(VIDEO), offsetMs: 2000 });
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    expect(sent()).toContain('window.kp&&window.kp.seek(11.4);true;');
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

// ---- R6: quizzes, Remember cards, pips ----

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
  // The list keeps cards it has shown mounted: the last group is the card the learner is on.
  const groups = all(root, (n) => n.props.accessibilityLabel === 'Choices');
  const group = groups[groups.length - 1];
  return all({ container: group }, (n) => n.props.accessibilityRole === 'button');
};
const choiceNamed = (root: { container: TestInstance }, label: string) => choicesOf(root).find((n) => n.props.accessibilityLabel === label) as TestInstance;
const hasButton = (root: { container: TestInstance }, label: string) => all(root, (n) => n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === label).length > 0;
const gloss = (g: string | null) => String(g ?? '').split(/[;,(]/)[0].trim();
/** The right choice shows for 650 ms, then the card opens as a line. */
const pickRight = async (root: { container: TestInstance }, card: { answerPiece: SongPiece }) => {
  await act(async () => choiceNamed(root, gloss(card.answerPiece.gloss)).props.onClick(CLICK));
  await wait(700);
};
/** The word a question asked, as its opened card says it. */
const answerOf = (card: { answerPiece: SongPiece }) => `${card.answerPiece.surface}  ${gloss(card.answerPiece.gloss)}`;
/** The answer line's own text, joined. */
const says = (root: { container: TestInstance }, text: string) => all(root, (n) => n.type === 'Text' && texts({ container: n }).join('') === text).length > 0;

/** The feed the screen starts with, made the same way (the clock is fixed, so the seed is). */
const feedOf = (song: ReelSong, knowledge: Map<number, string>, video: boolean) =>
  startSession([song], { knowledge: knowledge as never, video: video ? [song.slug] : [], hearing: [], savedFrom: {} }, 1_000_000).cards;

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
const bigSong = (videoId: string | null): ReelSong => ({ ...reelSong(videoId), durationSec: 125, lines: bigLines });
const setKnowledge = (entries: [number, string][]) => {
  const map = new Map(entries);
  wordStates.getWordKnowledge.mockImplementation(async () => new Map(map));
  myWords.myWordIdsAmong.mockImplementation(async (ids: number[]) => new Set(ids.filter((id) => map.get(id) === 'learning')));
  return map;
};
const bigIds = bigLines.flatMap((l) => l.pieces.map((p) => p.wordId as number));

describe('a new word to meet (docs/songs.md 13.5)', () => {
  it('stands with its meaning under the line; the card where it comes again leaves it to the learner', async () => {
    const knowledge = setKnowledge([]);
    const song = bigSong(VIDEO);
    songImport.loadReelSong.mockResolvedValue(song);
    const cards = feedOf(song, knowledge, true);
    const first = cards[0];
    const met = first.type === 'line' ? first.meet : undefined;
    expect(met).toBeDefined();
    const root = await mount({ songId: 1 });
    const shown = texts(root);
    const at = shown.indexOf(gloss(met?.gloss ?? null));
    expect(at).toBeGreaterThan(0);
    expect(shown.slice(at - 2, at)).toEqual([met?.surface, '  ']);
    const again = cards.findIndex((c, n) => n > 0 && c.line.pieces.some((p) => p.wordId === met?.wordId));
    expect(again).toBeGreaterThan(2);
    const card = cards[again];
    expect(card.type === 'line' && card.meet?.wordId !== met?.wordId).toBe(true);
  });
});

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
  const meaning = (p: SongPiece) => gloss(p.gloss);

  it('a quiz asks what a word of the line means, never by ear: three meanings and only Replay on the rail', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO);
    expect(at).toBe(4);
    const root = await mountRoot();
    expect(dataOf(root).every((c) => c.type === 'line' || c.kind === 'meaning')).toBe(true);
    await scrollTo(root, at);
    expect(texts(root)).toContain('What does this mean?');
    expect(texts(root)).toContain(card.answerPiece.surface);
    expect(choicesOf(root)).toHaveLength(3);
    expect(choiceNamed(root, meaning(card.answerPiece))).toBeDefined();
    expect(hasButton(root, 'Replay')).toBe(true);
    for (const label of ['Breakdown', 'Save all new words']) expect(hasButton(root, label)).toBe(false);
    // each choice is a dark pill at least 56 tall
    for (const choice of choicesOf(root)) expect(flat(choice).minHeight).toBeGreaterThanOrEqual(56);
  });

  it('the other words of a question can be tapped; the asked one says nothing', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO, bigIds.map((id) => [id, 'learning']));
    const root = await mountRoot();
    await scrollTo(root, at);
    const other = card.line.pieces.find((p) => p.wordId !== card.answerPiece.wordId) as SongPiece;
    expect(hasButton(root, card.answerPiece.surface)).toBe(false);
    await press(root, other.surface);
    await wait(OPEN_MS);
    expect(texts(root)).toContain('Hear it');
  });

  /** The line's own word buttons (a card that is a line, or an opened quiz): "surface, gloss". */
  const wordButtons = (root: { container: TestInstance }) => all(root, (n) => n.props.accessibilityRole === 'button' && /^かたち\d+, form /.test(String(n.props.accessibilityLabel ?? '')));
  const withVermilion = (root: { container: TestInstance }) => all(root, (n) => [flat(n).backgroundColor, flat(n).borderColor].some((c) => c === R.vermilionFill || c === R.vermilionText)).length;
  const occurrences = (root: { container: TestInstance }, text: string) => texts(root).filter((t) => t === text).length;

  it('a question on a doubtful word is rejected at grading: nothing is picked, recorded or brought back', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO);
    const { recordSongAnswer } = jest.requireMock('@/services/db/practiceLog') as { recordSongAnswer: jest.Mock };
    recordSongAnswer.mockClear();
    const root = await mountRoot();
    await scrollTo(root, at);
    const length = dataOf(root).length;
    (dataOf(root)[at] as QuizCard).answerPiece.uncertain = true;
    for (const choice of card.choices) await act(async () => choiceNamed(root, meaning(choice)).props.onClick(CLICK));
    await wait(700);
    expect(songs.recordWordQuiz).not.toHaveBeenCalled();
    expect(recordSongAnswer).not.toHaveBeenCalled();
    expect(dataOf(root)).toHaveLength(length);
    delete (dataOf(root)[at] as QuizCard).answerPiece.uncertain;
  });

  it('a right first pick shows for a moment, then the card is a line: the answer, tappable words, Breakdown, no Next, no tick, no vermilion, nothing comes back', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO);
    const root = await mountRoot();
    await scrollTo(root, at);
    const before = dataOf(root).length;
    const wordsBefore = wordButtons(root).length;
    expect(hasButton(root, 'Breakdown')).toBe(false);
    await act(async () => choiceNamed(root, meaning(card.answerPiece)).props.onClick(CLICK));
    expect(choicesOf(root)).toHaveLength(3); // the right one is seen first
    await wait(700);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    expect(all(root, (n) => n.props.accessibilityLabel === 'Choices')).toHaveLength(0); // the choices are gone: it is a line now
    expect(wordButtons(root).length - wordsBefore).toBe(2); // the words of a line card now, with their meanings
    expect(says(root, answerOf(card))).toBe(true);
    expect(all(root, (n) => ['Right', 'Again soon'].includes(String(n.props.accessibilityLabel)))).toHaveLength(0);
    expect(hasButton(root, 'Next')).toBe(false);
    for (const label of ['Breakdown', 'Save all new words', 'Replay']) expect(hasButton(root, label)).toBe(true);
    expect(withVermilion(root)).toBe(0);
    await flush();
    expect(songs.recordWordQuiz).toHaveBeenCalledTimes(1);
    expect(songs.recordWordQuiz).toHaveBeenCalledWith(card.answerPiece.wordId, true, 1_000_000);
    // the day counts for the streak
    const { recordSongAnswer } = jest.requireMock('@/services/db/practiceLog') as { recordSongAnswer: jest.Mock };
    expect(recordSongAnswer).toHaveBeenLastCalledWith(card.answerPiece.wordId, true, new Date(1_000_000));
    expect(songs.bumpMeet).not.toHaveBeenCalled(); // the word is not saved: no pip
    expect(dataOf(root)).toHaveLength(before); // right: nothing is scheduled to come back
  });

  it('an opened quiz: a word tap opens the same panel, and Replay plays the clip again', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO);
    const root = await mountRoot();
    await act(async () => web(root).props.onLoadEnd());
    await scrollTo(root, at);
    await pickRight(root, card);
    await act(async () => wordButtons(root)[0].props.onClick(CLICK));
    await wait(OPEN_MS);
    expect(texts(root)).toEqual(expect.arrayContaining(['Save', 'Hear it', 'I know this']));
    injectJavaScript.mockClear();
    await press(root, 'Replay');
    expect(sent().some((c) => c.includes('.seek('))).toBe(true);
    await press(root, 'Breakdown');
    expect(texts(root)).toContain(card.line.text);
  });

  it('a wrong pick is vermilion and dimmed and cannot be picked again; the right meaning shows, and the learner tries again', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO);
    const root = await mountRoot();
    await act(async () => web(root).props.onLoadEnd());
    await scrollTo(root, at);
    const wrong = meaning(wrongOnes(card, meaning)[0]);
    const right = meaning(card.answerPiece);
    expect(occurrences(root, right)).toBe(1); // only on its choice
    await act(async () => choiceNamed(root, wrong).props.onClick(CLICK));
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('warning');
    const picked = choiceNamed(root, wrong);
    expect(flat(picked).backgroundColor).toBe(R.vermilionFill);
    expect(flat(picked).opacity).toBeLessThan(1);
    expect(picked.props.accessibilityState).toMatchObject({ disabled: true });
    // the others can still be picked; the card has not opened
    expect(flat(choiceNamed(root, right)).backgroundColor).not.toBe(R.sageFill);
    expect(choiceNamed(root, right).props.accessibilityState).toMatchObject({ disabled: false });
    expect(choicesOf(root)).toHaveLength(3);
    expect(hasButton(root, 'Next')).toBe(false);
    expect(occurrences(root, right)).toBe(2); // and under the line
    await flush();
    expect(songs.bumpMeet).not.toHaveBeenCalled();
    expect(songs.recordWordQuiz).toHaveBeenCalledWith(card.answerPiece.wordId, false, 1_000_000);
    // a second pick on the dim choice does nothing
    Haptics.notificationAsync.mockClear();
    await act(async () => picked.props.onClick(CLICK));
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    // the right pick on the retry opens the card, with no mark; the first answer stays the only one recorded
    await pickRight(root, card);
    expect(says(root, answerOf(card))).toBe(true);
    expect(all(root, (n) => ['Right', 'Again soon'].includes(String(n.props.accessibilityLabel)))).toHaveLength(0);
    await flush();
    expect(songs.recordWordQuiz).toHaveBeenCalledTimes(1);
  });

  it('a wrong answer comes back as the same question 5 to 8 cards later; a right one does not', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO);
    const root = await mountRoot();
    await scrollTo(root, at);
    const before = dataOf(root).length;
    await act(async () => choiceNamed(root, meaning(wrongOnes(card, meaning)[0])).props.onClick(CLICK));
    const after = dataOf(root);
    expect(after).toHaveLength(before + 1);
    const again = after.slice(at + 5, at + 9).filter((c) => c.type === 'quiz' && c.key === card.key && c.answerPiece.wordId === card.answerPiece.wordId);
    expect(again).toHaveLength(1);
    expect(again[0]).not.toBe(card); // a fresh copy (its own state)
    // a second wrong pick and the right retry add nothing more
    await act(async () => choiceNamed(root, meaning(wrongOnes(card, meaning)[1])).props.onClick(CLICK));
    await pickRight(root, card);
    expect(dataOf(root)).toHaveLength(before + 1);
  });

  it('a meaning quiz without a video shows the right meaning next to the word after a wrong pick', async () => {
    const { card, at, mountRoot } = await onQuiz(null);
    const root = await mountRoot();
    await scrollTo(root, at);
    const right = gloss(card.answerPiece.gloss);
    const wrongGloss = gloss(wrongOnes(card, (p) => gloss(p.gloss))[0].gloss);
    expect(occurrences(root, right)).toBe(1); // only on its choice
    await act(async () => choiceNamed(root, wrongGloss).props.onClick(CLICK));
    expect(occurrences(root, right)).toBe(2); // and under the line
    expect(speech.speakJapanese).not.toHaveBeenCalled();
    await pickRight(root, card);
    expect(all(root, (n) => n.props.accessibilityLabel === 'Choices')).toHaveLength(0);
  });

  it('no vermilion anywhere on a right first pick', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO);
    const root = await mountRoot();
    await scrollTo(root, at);
    await pickRight(root, card);
    expect(withVermilion(root)).toBe(0);
  });

  it('an answered question says nothing about how often the word was met', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO, bigIds.map((id) => [id, 'learning']));
    const root = await mountRoot();
    await scrollTo(root, at);
    await pickRight(root, card);
    await flush();
    expect(said(root)).not.toMatch(MET);
  });

  it('a right answer on a saved word counts one meet, and the clip end does not count it again', async () => {
    const { song, card, at, mountRoot } = await onQuiz(VIDEO, bigIds.map((id) => [id, 'learning']));
    const id = card.answerPiece.wordId as number;
    const root = await mountRoot();
    await act(async () => web(root).props.onLoadEnd());
    await scrollTo(root, at);
    await pickRight(root, card);
    await flush();
    expect(songs.bumpMeet).toHaveBeenCalledTimes(1);
    expect(songs.bumpMeet).toHaveBeenCalledWith(id);
    // the clip played to its end on the same card: no second meet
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

  it('a right retry on a saved word counts no meet', async () => {
    const { card, at, mountRoot } = await onQuiz(VIDEO, bigIds.map((id) => [id, 'learning']));
    const root = await mountRoot();
    await scrollTo(root, at);
    await act(async () => choiceNamed(root, meaning(wrongOnes(card, meaning)[0])).props.onClick(CLICK));
    await pickRight(root, card);
    await flush();
    expect(songs.bumpMeet).not.toHaveBeenCalled();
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
    await pickRight(root, card);
    expect(all(root, (n) => n.props.accessibilityLabel === 'Choices')).toHaveLength(0); // opened as a line
    expect(says(root, answerOf(card))).toBe(true);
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
  async function onRemember(video: string | null = VIDEO) {
    setKnowledge(bigIds.map((id) => [id, 'learning']));
    songImport.loadReelSong.mockResolvedValue(bigSong(video));
    const root = await mount({ songId: 1 });
    await act(async () => web(root)?.props.onLoadEnd?.());
    await scrollTo(root, rememberAt);
    return root;
  }
  const remember = (root: { container: TestInstance }) => {
    const card = dataOf(root)[rememberAt];
    if (card.type !== 'remember') throw new Error('not a Remember card');
    return card;
  };
  const wrongOf = (card: ReturnType<typeof remember>) => card.choices.filter((c) => gloss(c.gloss) !== gloss(card.answerPiece.gloss));

  it('is a quiz on the saved word: three choices, and no reveal, Not yet or Got it', async () => {
    const root = await onRemember();
    const card = remember(root);
    expect(card.kind).toBe('meaning');
    expect(texts(root)).toContain('What does this mean?');
    expect(texts(root)).not.toContain('Remember this word?');
    expect(choicesOf(root)).toHaveLength(3);
    expect(said(root)).not.toMatch(MET);
    for (const label of ['Show meaning', 'Got it', 'Not yet', 'Next']) expect(hasButton(root, label)).toBe(false);
    // a quiz's rail: Replay
    expect(hasButton(root, 'Breakdown')).toBe(false);
    expect(hasButton(root, 'Replay')).toBe(true);
  });

  it('without a video it asks what the word means', async () => {
    const root = await onRemember(null);
    const card = remember(root);
    expect(card.kind).toBe('meaning');
    expect(texts(root)).toContain('What does this mean?');
    expect(choicesOf(root).map((n) => n.props.accessibilityLabel).sort()).toEqual(card.choices.map((c) => gloss(c.gloss)).sort());
  });

  it('a right answer fills a pip, opens the card as a line and adds nothing', async () => {
    const root = await onRemember();
    const card = remember(root);
    const id = card.answerPiece.wordId as number;
    const before = dataOf(root).length;
    const groupsBefore = all(root, (n) => n.props.accessibilityLabel === 'Choices').length;
    await pickRight(root, card);
    await flush();
    expect(songs.bumpMeet).toHaveBeenCalledTimes(1);
    expect(songs.bumpMeet).toHaveBeenCalledWith(id);
    expect(songs.recordWordQuiz).toHaveBeenCalledWith(id, true, 1_000_000);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    expect(all(root, (n) => n.props.accessibilityLabel === 'Choices')).toHaveLength(groupsBefore - 1); // this card's choices are gone
    expect(says(root, answerOf(card))).toBe(true);
    expect(hasButton(root, 'Breakdown')).toBe(true);
    expect(dataOf(root)).toHaveLength(before);
  });

  it('a wrong answer takes no pip and comes back 5 to 8 cards later; a right retry opens it', async () => {
    const root = await onRemember();
    const card = remember(root);
    const before = dataOf(root).length;
    await act(async () => choiceNamed(root, gloss(wrongOf(card)[0].gloss)).props.onClick(CLICK));
    await flush();
    expect(songs.bumpMeet).not.toHaveBeenCalled();
    expect(songs.recordWordQuiz).toHaveBeenCalledWith(card.answerPiece.wordId, false, 1_000_000);
    const after = dataOf(root);
    expect(after).toHaveLength(before + 1);
    const back = after.slice(rememberAt + 5, rememberAt + 9).filter((c) => c.type === 'remember' && c.answerPiece.wordId === card.answerPiece.wordId);
    expect(back).toHaveLength(1);
    await pickRight(root, card);
    await flush();
    expect(says(root, answerOf(card))).toBe(true);
    expect(songs.bumpMeet).not.toHaveBeenCalled(); // no pip on a retry
  });
});

describe('Reels card memory', () => {
  it('reads what earlier sessions remember when it starts; the groups shown in the last 20 cards stay away from the opening', async () => {
    const song = bigSong(VIDEO);
    const knowledge = setKnowledge([]);
    songImport.loadReelSong.mockResolvedValue(song);
    const plain = feedOf(song, knowledge, true);
    const skipKey = plain[0].key;
    songs.getRecentKeys.mockResolvedValue([skipKey]);
    songs.getGroupSeen.mockResolvedValue(new Map([[plain[1].key, 5]]));
    const root = await mount({ songId: 1 });
    expect(songs.getRecentKeys).toHaveBeenCalled();
    expect(songs.getGroupSeen).toHaveBeenCalled();
    expect(songs.getWordQuiz).toHaveBeenCalled();
    expect(dataOf(root)[0].key).not.toBe(skipKey);
  });

  it('marks the group of each card shown and saves the recent keys when the screen ends', async () => {
    songImport.loadReelSong.mockResolvedValue(bigSong(VIDEO));
    setKnowledge([]);
    const root = await mount({ songId: 1 });
    const first = dataOf(root)[0];
    expect(songs.markGroupsSeen).toHaveBeenCalledWith([first.key], 1_000_000);
    await scrollTo(root, 1);
    const second = dataOf(root)[1];
    expect(songs.markGroupsSeen).toHaveBeenCalledWith([second.key], 1_000_000);
    expect(songs.setRecentKeys).not.toHaveBeenCalled();
    await act(async () => roots.splice(0).forEach((r) => r.unmount()));
    expect(songs.setRecentKeys).toHaveBeenCalledWith([first.key, second.key]);
  });

  it('a failure to read the memory does not stop the reels', async () => {
    songs.getRecentKeys.mockRejectedValue(new Error('db'));
    songs.getGroupSeen.mockRejectedValue(new Error('db'));
    songs.getWordQuiz.mockRejectedValue(new Error('db'));
    const root = await mount({ songId: 1 });
    expect(texts(root)).toContain('ほし');
  });
});

describe('the first-time cues (docs/songs.md 13.10)', () => {
  const stored = (over: object = {}) => JSON.stringify({ tap: 0, save: 0, breakdown: 0, replay: 0, ...over });
  const CUES = ['Tap a word', 'Tap twice to save', 'Hear it again'];
  const cueOf = (root: { container: TestInstance }) => CUES.filter((c) => texts(root).includes(c));
  const last = () => JSON.parse(String(deviceState.setReelsCues.mock.calls.at(-1)?.[0]));

  it('a new learner: tap a word, then save one, each gone once done and kept on the phone', async () => {
    songImport.loadReelSong.mockResolvedValue(bigSong(VIDEO));
    const known = setKnowledge([]);
    const root = await mount({ songId: 1 });
    expect(cueOf(root)).toEqual(['Tap a word']);
    expect(last()).toMatchObject({ tap: 1 });
    const first = dataOf(root)[0].line.pieces[0];
    await act(async () => word(root, `${first.surface}, ${gloss(first.gloss)}`).props.onClick(CLICK));
    expect(cueOf(root)).toEqual([]);
    expect(last()).toMatchObject({ tap: 3, save: 0 });
    await wait(OPEN_MS);
    expect(texts(root)).toContain('Save');

    songs.saveSongWord.mockImplementation(async (s: { wordId: number }) => {
      known.set(s.wordId, 'learning');
      return { songId: 1, wordId: s.wordId, listId: 7, addedToMyWords: true, addedToList: true, savedLineKey: 'k' };
    });
    await scrollTo(root, 1);
    expect(cueOf(root)).toEqual(['Tap twice to save']);
    const next = dataOf(root)[1].line.pieces[0];
    const label = `${next.surface}, ${gloss(next.gloss)}`;
    now += 1000;
    await act(async () => word(root, label).props.onClick(CLICK));
    // the first of the two taps moves nothing: the cue is still there
    expect(cueOf(root)).toEqual(['Tap twice to save']);
    now += 100;
    await act(async () => word(root, label).props.onClick(CLICK));
    await wait(OPEN_MS);
    expect(songs.saveSongWord).toHaveBeenCalledTimes(1);
    expect(texts(root)).toContain('Undo');
    expect(cueOf(root)).toEqual([]);
    expect(last()).toMatchObject({ save: 3 });
  });

  it('a save that fails leaves the cue to come back', async () => {
    deviceState.getReelsCues.mockResolvedValue(stored({ tap: 3 }));
    songs.saveSongWord.mockRejectedValue(new Error('db'));
    const root = await mount({ songId: 1 });
    if (dataOf(root)[0].line.i !== 0) throw new Error('the first card is not the first line');
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(OPEN_MS);
    expect(texts(root)).toContain('Could not save');
    expect(last()).toMatchObject({ save: 1 });
  });

  it('Hear it again plays the line and is gone', async () => {
    deviceState.getReelsCues.mockResolvedValue(stored({ tap: 3, save: 3 }));
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    injectJavaScript.mockClear();
    await press(root, 'Hear it again');
    expect(sent().some((c) => c.includes('.seek('))).toBe(true);
    expect(cueOf(root)).toEqual([]);
    expect(last()).toMatchObject({ replay: 3 });
  });

  it('an ending of the line opens the Breakdown, and is gone; a line without one claims nothing', async () => {
    const cue = (root: { container: TestInstance }) => all(root, (n) => String(n.props.accessibilityLabel ?? '').startsWith('Breakdown:'));
    deviceState.getReelsCues.mockResolvedValue(stored({ tap: 3, save: 3, replay: 3 }));
    expect(cue(await mount({ songId: 1 }))).toHaveLength(0);
    jest.spyOn(reelsCues, 'plainEnding').mockReturnValue({ name: '〜たい', meaning: 'want to' });
    const root = await mount({ songId: 1 });
    await press(root, 'Breakdown: 〜たい, want to');
    expect(hasButton(root, 'Copy the line')).toBe(true);
    expect(cue(root)).toHaveLength(0);
    expect(last()).toMatchObject({ breakdown: 3 });
  });

  it('never on a question, and none for someone who has saved words from songs', async () => {
    songImport.loadReelSong.mockResolvedValue(bigSong(VIDEO));
    setKnowledge([]);
    const root = await mount({ songId: 1 });
    const at = dataOf(root).findIndex((c) => c.type === 'quiz');
    expect(at).toBeGreaterThan(0);
    await scrollTo(root, at);
    expect(cueOf(root)).toEqual([]);
    setKnowledge(bigIds.map((id) => [id, 'learning']));
    expect(cueOf(await mount({ songId: 1 }))).toEqual([]);
  });

  it('a phone that cannot read or keep them still plays', async () => {
    deviceState.getReelsCues.mockRejectedValue(new Error('db'));
    deviceState.setReelsCues.mockRejectedValue(new Error('db'));
    expect(texts(await mount({ songId: 1 }))).toContain('ほし');
  });
});

describe('Reels timing and insets', () => {
  it('goes round right at the clip end from a timer, not at the next report', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    await send(root, { t: 'state', s: 1 });
    now += 900;
    await send(root, { t: 'time', ms: 10_400 });
    injectJavaScript.mockClear();
    now += 4600;
    await send(root, { t: 'time', ms: 15_100 }); // the clip ends at 15 300: 200 ms to go, no further report
    expect(sent()).toEqual([]);
    await wait(260);
    expect(sent()).toContain('window.kp&&window.kp.seek(9.4);true;');
    expect(sent()).not.toContain('window.kp&&window.kp.pause();true;');
    await flush();
    expect(songs.bumpMeet).toHaveBeenCalledWith(2); // the meet came with it
  });

  it('a stored offset of exactly 0 is used, not replaced by the video length', async () => {
    songImport.loadReelSong.mockResolvedValue({ ...reelSong(VIDEO), offsetMs: 0 });
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    injectJavaScript.mockClear();
    await send(root, { t: 'duration', sec: 42 }); // 12 s longer than the song, but the learner's 0 stands
    expect(texts(root)).not.toContain('Timing adjusted +12.0 s. Change it in Settings');
    expect(sent().some((c) => c.includes('.seek('))).toBe(false);
  });

  it('the gear, the rail and the toast clear the status bar and the home indicator', async () => {
    const root = await mount({ songId: 1 });
    expect(flat(button(root, 'Settings')).top).toBe(METRICS.insets.top + 8);
    const rail = all(root, (n) => flat(n).position === 'absolute' && flat(n).bottom === METRICS.insets.bottom + 16)[0];
    expect(rail).toBeDefined();
    await press(root, 'Save all new words');
    await flush();
    const toast = all(root, (n) => n.props.accessibilityLiveRegion === 'polite')[0];
    expect(flat(toast).top).toBe(METRICS.insets.top + 12);
  });
});

describe('Reels unsure timing', () => {
  async function onBig() {
    setKnowledge(bigIds.map((id) => [id, 'learning']));
    songImport.loadReelSong.mockResolvedValue(bigSong(VIDEO));
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    return root;
  }
  it('a length within 1.5 s changes nothing and offers no "Timing is right"', async () => {
    const root = await onBig();
    const before = dataOf(root);
    await send(root, { t: 'duration', sec: 126 });
    expect(dataOf(root)).toBe(before);
    await openTiming(root);
    expect(texts(root)).not.toContain('Timing is right');
  });

  it('"Timing is right" stores the offset in use, closes the sheet and is not offered again', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    await send(root, { t: 'duration', sec: 42 }); // 12 s longer: shifted by a guess
    await openTiming(root);
    expect(texts(root)).toContain('+12.0 s');
    await press(root, 'Timing is right');
    await flush();
    expect(songs.setSongOffset).toHaveBeenCalledWith(1, 12_000);
    expect(texts(root)).not.toContain('Tap the line you hear');
    await openTiming(root);
    expect(texts(root)).toContain('Tap the line you hear');
    expect(texts(root)).not.toContain('Timing is right');
  });
});

describe('Reels translation (EN)', () => {
  const credit = 'Translation: LyricsTranslate';
  const translationOf = (lineIndexes: number[], source: 'lyricstranslate' | 'paste' = 'lyricstranslate') => ({
    songId: 1,
    source,
    url: source === 'paste' ? null : 'https://example.test/translation/1',
    title: 'Invented Translator',
    lines: Object.fromEntries(lineIndexes.map((i) => [i, `Invented English line ${i}`])),
    matched: lineIndexes.length,
    total: lineIndexes.length,
    fetchedAt: '2026-12-21T00:00:00.000Z',
  });

  it.each([
    ['machine', 'The carrier echoed', true, 'cellphone'],
    ['machine', 'My mobile phone echoed', true, 'cellphone'],
    ['machine', 'My mobile phone echoed', false, 'cellphone'],
    ['lyricstranslate', 'My mobile phone echoed', true, 'mobile phone'],
    ['lyricstranslate', 'My mobile phone echoed', false, 'mobile phone'],
    [null, '', true, 'cellphone'],
  ] as const)('grades the expected sense with %s translation "%s" and EN=%s', async (source, english, showTranslation, expected) => {
    const phone = piece(100, '携帯', 'cellphone');
    const ring = { ...piece(101, '鳴った', 'to ring'), settled: true } as const;
    const song = bigSong(null);
    song.lines = song.lines.map((line) => ({
      ...line,
      pieces: line.pieces.map((p) => p.wordId === 100 ? phone : p.wordId === 101 ? ring : p),
    }));
    songImport.loadReelSong.mockResolvedValue(song);
    setKnowledge([[100, 'learning']]);
    songs.getWordQuiz.mockResolvedValue(new Map([[100, { result: 'wrong', at: 10 }]]));

    const translation: SongTranslation | null = source && {
      ...translationOf([0, 19]), source, lines: { 0: english, 19: english },
      url: source === 'machine' ? null : 'https://example.test/translation/1',
    };
    translations.getSongTranslation.mockResolvedValue(translation);
    deviceState.getReelsTranslation.mockResolvedValue(showTranslation);
    // Let the real fitting service read controlled dictionary senses through its normal query.
    const getAllAsync = jest.fn(async (sql: string) => sql.includes('SELECT id, senses') ? [
      { id: 100, senses: JSON.stringify([{ glosses: ['cellphone'] }, { glosses: ['mobile phone'] }, { glosses: ['carrier'] }]) },
      { id: 101, senses: JSON.stringify([{ glosses: ['to ring'] }, { glosses: ['to echo'] }]) },
    ] : []);
    jest.spyOn(connection, 'getDatabase').mockReturnValue({
      getAllAsync: async <T,>(sql: string) => (await getAllAsync(sql)) as T[],
      getFirstAsync: jest.fn(),
      runAsync: jest.fn(),
      execAsync: jest.fn(),
    });

    const loaded = await loadBoot(1);
    if (loaded.status !== 'ready') throw new Error('expected a Reels session');
    const { boot } = loaded;
    const question = boot.session.cards.find((card) => card.type === 'quiz' && card.answerPiece.wordId === 100);
    if (!question || question.type !== 'quiz') throw new Error('expected a question for 携帯');
    const answerIndex = question.choices.findIndex((choice) => isRightChoice(question, choice));
    expect(question.choices[answerIndex].gloss).toBe(expected);
    expect(answerQuiz(question, FRESH_UI, answerIndex)).toMatchObject({ right: true, first: true });
    expect(boot.songs[0].lines[0].pieces).toContain(ring);
    expect(boot.translations.get('1')).toBe(translation ?? undefined);
    expect(boot.showTranslation).toBe(showTranslation);
    expect(getAllAsync.mock.calls.filter(([sql]) => sql.includes('SELECT id, senses'))).toHaveLength(source === 'lyricstranslate' ? 1 : 0);
  });

  it('shows the first line translation under the line, EN turns it off and on and is remembered', async () => {
    translations.getSongTranslation.mockResolvedValue(translationOf([0, 1, 2]));
    const root = await mount({ songId: 1 });
    expect(texts(root)).toContain('Invented English line 0');
    expect(texts(root)).not.toContain(credit); // the credit lives in the breakdown
    expect(button(root, 'English translation, on').props.accessibilityState.selected).toBe(true);
    await press(root, 'English translation, on');
    expect(deviceState.setReelsTranslation).toHaveBeenLastCalledWith(false);
    expect(texts(root)).not.toContain('Invented English line 0');
    await press(root, 'English translation, off');
    expect(deviceState.setReelsTranslation).toHaveBeenLastCalledWith(true);
    expect(texts(root)).toContain('Invented English line 0');
  });

  it('with every word known the English comes a moment later; with a new word it is there at once (docs/songs.md 13.8)', async () => {
    translations.getSongTranslation.mockResolvedValue(translationOf([0, 1, 2]));
    const hidden = (root: { container: TestInstance }) =>
      all(root, (n) => flat(n).opacity === 0 && n.queryAll((c) => c.children.includes('Invented English line 0'), { includeSelf: true }).length > 0).length;
    expect(hidden(await mount({ songId: 1 }))).toBe(0);
    wordStates.getWordKnowledge.mockImplementation(async (ids: number[]) => new Map(ids.map((id) => [id, 'known'])));
    const root = await mount({ songId: 1 });
    expect(texts(root)).toContain('Invented English line 0'); // its room is kept
    expect(hidden(root)).toBeGreaterThan(0);
  });

  it('starts off when the learner left it off; no EN button for songs without a translation', async () => {
    translations.getSongTranslation.mockResolvedValue(translationOf([0, 1, 2]));
    deviceState.getReelsTranslation.mockResolvedValue(false);
    const off = await mount({ songId: 1 });
    expect(texts(off)).not.toContain('Invented English line 0');
    expect(hasButton(off, 'English translation, off')).toBe(true);

    translations.getSongTranslation.mockResolvedValue(null);
    const none = await mount({ songId: 1 });
    expect(all(none, (n) => String(n.props.accessibilityLabel ?? '').startsWith('English translation')).length).toBe(0);
  });

  it('a song nobody has translated gets Apple\u2019s English while it is on the screen, marked', async () => {
    const made = { ...translationOf([0, 1, 2]), source: 'machine' as const, url: null, title: 'Apple Translation' };
    const fill = jest.spyOn(songTranslation, 'fillMissingEnglish').mockImplementation(async (ids, hooks) => {
      if (ids.includes(1)) hooks?.onSong?.(made as SongTranslation);
    });
    const root = await mount({ songId: 1 });
    expect(fill).toHaveBeenCalledWith([1], expect.anything());
    expect(hasButton(root, 'English translation, on')).toBe(true);
    expect(texts(root)).toEqual(expect.arrayContaining(['✦ ', 'Invented English line 0']));
    translations.getSongTranslation.mockResolvedValue(translationOf([0, 1, 2]));
    await mount({ songId: 1 });
    expect(fill).toHaveBeenLastCalledWith([], expect.anything()); // nothing to do for a song that has one
    fill.mockRestore();
  });

  it('Breakdown shows the translation with its credit as a link, even with EN off', async () => {
    translations.getSongTranslation.mockResolvedValue(translationOf([0, 1, 2]));
    deviceState.getReelsTranslation.mockResolvedValue(false);
    const open = jest.spyOn((jest.requireActual('react-native') as typeof import('react-native')).Linking, 'openURL').mockResolvedValue(undefined);
    const root = await mount({ songId: 1 });
    await press(root, 'Breakdown');
    expect(texts(root)).toEqual(expect.arrayContaining(['Invented English line 0', credit, 'star', 'light']));
    await act(async () => all(root, (n) => n.props.accessibilityRole === 'link')[0].props.onClick(CLICK));
    expect(open).toHaveBeenCalledWith('https://example.test/translation/1');
  });

  it('copies the line, its translation and a phrase from the breakdown, a word from its panel or by holding it', async () => {
    const { setStringAsync } = jest.requireMock('expo-clipboard') as { setStringAsync: jest.Mock };
    translations.getSongTranslation.mockResolvedValue(translationOf([0, 1, 2]));
    const root = await mount({ songId: 1 });
    const { line } = dataOf(root)[0];
    const word = line.pieces.find((p) => p.wordId != null) as (typeof line.pieces)[number];
    const label = (n: TestInstance) => String(n.props.accessibilityLabel ?? '');
    const held = all(root, (n) => typeof n.props.onResponderGrant === 'function' && label(n).startsWith(word.surface))[0];
    await act(async () => held.props.onResponderGrant({ ...CLICK, persist: () => undefined, currentTarget: null, nativeEvent: { pageX: 0, pageY: 0 } }));
    await wait(600);
    expect(setStringAsync).toHaveBeenLastCalledWith(word.surface);
    expect(texts(root)).toContain('Copied');
    await press(root, 'Breakdown');
    await press(root, 'Copy the line');
    expect(setStringAsync).toHaveBeenLastCalledWith(line.text);
    // The English is selectable text, with no button of its own.
    expect(hasButton(root, 'Copy the translation')).toBe(false);
    const phrase = all(root, (n) => n.props.accessibilityHint === 'Long-press to copy' && typeof n.props.onAccessibilityAction === 'function')[0];
    await act(async () => phrase.props.onAccessibilityAction({ nativeEvent: { actionName: 'copy' } }));
    expect(line.text).toContain(setStringAsync.mock.lastCall?.[0]);
    setStringAsync.mockRejectedValueOnce(new Error('no'));
    await press(root, 'Copy the line');
    expect(texts(root)).toContain('Could not copy');
  });

  it('a pasted translation has a credit without a link', async () => {
    translations.getSongTranslation.mockResolvedValue(translationOf([0], 'paste'));
    const root = await mount({ songId: 1 });
    await press(root, 'Breakdown');
    expect(texts(root)).toContain('Translation: pasted');
    expect(all(root, (n) => n.props.accessibilityRole === 'link' && !String(n.props.accessibilityLabel).startsWith('Ask '))).toHaveLength(0);
  });

  it('a quiz not answered yet hides its line translation; the opened card shows it', async () => {
    const song = bigSong(VIDEO);
    songImport.loadReelSong.mockResolvedValue(song);
    translations.getSongTranslation.mockResolvedValue(translationOf(bigLines.map((l) => l.i)));
    const card = feedOf(song, new Map(), true).find((c) => c.type === 'quiz') as QuizCard;
    const at = feedOf(song, new Map(), true).findIndex((c) => c.type === 'quiz');
    const root = await mount({ songId: 1 });
    await scrollTo(root, at);
    const line = `Invented English line ${card.line.i}`;
    expect(texts(root)).not.toContain(line);
    expect(hasButton(root, 'English translation, on')).toBe(false); // a question has only Replay
    await pickRight(root, card);
    expect(texts(root)).toContain(line);
  });
  it('a machine translation carries an amber ✦ and the Apple credit in the breakdown', async () => {
    translations.getSongTranslation.mockResolvedValue({ ...translationOf([0, 1, 2]), source: 'machine', url: null, title: 'Apple Translation' });
    const root = await mount({ songId: 1 });
    expect(texts(root)).toEqual(expect.arrayContaining(['✦ ', 'Invented English line 0']));
    await press(root, 'Breakdown');
    expect(texts(root)).toContain('Translation: Apple (machine)');
  });

  it('a machine translation is never on a quiz card, not even the opened one', async () => {
    const song = bigSong(VIDEO);
    songImport.loadReelSong.mockResolvedValue(song);
    translations.getSongTranslation.mockResolvedValue({ ...translationOf(bigLines.map((l) => l.i)), source: 'machine', url: null, title: 'Apple Translation' });
    const card = feedOf(song, new Map(), true).find((c) => c.type === 'quiz') as QuizCard;
    const at = feedOf(song, new Map(), true).findIndex((c) => c.type === 'quiz');
    const root = await mount({ songId: 1 });
    await scrollTo(root, at);
    await pickRight(root, card);
    expect(texts(root)).not.toContain(`Invented English line ${card.line.i}`);
  });
});

describe('Reels without a playable video', () => {
  const NOTE = "Video can't play here";
  /** Some word of the card's line is on screen (a quiz hides only the blank). */
  const shows = (root: { container: TestInstance }, card: FeedCard) => card.line.pieces.some((p) => texts(root).includes(p.surface));

  it('a feed of songs without a video shows its cards at once and advances', async () => {
    songImport.loadReelSong.mockResolvedValue(bigSong(null));
    const root = await mount({ songId: 1 });
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(0);
    const cards = dataOf(root);
    expect(cards.length).toBeGreaterThan(3);
    // the first card is on screen with its line (or its question), nothing waits for a player
    expect(texts(root).length).toBeGreaterThan(5);
    expect(shows(root, cards[0])).toBe(true);
    await scrollTo(root, 2);
    expect(texts(root)).toEqual(expect.arrayContaining(['Replay', 'Breakdown']));
    await scrollTo(root, 3);
    expect(shows(root, cards[3])).toBe(true);
    expect(injectJavaScript).not.toHaveBeenCalled();
  });

  it('a line without a video is read aloud by Replay and by a tap on the card', async () => {
    songImport.loadReelSong.mockResolvedValue(reelSong(null));
    const root = await mount({ songId: 1 });
    speech.speakJapanese.mockClear();
    const back = all(root, (n) => typeof n.props.onClick === 'function' && n.props.accessibilityElementsHidden === true && n.props.importantForAccessibility === 'no');
    expect(back.length).toBeGreaterThan(0);
    await act(async () => back[0].props.onClick(CLICK));
    expect(speech.speakJapanese).toHaveBeenCalledWith('ほし ひかり うた');
  });

  it('a tap stops the voice while it reads, and the next one reads the line again', async () => {
    songImport.loadReelSong.mockResolvedValue(reelSong(null));
    const root = await mount({ songId: 1 });
    const tap = () => act(async () => all(root, (n) => typeof n.props.onClick === 'function' && n.props.accessibilityElementsHidden === true && n.props.importantForAccessibility === 'no')[0].props.onClick(CLICK));
    speech.speakJapanese.mockClear();
    speech.stopSpeaking.mockClear();
    speech.isSpeaking.mockResolvedValueOnce(true);
    await tap();
    expect(speech.stopSpeaking).toHaveBeenCalledTimes(1);
    expect(speech.speakJapanese).not.toHaveBeenCalled();
    await tap();
    expect(speech.speakJapanese).toHaveBeenCalledWith('ほし ひかり うた');
  });

  it('when the player fails the cards go on as without a video, with one amber note', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    expect(sent().some((c) => c.includes('.play('))).toBe(true);
    await send(root, { t: 'error', code: 152 });
    expect(texts(root).filter((t) => t === NOTE)).toHaveLength(1);
    await send(root, { t: 'error', code: -2, text: 'no ready' });
    expect(texts(root).filter((t) => t === NOTE)).toHaveLength(1);
    // the line is still there, the poster is back, and nothing is asked of the player any more
    expect(texts(root)).toContain('ほし');
    injectJavaScript.mockClear();
    await press(root, 'Replay');
    expect(speech.speakJapanese).toHaveBeenCalledWith('ほし ひかり うた');
    expect(sent().some((c) => c.includes('.play(') || c.includes('.seek('))).toBe(false);
    // and it advances
    const before = dataOf(root);
    await scrollTo(root, 1);
    expect(shows(root, before[1])).toBe(true);
    expect(sent().some((c) => c.includes('.play(') || c.includes('.seek('))).toBe(false);
  });

  it('a failing video of a song does not stop the others in a mixed feed', async () => {
    const other: ReelSong = { ...reelSong(null), slug: '2', songId: 2, title: 'Invented - Dawn', lines: lines.map((l) => ({ ...l, pieces: l.pieces.map((p) => ({ ...p, wordId: (p.wordId ?? 0) + 10 })) })) };
    songs.listSongs.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    songImport.loadReelSong.mockImplementation(async (id: number) => (id === 2 ? other : reelSong(VIDEO)));
    const root = await mount();
    await act(async () => web(root).props.onLoadEnd());
    await send(root, { t: 'error', code: 153 });
    const cards = dataOf(root);
    expect(cards.some((c) => c.slug === '2')).toBe(true);
    const k = cards.findIndex((c) => c.slug === '2');
    await scrollTo(root, k);
    expect(texts(root)).toEqual(expect.arrayContaining(['Replay']));
  });
});

describe('Reels as a reel', () => {
  const playingRoot = async () => {
    const root = await mount({ songId: 1 });
    await act(async () => web(root).props.onLoadEnd());
    await send(root, { t: 'state', s: 1 });
    now += 900;
    await send(root, { t: 'time', ms: 10_400 });
    injectJavaScript.mockClear();
    return root;
  };
  const clipEnds = async (root: { container: TestInstance }) => {
    now += 5500;
    await send(root, { t: 'time', ms: 15_900 });
  };
  const SEEK = 'window.kp&&window.kp.seek(9.4);true;';
  const PAUSE = 'window.kp&&window.kp.pause();true;';

  it('while a word is open the clip stops at its end, and goes on when the word is closed', async () => {
    const root = await playingRoot();
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    await wait(OPEN_MS);
    await clipEnds(root);
    expect(sent()).toEqual([PAUSE]);
    injectJavaScript.mockClear();
    await press(root, 'Close word');
    expect(texts(root)).not.toContain('Hear it');
    expect(sent()).toContain(SEEK);
  });

  it('under Reduce Motion the clip plays once', async () => {
    const { AccessibilityInfo } = jest.requireActual('react-native') as typeof import('react-native');
    AccessibilityInfo.isReduceMotionEnabled = jest.fn(() => Promise.resolve(true));
    const root = await playingRoot();
    await clipEnds(root);
    expect(sent()).toEqual([PAUSE]);
  });

  it('a tapped word is marked at once and the rail makes room for its panel', async () => {
    const root = await mount({ songId: 1 });
    await act(async () => word(root, 'ほし, star').props.onClick(CLICK));
    expect(word(root, 'ほし, star').props.accessibilityState).toMatchObject({ selected: true });
    expect(texts(root)).not.toContain('Hear it');
    await wait(OPEN_MS);
    const rail = all(root, (n) => flat(n).position === 'absolute' && flat(n).bottom === METRICS.insets.bottom + 16)[0];
    expect(rail.props.pointerEvents).toBe('none');
    // another word of the line: its panel is there without a wait
    await act(async () => word(root, 'うた, song').props.onClick(CLICK));
    expect(texts(root)).toContain('Known');
  });

  it('an audio upload shows its album cover as a picture, never the enlarged still', async () => {
    const audio = 'UXn0HgvCpdM'; // an "audio" video of the starter list
    songImport.loadReelSong.mockResolvedValue(reelSong(audio));
    const root = await mount({ songId: 1 });
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(1); // it still sings
    const sleeve = all(root, (n) => n.props.testID === 'sleeve')[0];
    const pictures = all({ container: sleeve }, (n) => n.type === 'Image').map((n) => n.props.source.uri);
    expect(pictures).toEqual([`https://i.ytimg.com/vi/${audio}/hqdefault.jpg`, `https://i.ytimg.com/vi/${audio}/maxresdefault.jpg`]);
    await send(root, { t: 'state', s: 1 });
    now += 900;
    await send(root, { t: 'time', ms: 10_400 });
    expect(all(root, (n) => n.props.testID === 'cover-gone')).toHaveLength(0);
  });

  it('a song without a video is read aloud as its card comes up, unless the sound is off; a question is not', async () => {
    setKnowledge([]);
    songImport.loadReelSong.mockResolvedValue(bigSong(null));
    const root = await mount({ songId: 1 });
    const cards = dataOf(root);
    expect(speech.speakAutomatically).toHaveBeenCalledTimes(1);
    expect(speech.speakAutomatically).toHaveBeenCalledWith(cards[0].line.text);
    await press(root, 'Settings');
    await toggle(root, 'Sound', false);
    await scrollTo(root, 1);
    expect(speech.speakAutomatically).toHaveBeenCalledTimes(1);
    await toggle(root, 'Sound', true);
    await scrollTo(root, cards.findIndex((c) => c.type === 'quiz'));
    expect(speech.speakAutomatically).toHaveBeenCalledTimes(1);
  });
});

describe('Reels with the learner’s own videos', () => {
  const clips = jest.requireMock('@/services/clipFiles') as { loadShownClips: jest.Mock };
  const db = jest.requireMock('@/services/db/songClips') as { getHiddenClips: jest.Mock };
  const own = (id: string, size = { width: 1080, height: 1920 }) => ({ id, file: `file:///${id}.mp4`, size });
  const layer = (root: { container: TestInstance }) => all(root, (n) => String(n.type) === 'OwnClipLayer')[0];
  const covered = (root: { container: TestInstance }) => all(root, (n) => n.props.testID === 'cover-gone').length === 0;
  beforeEach(() => {
    songs.listSongs.mockResolvedValue([{ id: 1 }]);
    songImport.loadReelSong.mockImplementation(async () => ({ ...reelSong(VIDEO), artist: 'Yuki' }));
  });
  afterEach(() => {
    clips.loadShownClips.mockResolvedValue(new Map());
    db.getHiddenClips.mockResolvedValue(new Set());
  });

  it('play over the song of any artist, while its own player goes on singing', async () => {
    clips.loadShownClips.mockResolvedValue(new Map([[1, [own('a'), own('b')]]]));
    const root = await mount();
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(1);
    const first = layer(root).props.clip.id;
    expect(layer(root).props).toMatchObject({ playing: true, loop: true });
    expect(covered(root)).toBe(true);
    await act(async () => layer(root).props.onShown(first));
    expect(covered(root)).toBe(false);
    await scrollTo(root, 1);
    expect(layer(root).props.clip.id).not.toBe(first);
  });

  it('a wide one stands under the top row, uncut; one that breaks gives way, and with none left the song’s video is back', async () => {
    clips.loadShownClips.mockResolvedValue(new Map([[1, [own('a', { width: 1920, height: 1080 }), own('b', { width: 1920, height: 1080 })]]]));
    const root = await mount();
    const { frame, clip } = layer(root).props;
    expect(frame.y).toBeGreaterThan(0);
    expect(frame.width / frame.height).toBeCloseTo(16 / 9, 1);
    await act(async () => layer(root).props.onFailed(clip.id));
    expect(layer(root).props.clip.id).not.toBe(clip.id);
    await act(async () => layer(root).props.onFailed(layer(root).props.clip.id));
    expect(layer(root)).toBeUndefined();
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(1);
  });

  it('a clip turned off in the settings is never played', async () => {
    const { FANCAMS } = jest.requireActual('@/utils/fancams') as typeof import('@/utils/fancams');
    songImport.loadReelSong.mockImplementation(async () => ({ ...reelSong('UXn0HgvCpdM'), artist: 'TWICE' }));
    db.getHiddenClips.mockResolvedValue(new Set(FANCAMS.slice(1).map((c) => c.id)));
    const root = await mount();
    const shown = new Set(all(root, (n) => n.type === 'Image' && String(n.props.source?.uri).includes('/oardefault.jpg')).map((n) => String(n.props.source.uri).split('/')[4]));
    expect([...shown]).toEqual([FANCAMS[0].id]);
  });
});

describe('Reels with fancams', () => {
  const AUDIO = 'UXn0HgvCpdM'; // an "audio" video of the starter list
  const byId: Record<number, ReelSong> = {
    1: { ...reelSong(AUDIO), artist: 'TWICE' },
    2: { ...reelSong(VIDEO), slug: '2', songId: 2, artist: 'TWICE' }, // has a moving video
    3: { ...reelSong(null), slug: '3', songId: 3, artist: 'Yuki' },
  };
  beforeEach(() => {
    songs.listSongs.mockResolvedValue([{ id: 1 }]);
    songImport.loadReelSong.mockImplementation(async (id: number) => byId[id]);
  });
  const players = (root: { container: TestInstance }) => all(root, (n) => n.type === 'WebView');
  const page = (n: TestInstance) => String(n.props.source.html);
  const report = (n: TestInstance, o: object) => act(async () => n.props.onMessage({ nativeEvent: { data: JSON.stringify(o) } }));
  const posters = (root: { container: TestInstance }) => all(root, (n) => n.type === 'Image' && String(n.props.source?.uri).includes('/oardefault.jpg')).map((n) => String(n.props.source.uri).split('/')[4]);
  const covered = (root: { container: TestInstance }) => all(root, (n) => n.props.testID === 'cover-gone').length === 0;
  const start = async (props: { focused?: boolean } = {}) => {
    const root = await mount(props);
    const [song, clip] = players(root);
    await act(async () => song.props.onLoadEnd());
    await act(async () => clip.props.onLoadEnd());
    injectJavaScript.mockClear();
    return { root, song, clip };
  };

  it('a TWICE song with only its album cover plays over a second, silent player', async () => {
    const { root, song, clip } = await start();
    expect(players(root)).toHaveLength(2);
    expect(page(song)).toContain(AUDIO);
    expect(page(song)).not.toContain('mute: 1');
    expect(page(clip)).toContain('mute: 1');
    expect(page(clip)).toContain('yt.mute()');
    expect(page(clip)).toContain(posters(root)[0]);
    // the album cover stays out of it
    expect(all(root, (n) => n.props.testID === 'sleeve')).toHaveLength(0);
  });

  it('among all songs: the clip waits, paused, behind a card with a picture of its own, and a song of another artist gets none', async () => {
    songs.listSongs.mockResolvedValue([{ id: 1 }, { id: 2 }, { id: 3 }]);
    const root = await mount();
    const cards = dataOf(root);
    expect(new Set(cards.map((c) => c.slug)).size).toBeGreaterThan(1);
    const fan = cards.findIndex((c) => c.slug === '1');
    await scrollTo(root, fan);
    expect(players(root)).toHaveLength(2);
    await act(async () => players(root).forEach((n) => n.props.onLoadEnd()));
    const other = cards.findIndex((c, n) => n > fan && c.slug !== '1');
    injectJavaScript.mockClear();
    await scrollTo(root, other);
    expect(players(root)).toHaveLength(2); // kept, so the next one starts at once
    expect(sent().some((c) => c.includes('.pause(') || c.includes('.cue('))).toBe(true);
  });

  it('the clip shows its whole picture: as wide as the phone, 9:16, laid out larger and drawn smaller', async () => {
    const { clip } = await start();
    const boxes: Record<string, unknown>[] = [];
    for (let n: TestInstance | null = clip; n; n = n.parent) boxes.push(flat(n));
    const box = boxes.find((b) => Array.isArray(b.transform) && (b.transform as { scale?: number }[])[0]?.scale === 0.5) as { width: number; height: number };
    const { width } = Dimensions.get('window');
    expect(box.width / 2).toBeLessThanOrEqual(width);
    expect(box.width / box.height).toBeCloseTo(9 / 16, 2);
  });

  it('its poster leaves once it really moves, comes back while paused; the end goes round without YouTube\'s end screen', async () => {
    const { root, clip } = await start();
    await report(clip, { t: 'duration', sec: 20 });
    await report(clip, { t: 'state', s: 1 });
    expect(covered(root)).toBe(true);
    await report(clip, { t: 'time', ms: 400 });
    expect(covered(root)).toBe(false);
    injectJavaScript.mockClear();
    await report(clip, { t: 'time', ms: 19_500 });
    expect(sent()).toEqual(['window.kp&&window.kp.seek(0);true;', 'window.kp&&window.kp.play();true;']);
    expect(covered(root)).toBe(false);
  });

  it('the old time the page reports right after the jump to the start does not make it jump again', async () => {
    const { clip } = await start();
    await report(clip, { t: 'duration', sec: 20 });
    await report(clip, { t: 'state', s: 1 });
    await report(clip, { t: 'time', ms: 400 });
    injectJavaScript.mockClear();
    const seeks = () => sent().filter((c) => c.includes('.seek(')).length;
    // YouTube's getCurrentTime keeps its old value until the player answers, and the page reports it on every seek
    for (let i = 0; i < 20; i++) {
      now += 20;
      await report(clip, { t: 'time', ms: 19_500 });
    }
    expect(seeks()).toBe(1);
    // a jump that was lost is asked for again
    now += 1000;
    await report(clip, { t: 'time', ms: 19_900 });
    expect(seeks()).toBe(2);
  });

  it('the next card has another clip; swiping back goes on where the first one was', async () => {
    const { root, clip } = await start();
    const first = posters(root)[0];
    await report(clip, { t: 'state', s: 1 });
    await report(clip, { t: 'time', ms: 7000 });
    await scrollTo(root, 1);
    const load = sent().filter((c) => c.includes('.load(') && !c.includes(AUDIO));
    expect(load).toHaveLength(1);
    expect(load[0]).not.toContain(first);
    expect(covered(root)).toBe(true);
    injectJavaScript.mockClear();
    await scrollTo(root, 0);
    expect(sent()).toContain(`window.kp&&window.kp.load("${first}",7);true;`);
  });

  it('a clip that cannot play is replaced; when the player itself fails the album cover is back and the song goes on', async () => {
    const { root, clip } = await start();
    const first = posters(root)[0];
    await report(clip, { t: 'error', code: 150 });
    expect(posters(root)[0]).not.toBe(first);
    expect(sent().some((c) => c.includes(`.load("${posters(root)[0]}"`))).toBe(true);
    await report(clip, { t: 'error', code: -2, text: 'no ready' });
    expect(posters(root)).toHaveLength(0);
    expect(all(root, (n) => n.props.testID === 'sleeve').length).toBeGreaterThan(0);
    expect(players(root)).toHaveLength(1);
  });

  it('a silent clip that iOS holds is started again, three times at most', async () => {
    const { clip } = await start();
    await report(clip, { t: 'state', s: 1 });
    for (let i = 0; i < 5; i++) {
      await report(clip, { t: 'state', s: 2 });
      await wait(360);
    }
    // loaded anew: a video resumed after a pause shows YouTube's marks
    expect(sent().filter((c) => c.includes('.load('))).toHaveLength(3);
  });

  it('another screen over it stops both players', async () => {
    const { root } = await start();
    await act(async () => (root as ReturnType<typeof createRoot>).render(tree({ focused: false })));
    expect(sent().filter((c) => c.includes('.pause(')).length).toBeGreaterThanOrEqual(2);
  });
});

// docs/reels-n5-plan.md Q2d: a word the line leaves open is the learner's to say, and is never saved by guess.
describe('a word the line leaves open', () => {
  const option = (wordId: number, base: string, reading: string | null, gloss: string) => ({ wordId, reading, gloss, base: [{ text: base, reading }], furigana: [{ text: 'かぎ', reading: null }] });
  const open: SongPiece = { ...piece(1, 'かぎ', 'key'), uncertain: true, options: [option(1, '鍵', 'かぎ', 'key'), option(6, '鉤', 'こう', 'hook')] };
  /** Our own words for the meaning, and the word itself not in question. */
  const meant: SongPiece = { ...piece(4, 'め', '-th (ordinal)'), uncertain: true };
  const show = async (pieces: SongPiece[], videoId: string | null = VIDEO) => {
    songImport.loadReelSong.mockResolvedValue({ ...reelSong(videoId), lines: [{ ...lines[0], text: pieces.map((p) => p.surface).join(' '), pieces }] });
    return mount({ songId: 1 });
  };
  const tap = async (root: { container: TestInstance }, label: string) => {
    await act(async () => word(root, label).props.onClick(CLICK));
    await wait(OPEN_MS);
  };
  const radios = (root: { container: TestInstance }) => all(root, (n) => n.props.accessibilityRole === 'radio');
  const choose = (root: { container: TestInstance }, gloss: string) => act(async () => radios(root).filter((n) => texts({ container: n }).includes(gloss))[0].props.onClick(CLICK));
  const checked = (root: { container: TestInstance }) => radios(root).map((n) => n.props.accessibilityState.checked);
  const dimmed = (root: { container: TestInstance }, label: string) => !!button(root, label).props.accessibilityState?.disabled;
  const savedIds = () => songs.saveSongWord.mock.calls.map((c) => c[0].wordId);

  it('offers the words where the meaning stands, none chosen, and saves nothing until one is', async () => {
    const root = await show([open, piece(2, 'ひかり', 'light')]);
    await tap(root, 'かぎ, key');
    expect(texts(root)).toEqual(expect.arrayContaining(['Which word?', '鍵', 'key', '鉤', 'hook']));
    expect(all(root, (n) => n.props.accessibilityLabel === 'Which word is it?').length).toBeGreaterThan(0);
    expect(checked(root)).toEqual([false, false]);
    expect([dimmed(root, 'Save'), dimmed(root, 'I know this')]).toEqual([true, true]);
    await press(root, 'Save');
    await press(root, 'I know this');
    await flush();
    expect(songs.saveSongWord).not.toHaveBeenCalled();
    expect(wordStates.markWordKnown).not.toHaveBeenCalled();
  });

  it('saves the word chosen, shows it saved, and keeps the choice when the word is opened again', async () => {
    const root = await show([open, piece(2, 'ひかり', 'light')]);
    await tap(root, 'かぎ, key');
    await choose(root, 'hook');
    expect(checked(root)).toEqual([false, true]);
    expect([dimmed(root, 'Save'), dimmed(root, 'I know this')]).toEqual([false, false]);
    await press(root, 'Save');
    await flush();
    expect(savedIds()).toEqual([6]);
    expect(texts(root)).toContain('Saved');
    await press(root, 'Close word');
    now += 1000;
    await tap(root, 'かぎ, key');
    expect(checked(root)).toEqual([false, true]);
    await choose(root, 'key');
    expect(texts(root)).toContain('Save');
  });

  it('"I know this" marks the word chosen', async () => {
    const root = await show([open]);
    await tap(root, 'かぎ, key');
    await choose(root, 'hook');
    await press(root, 'I know this');
    await flush();
    expect(wordStates.markWordKnown).toHaveBeenCalledWith(6);
  });

  it('Hear it says the word chosen', async () => {
    const root = await show([open], null);
    await tap(root, 'かぎ, key');
    await choose(root, 'hook');
    speech.speakJapanese.mockClear();
    await press(root, 'Hear it');
    expect(speech.speakJapanese).toHaveBeenLastCalledWith('こう');
  });

  it('a word already saved by one of its ids shows as saved for that one', async () => {
    const saved: SongPiece = { ...open, options: [option(1, '鍵', 'かぎ', 'key'), option(2, '鉤', 'こう', 'hook')] };
    const root = await show([saved]);
    await tap(root, 'かぎ, key');
    expect(radios(root).map((n) => texts({ container: n }).includes('Saved'))).toEqual([false, true]);
    await choose(root, 'hook');
    expect(texts(root)).not.toContain('Save');
  });

  it('a double tap opens the panel and saves nothing', async () => {
    const root = await show([open]);
    await act(async () => word(root, 'かぎ, key').props.onClick(CLICK));
    now += 150;
    await tap(root, 'かぎ, key');
    expect(texts(root)).toContain('Which word?');
    expect(songs.saveSongWord).not.toHaveBeenCalled();
  });

  it('with the word not in question, shows the meaning and saves that word, by a double tap too', async () => {
    const root = await show([meant]);
    await tap(root, 'め, -th');
    expect(texts(root)).toContain('-th (ordinal)');
    expect(texts(root)).not.toContain('Which word?');
    expect(radios(root)).toHaveLength(0);
    expect(dimmed(root, 'Save')).toBe(false);
    await press(root, 'Close word');
    now += 1000;
    await act(async () => word(root, 'め, -th').props.onClick(CLICK));
    now += 150;
    await tap(root, 'め, -th');
    expect(savedIds()).toEqual([4]);
  });

  it('a word the line cannot name has no Save and no claim about the dictionary; a double tap saves nothing', async () => {
    const unnamed: SongPiece = { ...piece(0, 'いれる', ''), wordId: null, gloss: null, uncertain: true };
    const root = await show([unnamed, piece(2, 'ひかり', 'light')]);
    await act(async () => word(root, 'いれる').props.onClick(CLICK));
    now += 150;
    await tap(root, 'いれる');
    now += 1000;
    if (!texts(root).includes('Hear it')) await tap(root, 'いれる');
    expect(texts(root)).toContain('Hear it');
    expect(texts(root)).not.toContain('Not in the dictionary');
    expect(texts(root)).not.toContain('Save');
    expect(texts(root)).not.toContain('I know this');
    expect(songs.saveSongWord).not.toHaveBeenCalled();
    expect(dimmed(root, 'Save all new words')).toBe(true);
  });

  it('Save all leaves every word in doubt out, and has nothing to do when that is all there is', async () => {
    const root = await show([open, meant, piece(5, 'つき', 'moon')]);
    await press(root, 'Save all new words');
    await flush();
    expect(savedIds()).toEqual([5]);
    const only = await show([open]);
    expect(dimmed(only, 'Save all new words')).toBe(true);
  });
});

// ---- loading states and the EN button (docs/reels-n5-plan.md U1) ----

const FAILED = 'Could not load your songs';
/** The state's line: announced, in the live region. */
const stateLine = (root: { container: TestInstance }, text: string) => all(root, (n) => n.type === 'Text' && n.props.accessibilityLiveRegion === 'polite' && texts({ container: n }).join('') === text);
/** A second song with its own words, so the two can be told apart. */
const dawn = (): ReelSong => ({ ...reelSong(VIDEO), slug: '2', songId: 2, title: 'Invented - Dawn', lines: [{ ...lines[0], text: 'あさ', pieces: [piece(11, 'あさ', 'morning')] }] });
/** Lines the reels cannot study: no Japanese. */
const noJapanese = (): ReelSong => ({ ...reelSong(VIDEO), lines: [{ i: 0, tMs: 10_000, text: 'la la', jp: false, repeat: 1, firstIndex: 0, pieces: [] }] });

describe('Reels loading states', () => {
  it('a failed load says so, never "No songs yet", and Try again loads the songs', async () => {
    songs.listSongs.mockRejectedValueOnce(new Error('SQLITE_BUSY: invented'));
    const back = jest.fn();
    const root = await mount({ onBack: back });
    expect(stateLine(root, FAILED)).toHaveLength(1);
    expect(texts(root)).not.toContain('No songs yet');
    expect(texts(root).join(' ')).not.toContain('SQLITE_BUSY');
    expect(flat(stateLine(root, FAILED)[0]).color).toBe(R.amberText);
    await press(root, 'Back to Songs');
    expect(back).toHaveBeenCalled();
    await press(root, 'Try again');
    await wait(60);
    expect(texts(root)).toEqual(expect.arrayContaining(['ほし', 'Invented · Night']));
    expect(texts(root)).not.toContain(FAILED);
  });

  it('a second failure shows the state again, with a spinner between', async () => {
    songs.listSongs.mockRejectedValue(new Error('no'));
    const root = await mount();
    let fail: (e: Error) => void = () => undefined;
    songs.listSongs.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)));
    await press(root, 'Try again');
    expect(all(root, (n) => n.props.accessibilityLabel === 'Loading').length).toBeGreaterThan(0);
    await act(async () => fail(new Error('still no')));
    await wait(20);
    expect(stateLine(root, FAILED)).toHaveLength(1);
    expect(button(root, 'Try again')).toBeDefined();
  });

  it('a result that arrives after leaving, or after a newer load, is ignored', async () => {
    songs.listSongs.mockRejectedValueOnce(new Error('no'));
    const root = await mount();
    let arrive: (v: unknown) => void = () => undefined;
    songs.listSongs.mockImplementationOnce(() => new Promise((resolve) => (arrive = resolve)));
    await press(root, 'Try again');
    // a newer load: the screen is given one song
    songImport.loadReelSong.mockImplementation(async (id: number) => (id === 2 ? dawn() : reelSong(VIDEO)));
    await act(async () => root.render(tree({ songId: 2 })));
    await wait(60);
    await act(async () => arrive([]));
    await wait(20);
    expect(texts(root)).toContain('Invented · Dawn');
    expect(texts(root)).not.toContain('No songs yet');

    songs.listSongs.mockRejectedValueOnce(new Error('no'));
    const left = await mount();
    songs.listSongs.mockImplementationOnce(() => new Promise((resolve) => (arrive = resolve)));
    await press(left, 'Try again');
    speech.speakAutomatically.mockClear();
    await act(async () => left.unmount());
    await act(async () => arrive([{ id: 1 }]));
    await wait(60);
    expect(speech.speakAutomatically).not.toHaveBeenCalled();
  });

  it('with no songs, Add songs goes to adding them', async () => {
    songs.listSongs.mockResolvedValue([]);
    const add = jest.fn();
    const root = await mount({ onAddSongs: add });
    expect(stateLine(root, 'No songs yet')).toHaveLength(1);
    await press(root, 'Add songs');
    expect(add).toHaveBeenCalled();
    expect(button(root, 'Back to Songs')).toBeDefined();
  });

  it('songs with no line to study: all mixed offers Add songs', async () => {
    songImport.loadReelSong.mockResolvedValue(noJapanese());
    const add = jest.fn();
    const root = await mount({ onAddSongs: add });
    expect(stateLine(root, 'No lines to study in your songs')).toHaveLength(1);
    await press(root, 'Add songs');
    expect(add).toHaveBeenCalled();
    expect(button(root, 'Back to Songs')).toBeDefined();
  });

  it('one song with no line to study offers all songs, or Add songs when it is the only one', async () => {
    songImport.loadReelSong.mockResolvedValue(noJapanese());
    songs.listSongs.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    const playAll = jest.fn();
    const root = await mount({ songId: 1, onPlayAll: playAll });
    expect(stateLine(root, 'No lines to study in this song')).toHaveLength(1);
    await press(root, 'Play all songs');
    expect(playAll).toHaveBeenCalled();
    songs.listSongs.mockResolvedValue([{ id: 1 }]);
    const only = await mount({ songId: 1 });
    expect(stateLine(only, 'No lines to study in this song')).toHaveLength(1);
    expect(hasButton(only, 'Play all songs')).toBe(false);
    expect(button(only, 'Add songs')).toBeDefined();
  });

  it('a song that is no longer there offers all songs, or Add songs when there are none', async () => {
    songImport.loadReelSong.mockResolvedValue(null);
    songs.listSongs.mockResolvedValue([{ id: 2 }]);
    const playAll = jest.fn();
    const root = await mount({ songId: 1, onPlayAll: playAll });
    expect(stateLine(root, 'This song is no longer here')).toHaveLength(1);
    await press(root, 'Play all songs');
    expect(playAll).toHaveBeenCalled();
    songs.listSongs.mockResolvedValue([]);
    const none = await mount({ songId: 1 });
    expect(stateLine(none, 'No songs yet')).toHaveLength(1);
    expect(button(none, 'Add songs')).toBeDefined();
  });

  it('one broken song does not take the others down; all broken or gone is a failure', async () => {
    songs.listSongs.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    songImport.loadReelSong.mockImplementation(async (id: number) => {
      if (id === 1) throw new Error('bad row');
      return dawn();
    });
    const root = await mount();
    expect(texts(root)).toContain('Invented · Dawn');
    songImport.loadReelSong.mockRejectedValue(new Error('bad row'));
    expect(stateLine(await mount(), FAILED)).toHaveLength(1);
    songImport.loadReelSong.mockResolvedValue(null);
    expect(stateLine(await mount(), FAILED)).toHaveLength(1);
  });
});

describe("Reels with the PC's English", () => {
  const hintsOf = (indexes: number[], text = (i: number) => `Invented PC line ${i}`) => ({
    songId: 1,
    model: 'invented-model',
    lines: Object.fromEntries(indexes.map((i) => [i, text(i)])),
    count: indexes.length,
    importedAt: '2026-12-25T00:00:00.000Z',
  });
  const stored = (source: 'lyricstranslate' | 'machine', indexes: number[]) => ({
    songId: 1,
    source,
    url: null,
    title: 'Invented',
    lines: Object.fromEntries(indexes.map((i) => [i, `Invented stored line ${i}`])),
    matched: indexes.length,
    total: indexes.length,
    fetchedAt: '2026-12-21T00:00:00.000Z',
  });

  it('shows it with ✦ on a line card, has an EN switch, and credits the reader without a link', async () => {
    pc.getSongHints.mockResolvedValue(hintsOf([0, 1, 2]));
    const root = await mount({ songId: 1 });
    expect(texts(root)).toEqual(expect.arrayContaining(['✦ ', 'Invented PC line 0']));
    expect(button(root, 'English translation, on')).toBeDefined();
    await press(root, 'Breakdown');
    expect(texts(root)).toContain('Translation: Onigi Reader (AI)');
    expect(all(root, (n) => n.props.accessibilityRole === 'link' && !String(n.props.accessibilityLabel).startsWith('Ask '))).toHaveLength(0);
  });

  it("beats Apple's, and loses to a person's", async () => {
    pc.getSongHints.mockResolvedValue(hintsOf([0, 1, 2]));
    translations.getSongTranslation.mockResolvedValue(stored('machine', [0, 1, 2]));
    const machine = await mount({ songId: 1 });
    expect(texts(machine)).toContain('Invented PC line 0');
    expect(texts(machine)).not.toContain('Invented stored line 0');
    translations.getSongTranslation.mockResolvedValue(stored('lyricstranslate', [0, 1, 2]));
    const human = await mount({ songId: 1 });
    expect(texts(human)).toContain('Invented stored line 0');
    expect(texts(human)).not.toContain('Invented PC line 0');
    expect(texts(human)).not.toContain('✦ ');
    await press(human, 'Breakdown');
    expect(texts(human)).toContain('Translation: LyricsTranslate');
    expect(texts(human)).not.toContain('Translation: Onigi Reader (AI)');
  });

  it('is never on a quiz card, unanswered or opened', async () => {
    const song = bigSong(VIDEO);
    songImport.loadReelSong.mockResolvedValue(song);
    pc.getSongHints.mockResolvedValue(hintsOf(bigLines.map((l) => l.i)));
    const feed = feedOf(song, new Map(), true);
    const at = feed.findIndex((c) => c.type === 'quiz');
    const card = feed[at] as QuizCard;
    const root = await mount({ songId: 1 });
    await scrollTo(root, at);
    const line = `Invented PC line ${card.line.i}`;
    expect(texts(root)).not.toContain(line);
    await pickRight(root, card);
    expect(texts(root)).not.toContain(line);
    expect(said(root)).not.toContain(line);
    await press(root, 'Breakdown');
    expect(texts(root)).not.toContain(line);
  });

  it('is never on a Remember card, answered or not', async () => {
    setKnowledge(bigIds.map((id) => [id, 'learning']));
    songImport.loadReelSong.mockResolvedValue(bigSong(VIDEO));
    pc.getSongHints.mockResolvedValue(hintsOf(bigLines.map((l) => l.i)));
    const root = await mount({ songId: 1 });
    await act(async () => web(root)?.props.onLoadEnd?.());
    await scrollTo(root, 6);
    const card = dataOf(root)[6];
    if (card.type !== 'remember') throw new Error('not a Remember card');
    const line = `Invented PC line ${card.line.i}`;
    expect(texts(root)).not.toContain(line);
    await pickRight(root, card as unknown as QuizCard);
    expect(texts(root)).not.toContain(line);
    expect(said(root)).not.toContain(line);
  });

  it('asks the same questions and makes the same cards with it as without', async () => {
    const song = bigSong(VIDEO);
    songImport.loadReelSong.mockResolvedValue(song);
    setKnowledge(bigIds.map((id) => [id, 'learning']));
    const load = async () => {
      const loaded = await loadBoot(1);
      if (loaded.status !== 'ready') throw new Error('expected a Reels session');
      return loaded.boot;
    };
    const without = await load();
    // one English over each pair of lines, which a person's translation would join
    pc.getSongHints.mockResolvedValue(hintsOf(bigLines.map((l) => l.i), (i) => `Invented pair ${Math.floor(i / 2)}`));
    const withHints = await load();
    expect(withHints.hints.get('1')).toBeDefined();
    expect(without.session.cards.some((c) => c.type === 'quiz')).toBe(true);
    expect(withHints.phrases).toEqual(without.phrases);
    expect(withHints.session.cards).toEqual(without.session.cards);
    expect(withHints.songs).toEqual(without.songs);
  });

  describe('a line sung twice, each time with its own English', () => {
    // lines 3 and 12 are the same words; the PC read each beside its neighbours
    const twice = (): ReelSong => ({ ...bigSong(VIDEO), offsetMs: 2000, lines: bigLines.map((l) => (l.i === 12 ? { ...bigLines[3], i: 12, tMs: l.tMs } : l)) });
    const opened = async (at?: number, line?: number) => {
      const loaded = await loadBoot(1, at, line);
      if (loaded.status !== 'ready') throw new Error('expected a Reels session');
      return loaded.boot.session.cards[0];
    };
    beforeEach(() => {
      songImport.loadReelSong.mockResolvedValue(twice());
      pc.getSongHints.mockResolvedValue(hintsOf(bigLines.map((l) => l.i)));
    });

    it('opens the one asked for, by its number and by its saved time', async () => {
      for (const i of [3, 12]) {
        const saved = (bigLines[i].tMs as number) + 2000 - 600;
        for (const card of [await opened(undefined, i), await opened(saved)]) expect(card).toMatchObject({ type: 'line', key: '1:3', line: { i, tMs: bigLines[i].tMs } });
      }
    });

    it('shows its own English, on the card and in the breakdown', async () => {
      const root = await mount({ songId: 1, line: 12 });
      expect(texts(root)).toContain('Invented PC line 12');
      expect(texts(root)).not.toContain('Invented PC line 3');
      await press(root, 'Breakdown');
      expect(texts(root).filter((t) => t === 'Invented PC line 12').length).toBeGreaterThan(1);
    });
  });

  it("asks for Apple's only where the PC's leaves a Japanese line out", async () => {
    const fill = jest.spyOn(songTranslation, 'fillMissingEnglish').mockResolvedValue(undefined);
    pc.getSongHints.mockResolvedValue(hintsOf([0, 1, 2]));
    await mount({ songId: 1 });
    expect(fill).toHaveBeenLastCalledWith([], expect.anything());
    pc.getSongHints.mockResolvedValue(hintsOf([0, 2]));
    await mount({ songId: 1 });
    expect(fill).toHaveBeenLastCalledWith([1], expect.anything());
    pc.getSongHints.mockResolvedValue(null); // Remove PC English
    await mount({ songId: 1 });
    expect(fill).toHaveBeenLastCalledWith([1], expect.anything());
    fill.mockRestore();
  });

  it("chooses no particle's meaning in the breakdown", async () => {
    const breakdown = jest.spyOn(lineBreakdownModule, 'lineBreakdown');
    pc.getSongHints.mockResolvedValue(hintsOf([0, 1, 2]));
    const root = await mount({ songId: 1 });
    await press(root, 'Breakdown');
    expect(texts(root)).toContain('Invented PC line 0');
    expect(breakdown).toHaveBeenCalled();
    expect(breakdown.mock.calls.every(([, translation]) => translation === null)).toBe(true);
    breakdown.mockClear();
    translations.getSongTranslation.mockResolvedValue(stored('machine', [0, 1, 2]));
    const apple = await mount({ songId: 1 });
    await press(apple, 'Breakdown');
    expect(texts(apple)).toContain('Invented PC line 0');
    expect(breakdown.mock.calls.at(-1)?.[1]).toBe('Invented stored line 0');
  });
});

describe('Reels EN button on the current line', () => {
  const NONE = 'No English for this line';
  const mixedSong = (songId: number): ReelSong => ({
    ...reelSong(null),
    slug: String(songId),
    songId,
    title: `Invented - Song ${songId}`,
    lines: Array.from({ length: 4 }, (_, i) => ({
      i,
      tMs: 10_000 + i * 5000,
      text: `うた${songId}${i}`,
      jp: true,
      repeat: 1,
      firstIndex: i,
      pieces: [piece(songId * 100 + i, `ことば${songId}${i}`, `form ${songId}${i}`)],
    })),
  });
  /** Song 1 has all its English, song 2 none, song 3 some of its lines (its lines pair into phrases: one whole, one half). */
  const englishLines: Record<number, number[]> = { 1: [0, 1, 2, 3], 2: [], 3: [0, 1, 2] };
  const own = (songId: number) => Object.fromEntries(englishLines[songId].map((i) => [i, `Invented English ${songId}:${i}`]));
  const mixed = () => {
    songs.listSongs.mockResolvedValue([{ id: 1 }, { id: 2 }, { id: 3 }]);
    songImport.loadReelSong.mockImplementation(async (id: number) => mixedSong(id));
    translations.getSongTranslation.mockImplementation(async (id: number) =>
      englishLines[id].length ? { songId: id, source: 'lyricstranslate', url: null, title: 'Invented', lines: own(id), matched: 1, total: 4, fetchedAt: '2026-12-21T00:00:00.000Z' } : null,
    );
  };
  const enButtons = (root: { container: TestInstance }) =>
    all(root, (n) => n.props.accessibilityRole === 'button' && (n.props.accessibilityLabel === NONE || String(n.props.accessibilityLabel ?? '').startsWith('English translation')));
  const englishShown = (root: { container: TestInstance }) => texts(root).filter((t) => t.startsWith('Invented English'));

  it.each([true, false])('swiping a mixed feed both ways with EN %s: the button and the text follow the line, the preference stays', async (on) => {
    mixed();
    deviceState.getReelsTranslation.mockResolvedValue(on);
    const root = await mount();
    const seen = new Set<string>();
    const order = [...Array(14).keys()];
    for (const k of [...order, ...order.slice(0, -1).reverse()]) {
      await scrollTo(root, k);
      const card = dataOf(root)[k];
      if (card.type !== 'line') {
        expect(enButtons(root)).toHaveLength(0);
        continue;
      }
      const english = phraseTranslation(card.line, own(Number(card.slug)));
      seen.add(`${card.slug}:${english !== null}`);
      const [en] = enButtons(root);
      expect(enButtons(root)).toHaveLength(1);
      expect(en.props.accessibilityLabel).toBe(english === null ? NONE : `English translation, ${on ? 'on' : 'off'}`);
      expect(en.props.accessibilityState).toEqual({ disabled: english === null, selected: english !== null && on });
      if (english === null) await act(async () => en.props.onClick?.(CLICK));
      else expect(englishShown(root).includes(english)).toBe(on);
      if (!on) expect(englishShown(root)).toEqual([]);
    }
    expect([...seen].sort()).toEqual(['1:true', '2:false', '3:false', '3:true']);
    expect(deviceState.setReelsTranslation).not.toHaveBeenCalled();
  }, 30_000);

  it('an unanswered question has no EN button and no English, right up to the opened card', async () => {
    const song = bigSong(VIDEO);
    songImport.loadReelSong.mockResolvedValue(song);
    translations.getSongTranslation.mockResolvedValue({ songId: 1, source: 'lyricstranslate', url: null, title: 'Invented', lines: Object.fromEntries(bigLines.map((l) => [l.i, `Invented English line ${l.i}`])), matched: 20, total: 20, fetchedAt: '2026-12-21T00:00:00.000Z' });
    const feed = feedOf(song, new Map(), true);
    const at = feed.findIndex((c) => c.type === 'quiz');
    const card = feed[at] as QuizCard;
    const line = `Invented English line ${card.line.i}`;
    const root = await mount({ songId: 1 });
    await scrollTo(root, at);
    const hidden = () => {
      expect(enButtons(root)).toHaveLength(0);
      expect(texts(root)).not.toContain(line);
    };
    hidden();
    await act(async () => choiceNamed(root, gloss(card.answerPiece.gloss)).props.onClick(CLICK));
    hidden();
    await wait(700);
    expect(enButtons(root)[0].props.accessibilityState).toEqual({ disabled: false, selected: true });
    expect(texts(root)).toContain(line);
  });

  it('an opened question with only machine English: the button is dimmed', async () => {
    const song = bigSong(VIDEO);
    songImport.loadReelSong.mockResolvedValue(song);
    translations.getSongTranslation.mockResolvedValue({ songId: 1, source: 'machine', url: null, title: 'Apple Translation', lines: Object.fromEntries(bigLines.map((l) => [l.i, `Invented English line ${l.i}`])), matched: 20, total: 20, fetchedAt: '2026-12-21T00:00:00.000Z' });
    const feed = feedOf(song, new Map(), true);
    const at = feed.findIndex((c) => c.type === 'quiz');
    const root = await mount({ songId: 1 });
    await scrollTo(root, at);
    await pickRight(root, feed[at] as QuizCard);
    expect(enButtons(root)[0].props.accessibilityLabel).toBe(NONE);
    expect(enButtons(root)[0].props.accessibilityState).toEqual({ disabled: true, selected: false });
  });
});

describe('Reels without questions (listening)', () => {
  const Practice = () => (jest.requireMock('@/services/db/practiceLog') as { recordSongAnswer: jest.Mock }).recordSongAnswer;
  const questionsFrom = (root: { container: TestInstance }, from: number) => dataOf(root).slice(from).filter((c) => c.type !== 'line').length;
  const questions = async (root: { container: TestInstance }, on: boolean) => {
    await press(root, 'Settings');
    await toggle(root, 'Questions', on);
    await press(root, 'Close');
    await wait(260);
  };
  async function onBig(entries: [number, string][] = [], videoId: string | null = VIDEO) {
    const knowledge = setKnowledge(entries);
    songImport.loadReelSong.mockResolvedValue(bigSong(videoId));
    Practice().mockClear();
    const root = await mount({ songId: 1 });
    await act(async () => web(root)?.props.onLoadEnd?.());
    const at = dataOf(root).findIndex((c) => c.type === 'quiz');
    expect(at).toBeGreaterThan(0);
    return { root, at, knowledge };
  }

  it('the switch is under Furigana, on to start with', async () => {
    const root = await mount({ songId: 1 });
    await press(root, 'Settings');
    const switches = all(root, (n) => typeof n.props.onChange === 'function' && typeof n.props.accessibilityLabel === 'string');
    expect(switches.map((n) => n.props.accessibilityLabel)).toEqual(['Sound', 'Furigana', 'Questions']);
    expect(switches[2].props.value).toBe(true);
  });

  it('off on a line: the same card stays, no question is left ahead, and refills bring none; on again they come', async () => {
    const { root } = await onBig();
    const before = dataOf(root).slice();
    injectJavaScript.mockClear();
    await questions(root, false);
    expect(dataOf(root)).toHaveLength(before.length);
    expect(dataOf(root)[0]).toBe(before[0]);
    expect(questionsFrom(root, 0)).toBe(0);
    expect(sent().filter((s) => s.includes('seek'))).toEqual([]); // the clip goes on
    // two refills: each word is asked once a session, so this song has questions left for a third
    for (let round = 0; round < 2; round++) {
      const length = dataOf(root).length;
      await scrollTo(root, length - 2);
      expect(dataOf(root).length).toBeGreaterThan(length);
      expect(questionsFrom(root, 0)).toBe(0);
    }
    const here = dataOf(root).length - 8;
    await scrollTo(root, here);
    const current = dataOf(root)[here];
    await questions(root, true);
    expect(dataOf(root)[here]).toBe(current);
    before.forEach((c, n) => n > here && expect(dataOf(root)[n]).toBe(c));
    const length = dataOf(root).length;
    await scrollTo(root, length - 2);
    expect(dataOf(root).length).toBeGreaterThan(length);
    expect(questionsFrom(root, length)).toBeGreaterThan(0); // the batch made after, not only the ones put back
  });

  it('off on an unanswered question: the same line at the same place, as a full line card; on again it stays one and the later questions are the ones they were', async () => {
    const { root, at } = await onBig();
    await scrollTo(root, at);
    const before = dataOf(root).slice();
    const card = before[at] as QuizCard;
    injectJavaScript.mockClear();
    await questions(root, false);
    expect(dataOf(root)).toHaveLength(before.length);
    expect(dataOf(root)[at]).toEqual({ type: 'line', slug: card.slug, line: card.line, key: card.key });
    expect(all(root, (n) => n.props.accessibilityLabel === 'Choices')).toHaveLength(0);
    for (const label of ['Breakdown', 'Save all new words', 'Replay']) expect(hasButton(root, label)).toBe(true);
    expect(sent().filter((s) => s.includes('seek'))).toEqual([]);
    await press(root, 'Save all new words');
    await flush();
    expect(songs.saveSongWord).toHaveBeenCalledWith(expect.objectContaining({ lineText: card.line.text }));
    const line = dataOf(root)[at];
    await questions(root, true);
    expect(dataOf(root)[at]).toBe(line);
    before.forEach((c, n) => n !== at && expect(dataOf(root)[n]).toBe(c));
    expect(songs.recordWordQuiz).not.toHaveBeenCalled();
    expect(Practice()).not.toHaveBeenCalled();
  });

  it('off on a missed question: its line, the miss recorded once, its return a line; on again the return is the question', async () => {
    const { root, at } = await onBig();
    await scrollTo(root, at);
    const card = dataOf(root)[at] as QuizCard;
    const wrong = card.choices.find((c) => gloss(c.gloss) !== gloss(card.answerPiece.gloss)) as SongPiece;
    const plain = dataOf(root).slice();
    await act(async () => choiceNamed(root, gloss(wrong.gloss)).props.onClick(CLICK));
    await flush();
    const before = dataOf(root).slice();
    const back = before.findIndex((c) => !plain.includes(c));
    expect(back).toBeGreaterThan(at);
    await questions(root, false);
    expect(dataOf(root)).toHaveLength(before.length);
    expect(dataOf(root)[at]).toEqual({ type: 'line', slug: card.slug, line: card.line, key: card.key });
    expect(dataOf(root)[back].type).toBe('line');
    expect(questionsFrom(root, at)).toBe(0);
    expect(songs.recordWordQuiz).toHaveBeenCalledTimes(1);
    expect(Practice()).toHaveBeenCalledTimes(1);
    await questions(root, true);
    expect(dataOf(root)[back]).toBe(before[back]);
    expect(dataOf(root)[at].type).toBe('line');
  });

  it('a question already answered and open stays as it is', async () => {
    const { root, at } = await onBig();
    await scrollTo(root, at);
    const card = dataOf(root)[at] as QuizCard;
    await pickRight(root, card);
    await questions(root, false);
    expect(dataOf(root)[at]).toBe(card);
    expect(questionsFrom(root, at + 1)).toBe(0);
  });

  it('a question passed without an answer is its line too, on a swipe back', async () => {
    const { root, at } = await onBig();
    const card = dataOf(root)[at];
    expect(card.type).not.toBe('line');
    await scrollTo(root, at + 1);
    await questions(root, false);
    await scrollTo(root, at);
    expect(dataOf(root)[at]).toMatchObject({ type: 'line', key: card.key });
    expect(questionsFrom(root, 0)).toBe(0);
  });

  it('a word saved on a question is not met again on its line', async () => {
    const { root, at, knowledge } = await onBig();
    songs.saveSongWord.mockImplementation(async (s: { wordId: number }) => {
      knowledge.set(s.wordId, 'learning');
      return { songId: 1, wordId: s.wordId, listId: 7, addedToMyWords: true, addedToList: true, savedLineKey: `k${s.wordId}` };
    });
    await scrollTo(root, at);
    const card = dataOf(root)[at] as QuizCard;
    const other = card.line.pieces.find((p) => p.wordId !== card.answerPiece.wordId) as SongPiece;
    await press(root, `${other.surface}`);
    await wait(OPEN_MS);
    await press(root, 'Save');
    await flush();
    expect(songs.saveSongWord).toHaveBeenCalledTimes(1);
    await questions(root, false);
    const clip = reelClip(bigLines, card.line.i, 0, pieceChars(card.line.pieces), 125_000);
    await send(root, { t: 'state', s: 1 });
    now += 900;
    await send(root, { t: 'time', ms: clip!.startMs + 500 });
    now += 9000;
    await send(root, { t: 'time', ms: clip!.endMs + 100 });
    await flush();
    expect(songs.bumpMeet).not.toHaveBeenCalled();
    // the control: the line's other card does meet it
    const again = dataOf(root).findIndex((c, n) => n > at && c.line.pieces.some((p) => p.wordId === other.wordId));
    expect(again).toBeGreaterThan(at);
    await scrollTo(root, again);
    const next = reelClip(bigLines, dataOf(root)[again].line.i, 0, pieceChars(dataOf(root)[again].line.pieces), 125_000);
    await send(root, { t: 'state', s: 1 });
    now += 900;
    await send(root, { t: 'time', ms: next!.startMs + 500 });
    now += 9000;
    await send(root, { t: 'time', ms: next!.endMs + 100 });
    await flush();
    expect(songs.bumpMeet).toHaveBeenCalledWith(other.wordId);
  });

  it('without a video the line that takes a question\'s place is read aloud', async () => {
    const { root, at } = await onBig([], null);
    await scrollTo(root, at);
    const card = dataOf(root)[at] as QuizCard;
    speech.speakAutomatically.mockClear();
    await press(root, 'Settings');
    expect(speech.speakAutomatically).not.toHaveBeenCalled();
    await toggle(root, 'Questions', false);
    expect(speech.speakAutomatically).toHaveBeenCalledWith(card.line.text);
  });
});

describe('Reels Breakdown: Explain and Like', () => {
  const openBreakdown = async () => {
    const root = await mount();
    await press(root, 'Breakdown');
    return root;
  };
  /** The sheet's heart, not the rail's under it. */
  const sheetPress = async (root: Awaited<ReturnType<typeof mount>>, name: string) => {
    const nodes = all(root, (n) => n.props.accessibilityLabel === name && typeof n.props.onClick === 'function');
    await act(async () => nodes[nodes.length - 1].props.onClick(CLICK));
    await flush();
  };

  it('asks for nothing on opening; without a key, Explain closes the sheet and opens AI help', async () => {
    const root = await openBreakdown();
    expect(explain.explainLine).not.toHaveBeenCalled();
    await press(root, 'Explain');
    expect(explain.explainLine).toHaveBeenCalledWith(expect.objectContaining({ text: lines[0].text, english: null }), 'Invented · Invented - Night', { again: false });
    expect(mockPush).toHaveBeenCalledWith('/ai-help');
    await wait(260);
    expect(hasButton(root, 'Explain')).toBe(false);
    expect(hasButton(root, 'Breakdown')).toBe(true);
    expect(songs.saveSongLine).not.toHaveBeenCalled();
  });

  it('an explained line is kept in Saved lines, with Undo', async () => {
    explain.explainLine.mockResolvedValueOnce(null);
    const root = await openBreakdown();
    await press(root, 'Explain');
    await flush();
    expect(songs.saveSongLine).toHaveBeenCalledWith(expect.objectContaining({ songId: 1, lineText: lines[0].text }));
    expect(said(root)).toContain('Added to Saved lines');
    await press(root, 'Undo');
    expect(songs.removeSongLine).toHaveBeenCalledWith('youtube:v:0:line:aa');
  });

  it('a line already saved is explained without a word about it', async () => {
    explain.explainLine.mockResolvedValueOnce(null);
    songs.saveSongLine.mockResolvedValue({ key: 'youtube:v:0:line:aa', created: false });
    const root = await openBreakdown();
    await press(root, 'Explain');
    await flush();
    expect(said(root)).not.toContain('Added to Saved lines');
  });

  it('Like keeps the line among the liked ones only, and Liked takes it back', async () => {
    const root = await openBreakdown();
    await sheetPress(root, 'Like line');
    expect(liked.likeLine).toHaveBeenCalledWith(expect.objectContaining({ songId: 1, lineText: lines[0].text }));
    expect(songs.saveSongLine).not.toHaveBeenCalled();
    expect(said(root)).toContain('Liked');
    expect(texts(root)).not.toContain('Undo');
    await sheetPress(root, 'Liked, tap to take back');
    expect(liked.unlikeLine).toHaveBeenCalledWith(1, lines[0].text);
    expect(said(root)).toContain('Taken back');
  });

  it('an explained line is not liked', async () => {
    explain.explainLine.mockResolvedValueOnce(null);
    const root = await openBreakdown();
    await press(root, 'Explain');
    await flush();
    expect(liked.likeLine).not.toHaveBeenCalled();
    expect(hasButton(root, 'Like line')).toBe(true);
  });

  it('the heart is on the card too, and a line liked earlier shows it filled', async () => {
    liked.isLiked.mockResolvedValue(true);
    const root = await mount();
    expect(hasButton(root, 'Liked, tap to take back')).toBe(true);
    await press(root, 'Liked, tap to take back');
    expect(liked.unlikeLine).toHaveBeenCalledWith(1, lines[0].text);
    expect(hasButton(root, 'Like line')).toBe(true);
  });
});

describe('Reels of the liked lines', () => {
  const likedLine = (n: number) => ({
    key: `k${n}`,
    // the feed joins そら and つき into one phrase
    text: n === 0 ? lines[0].text : `${lines[1].text} ${lines[2].text}`,
    sourceKind: 'youtube' as const,
    sourceRef: VIDEO,
    sourceTitle: 'Invented · Night',
    startMs: lines[n].tMs,
    endMs: null,
    likedAt: '2026-12-25T00:00:00.000Z',
  });
  const boot = async (from?: string) => {
    const loaded = await loadBoot(undefined, undefined, undefined, { from });
    if (loaded.status !== 'ready') throw new Error(loaded.status);
    return loaded.boot;
  };

  beforeEach(() => {
    songs.listSongs.mockResolvedValue([{ id: 1, videoId: VIDEO, lrclibId: 9 }]);
  });

  it('are plain line cards in the order given, from the one asked for, going round all of them', async () => {
    liked.getLikedLines.mockResolvedValue([likedLine(2), likedLine(0)]);
    const all = await boot();
    expect(all.session.cards.map((c) => [c.type, c.line.text])).toEqual([['line', 'そら つき'], ['line', lines[0].text]]);
    const later = await boot('k0');
    expect(later.session.cards.map((c) => c.line.text)).toEqual([lines[0].text]);
    expect(later.liked?.map((c) => c.line.text)).toEqual(['そら つき', lines[0].text]);
  });

  it('with none that can be found, says so', async () => {
    liked.getLikedLines.mockResolvedValue([{ ...likedLine(0), sourceRef: 'another-one' }]);
    expect(await loadBoot(undefined, undefined, undefined, {})).toEqual({ status: 'noLines', others: true });
  });
});
