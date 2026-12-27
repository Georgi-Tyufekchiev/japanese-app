import { act } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createRoot, type TestInstance } from 'test-renderer';

import { GapGameScreen } from '@/components/songs/gaps/GapGameScreen';
import type { ReelSong } from '@/services/db/songImport';
import type { FeedLine, SongPiece, WordKnowledge } from '@/utils/reelsFeed';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useSegments: () => [] }));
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
jest.mock('@/services/db/explanations', () => ({ getExplanation: jest.fn(async () => null), getFollowUps: jest.fn(async () => []) }));
jest.mock('@/services/explain', () => ({
  explainLine: jest.fn(async () => 'no-key'),
  withContext: async (line: object) => line,
  loadExplain: jest.fn(async () => undefined),
  problemText: () => 'Problem.',
  useExplain: (pick: (state: object) => unknown) => pick({ version: 0, settings: { models: { line: 'gpt-6.2-sol', again: 'claude-opus-5-6', songs: 'gpt-6-luna' } }, keys: {}, busy: new Set() }),
}));
jest.mock('@/services/keptAnswers', () => ({ findKept: jest.fn() }));
jest.mock('@/services/songReviews', () => ({ ...jest.requireActual<object>('@/services/songReviews'), getSongReviewEntries: jest.fn(async () => []) }));
jest.mock('@/services/sfx', () => ({
  prepareSfx: jest.fn(),
  releaseSfx: jest.fn(),
  setSfxEnabled: jest.fn(),
  playHit: jest.fn(),
  playMiss: jest.fn(),
  playClear: jest.fn(),
  playTick: jest.fn(),
}));
jest.mock('@/services/db/songImport', () => ({ loadReelSong: jest.fn() }));
jest.mock('@/services/db/songs', () => ({
  listSongs: jest.fn(),
  getBests: jest.fn(),
  recordBest: jest.fn(),
  recordWordQuiz: jest.fn(async () => undefined),
  bumpMeet: jest.fn(),
  saveSongWord: jest.fn(),
  undoSongWord: jest.fn(),
  setSongOffset: jest.fn(),
  setSongOffsetMarks: jest.fn(),
  getSongLineKey: jest.fn(),
  saveSongLine: jest.fn(),
  removeSongLine: jest.fn(),
  songListName: (song: { artist: string; title: string }) => `${song.artist} · ${song.title}`,
}));
jest.mock('@/services/db/likedLines', () => ({ isLiked: jest.fn(async () => false), likeLine: jest.fn(async () => undefined), unlikeLine: jest.fn(async () => undefined) }));
jest.mock('@/services/db/practiceLog', () => ({ recordSongAnswer: jest.fn(async () => undefined) }));
jest.mock('@/services/db/myWords', () => ({ myWordIdsAmong: jest.fn() }));
jest.mock('@/services/db/songTranslations', () => ({ getSongTranslation: jest.fn() }));
jest.mock('@/services/db/wordStates', () => ({ getWordKnowledge: jest.fn() }));
jest.mock('@/services/db/deviceState', () => ({
  getSongSaveTo: jest.fn(async () => 'song'),
  getGapLevel: jest.fn(),
  getGapSong: jest.fn(),
  getGapSound: jest.fn(),
  getGapVolume: jest.fn(),
  getGapWait: jest.fn(),
  getReelsFurigana: jest.fn(),
  setGapLevel: jest.fn(),
  setGapSong: jest.fn(),
  setGapSound: jest.fn(),
  setGapVolume: jest.fn(),
  setGapWait: jest.fn(),
  setReelsFurigana: jest.fn(),
}));

const songImport = jest.requireMock('@/services/db/songImport') as { loadReelSong: jest.Mock };
const songsDb = jest.requireMock('@/services/db/songs') as Record<
  'listSongs' | 'getBests' | 'recordBest' | 'recordWordQuiz' | 'bumpMeet' | 'saveSongWord' | 'undoSongWord' | 'setSongOffset' | 'setSongOffsetMarks' | 'getSongLineKey' | 'saveSongLine' | 'removeSongLine',
  jest.Mock
>;
const myWords = jest.requireMock('@/services/db/myWords') as { myWordIdsAmong: jest.Mock };
const translations = jest.requireMock('@/services/db/songTranslations') as { getSongTranslation: jest.Mock };
const wordStates = jest.requireMock('@/services/db/wordStates') as { getWordKnowledge: jest.Mock };
const practiceLog = jest.requireMock('@/services/db/practiceLog') as { recordSongAnswer: jest.Mock };
const deviceState = jest.requireMock('@/services/db/deviceState') as Record<string, jest.Mock>;
const sfx = jest.requireMock('@/services/sfx') as Record<'playHit' | 'playMiss' | 'playClear' | 'playTick', jest.Mock>;
const kept = jest.requireMock('@/services/keptAnswers') as { findKept: jest.Mock };
const wordings = jest.requireMock('@/services/songReviews') as { getSongReviewEntries: jest.Mock };
const injectJavaScript = (globalThis as unknown as { __webViewInject: jest.Mock }).__webViewInject;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CLICK = { stopPropagation: () => undefined, nativeEvent: {} };
const VIDEO = 'dQw4w9WgXcQ';
const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

// Invented lines. Word 1 (the first line) and 3 (the second) are being learned: they are the gaps; the rest are known.
const piece = (id: number, surface: string, gloss: string): SongPiece => ({
  surface,
  reading: null,
  kind: 'word',
  wordId: id,
  gloss,
  furigana: [{ text: surface, reading: null }],
});
const lines: FeedLine[] = [
  { i: 0, tMs: 10_000, text: 'あおぞら そらいろ', jp: true, repeat: 1, firstIndex: 0, pieces: [piece(1, 'あおぞら', 'blue sky'), piece(2, 'そらいろ', 'sky blue')] },
  { i: 1, tMs: 15_000, text: 'ひかり ゆうやけ', jp: true, repeat: 1, firstIndex: 1, pieces: [piece(3, 'ひかり', 'light'), piece(4, 'ゆうやけ', 'sunset')] },
  { i: 2, tMs: 20_000, text: 'くもり うみなり', jp: true, repeat: 1, firstIndex: 2, pieces: [piece(5, 'くもり', 'cloudy'), piece(6, 'うみなり', 'sea sound')] },
];
const reelSong = (songId: number, title: string, videoId: string | null): ReelSong => ({
  slug: String(songId),
  songId,
  artist: 'Invented',
  title,
  durationSec: 30,
  synced: true,
  videoId,
  offsetMs: null,
  listId: null,
  lines,
});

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
/**
 * Lets the screen's timers run, on Jest's clock: the countdown sets each step from the one before, so a real wait with a
 * little to spare lost the race on a busy machine.
 */
const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const labelled = (root: Root, prefix: string) => all(root, (n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(prefix));
/** The top bar's count of right answers. */
const rightOf = (root: Root): number => Number(texts(root).join('\n').match(/^(\d+) right$/m)?.[1]);

const roots: { unmount: () => void }[] = [];
async function mount(props: Partial<React.ComponentProps<typeof GapGameScreen>> = {}) {
  const root = createRoot();
  roots.push(root);
  await act(async () => {
    root.render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <GapGameScreen focused onBack={() => undefined} {...props} />
      </SafeAreaProvider>,
    );
  });
  await wait(40);
  return root;
}

let now = 1_000_000;
let know = new Map<number, WordKnowledge>();
afterEach(async () => {
  await act(async () => roots.splice(0).forEach((r) => r.unmount()));
  jest.useRealTimers();
});
beforeEach(() => {
  practiceLog.recordSongAnswer.mockClear();
  jest.restoreAllMocks();
  // Before the Date.now spy, which the tests move by hand.
  jest.useFakeTimers();
  (jest.requireActual('react-native') as typeof import('react-native')).AccessibilityInfo.isReduceMotionEnabled = jest.fn(() => Promise.resolve(false));
  now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  injectJavaScript.mockClear();
  Object.values(songsDb).forEach((m) => (m as Partial<jest.Mock>).mockReset?.());
  songsDb.getSongLineKey.mockResolvedValue(null);
  songsDb.saveSongLine.mockImplementation(async (save: { lineText: string }) => ({ key: `line:${save.lineText}`, created: true }));
  songsDb.removeSongLine.mockResolvedValue(undefined);
  songsDb.recordWordQuiz.mockResolvedValue(undefined);
  Object.values(deviceState).forEach((m) => m.mockReset());
  Object.values(sfx).forEach((m) => m.mockClear());
  songsDb.listSongs.mockResolvedValue([{ id: 1 }, { id: 2 }]);
  songsDb.getBests.mockResolvedValue(new Map([[1, 83]]));
  songsDb.setSongOffset.mockResolvedValue(undefined);
  songsDb.setSongOffsetMarks.mockReset().mockResolvedValue(undefined);
  songImport.loadReelSong.mockReset();
  songImport.loadReelSong.mockImplementation(async (id: number) => (id === 1 ? reelSong(1, 'Invented - Night Text', null) : reelSong(2, 'Invented - Night Video', VIDEO)));
  know = new Map<number, WordKnowledge>([[1, 'learning'], [2, 'known'], [3, 'learning'], [4, 'known'], [5, 'known'], [6, 'known']]);
  wordStates.getWordKnowledge.mockReset();
  wordStates.getWordKnowledge.mockImplementation(async () => new Map(know));
  songsDb.recordBest.mockResolvedValue(true);
  songsDb.bumpMeet.mockResolvedValue(1);
  songsDb.saveSongWord.mockImplementation(async (save: { songId: number; wordId: number }) => {
    know.set(save.wordId, 'learning');
    return { songId: save.songId, wordId: save.wordId, listId: 7, addedToMyWords: true, addedToList: true, savedLineKey: `line-${save.wordId}` };
  });
  songsDb.undoSongWord.mockImplementation(async (receipt: { wordId: number }) => {
    know.set(receipt.wordId, 'new');
  });
  kept.findKept.mockReset().mockResolvedValue({ exact: null, others: [], covered: false });
  wordings.getSongReviewEntries.mockReset().mockResolvedValue([]);
  translations.getSongTranslation.mockReset();
  translations.getSongTranslation.mockResolvedValue(null);
  myWords.myWordIdsAmong.mockReset();
  myWords.myWordIdsAmong.mockResolvedValue(new Set<number>());
  deviceState.getGapLevel.mockResolvedValue('one');
  deviceState.getGapSong.mockResolvedValue(null);
  deviceState.getGapSound.mockResolvedValue(true);
  deviceState.getGapVolume.mockImplementation(async (fallback: number) => fallback);
  deviceState.getGapWait.mockResolvedValue(true);
  deviceState.getReelsFurigana.mockResolvedValue(true);
  deviceState.getSongSaveTo.mockResolvedValue('song');
  for (const key of Object.keys(deviceState)) if (key.startsWith('set')) deviceState[key].mockResolvedValue(undefined);
});

describe('Gap game start', () => {
  it('shows the songs with their best as a percentage and Play, and nothing else to choose', async () => {
    const root = await mount();
    const strings = texts(root);
    expect(strings).toContain('Gap game');
    expect(strings).toContain('Night Text');
    expect(strings).toContain('Night Video');
    expect(strings.join(' ')).toContain('Best 83%');
    // the chosen song says it all itself: artist, gaps, best and that it has no video; nothing repeats under Play
    expect(strings).toEqual(expect.arrayContaining(['Chosen song', 'Invented', '3 gaps · Best 83% · No video']));
    for (const label of ['Read', 'Listen', 'Meaning', 'Mix', 'One', 'All']) expect(find(root, label)).toHaveLength(0);
    await press(root, 'Night Video, Invented');
    expect(deviceState.setGapSong).toHaveBeenCalledWith(2);
  });

  it('opens with the song asked for', async () => {
    const root = await mount({ songId: 2 });
    expect(all(root, (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel?.startsWith('Night Video') && n.props.accessibilityState?.checked).length).toBe(1);
  });

  it('More gaps in the settings makes every word that can be a gap', async () => {
    const root = await mount({ songId: 2 });
    expect(texts(root).join(' ')).toContain('3 gaps');
    await press(root, 'Settings');
    const [toggle] = all(root, (n) => n.props.accessibilityLabel === 'More gaps' && typeof n.props.onChange === 'function');
    await act(async () => toggle.props.onChange({ nativeEvent: { value: true } }));
    expect(deviceState.setGapLevel).toHaveBeenCalledWith('all');
    expect(texts(root).join(' ')).not.toContain(' 3 gaps');
  });

  it('with no songs says so and goes back', async () => {
    songsDb.listSongs.mockResolvedValue([]);
    const back = jest.fn();
    const root = await mount({ onBack: back });
    expect(texts(root)).toContain('No songs yet');
    await press(root, 'Back to Songs');
    expect(back).toHaveBeenCalled();
  });

  it('inside the Songs tab: no Close, no title, Play hands the picks on instead of starting', async () => {
    const onPlay = jest.fn();
    const root = await mount({ embedded: { onPlay, onAddSongs: () => undefined } });
    expect(find(root, 'Close')).toHaveLength(0);
    expect(texts(root)).not.toContain('Gap game');
    expect(find(root, 'Settings').length).toBeGreaterThan(0);
    await press(root, 'Night Video, Invented');
    await press(root, 'Play');
    expect(onPlay).toHaveBeenCalledWith({ songId: 2, level: 'one' });
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(0);
  });

  it('inside the Songs tab with no songs: a button to add some', async () => {
    songsDb.listSongs.mockResolvedValue([]);
    const onAddSongs = jest.fn();
    const root = await mount({ embedded: { onPlay: () => undefined, onAddSongs } });
    await press(root, 'Add songs');
    expect(onAddSongs).toHaveBeenCalled();
  });

  it('opened to play (from the tab): the round starts at once with the level given; leaving goes back', async () => {
    const back = jest.fn();
    const root = await mount({ songId: 1, level: 'all', autoPlay: true, onBack: back });
    expect(find(root, 'Play')).toHaveLength(0);
    await press(root, 'Back to songs');
    expect(back).toHaveBeenCalled();
  });

  it('the gear opens the settings: switches, volume steps', async () => {
    const root = await mount();
    await press(root, 'Settings');
    expect(texts(root)).toContain('Wait for me');
    expect(texts(root)).toContain('Furigana');
    expect(texts(root)).toContain('Sound effects');
    expect(texts(root)).toContain('Video volume');
    await press(root, 'Increase volume');
    expect(deviceState.setGapVolume).toHaveBeenCalledWith(30);
  });

  it('opens the settings as the phone\'s own sheet on the start, and as the dark sheet with its Close over the player', async () => {
    const root = await mount({ embedded: { onPlay: () => undefined, onAddSongs: () => undefined } });
    await press(root, 'Settings');
    expect(texts(root)).toContain('Wait for me');
    expect(find(root, 'Close')).toHaveLength(0);

    const player = await mount({ songId: 1, autoPlay: true });
    await press(player, 'Settings');
    expect(texts(player)).toContain('Wait for me');
    expect(find(player, 'Close').length).toBeGreaterThan(0);
  });
});

describe('Gap game in text mode', () => {
  it('tells the reels of a miss, so the next session brings the word back; a hit writes nothing there', async () => {
    const hit = await mount();
    await press(hit, 'Play');
    await wait(40);
    await press(hit, 'あおぞら');
    expect(songsDb.recordWordQuiz).not.toHaveBeenCalled();

    const miss = await mount();
    await press(miss, 'Play');
    await wait(40);
    const wrong = ['ひかり', 'ゆうやけ', 'くもり', 'うみなり'].find((s) => find(miss, s).length > 0) as string;
    await press(miss, wrong);
    expect(songsDb.recordWordQuiz.mock.calls.map((c) => c.slice(1))).toEqual([[false, expect.any(Number)]]);
  });

  it('shows a line with a gap and four choices; a right answer counts and shows the word card', async () => {
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(0);
    // the line's other word is on screen; the gap word is only in the choices
    expect(texts(root)).toContain('そらいろ');
    const choices = ['あおぞら', 'ひかり', 'ゆうやけ', 'くもり', 'うみなり'].filter((s) => find(root, s).length > 0);
    expect(choices.length).toBe(4);
    expect(choices).toContain('あおぞら');
    expect(rightOf(root)).toBe(0);
    await press(root, 'あおぞら');
    expect(sfx.playHit).toHaveBeenCalledTimes(1);
    expect(rightOf(root)).toBe(1);
    // the day counts for the streak
    expect(practiceLog.recordSongAnswer.mock.calls.map((c) => c[1])).toEqual([true]);
    // the buttons show right for a moment, then the word card
    now += 1000;
    await wait(420);
    const card = all(root, (n) => n.props.accessibilityHint === 'Closes the word');
    expect(card.length).toBe(1);
    expect(texts(card[0])).toContain('blue sky');
    // the filled gap shows the answer in the line
    expect(texts(root).filter((s) => s === 'あおぞら').length).toBeGreaterThan(1);
    // Next line, then the second line's gap
    await press(root, 'Next line');
    expect(texts(root)).toContain('ゆうやけ');
  });

  it('a wrong answer is a miss: not counted, a Miss, the answer still taught', async () => {
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    const wrong = ['ひかり', 'ゆうやけ', 'くもり', 'うみなり'].find((s) => find(root, s).length > 0) as string;
    await press(root, wrong);
    expect(sfx.playMiss).toHaveBeenCalledTimes(1);
    expect(sfx.playHit).not.toHaveBeenCalled();
    expect(rightOf(root)).toBe(0);
    expect(texts(root)).toContain('Miss');
    expect(texts(root)).toContain('Missed, あおぞら');
    now += 1000;
    await wait(700);
    const card = all(root, (n) => n.props.accessibilityHint === 'Closes the word');
    expect(card.length).toBe(1);
    expect(texts(card[0])).toContain('blue sky');
    // Skip is for a gap not answered yet; the answered line goes on with Next line
    expect(find(root, 'Next line').length).toBe(1);
  });

  it('Skip line lets the gap go and X goes back to the start screen', async () => {
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    await press(root, 'Skip line');
    expect(find(root, 'Next line').length).toBe(1);
    expect(practiceLog.recordSongAnswer).not.toHaveBeenCalled(); // let go is not answered
    await press(root, 'Back to songs');
    expect(texts(root)).toContain('Gap game');
    expect(find(root, 'Play').length).toBe(1);
  });

  it('plays through the last line to the end panel with how many were right', async () => {
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    for (let n = 0; n < 3; n += 1) {
      await press(root, 'Skip line');
      await press(root, 'Next line');
    }
    // the missed words come first as a quick review; skipping it shows the end
    expect(texts(root)).toContain('Quick review');
    await press(root, 'Skip review');
    expect(find(root, 'Play again').length).toBe(1);
    expect(find(root, 'Back to songs').length).toBeGreaterThan(0);
    expect(labelled(root, '0 of 3 right').length).toBe(1);
  });
});

describe('Gap game with a video', () => {
  it('a player that fails (or never gets ready) hands the song over as text at once, with a note', async () => {
    deviceState.getGapSong.mockResolvedValue(2);
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    const web = all(root, (n) => n.type === 'WebView')[0];
    await act(async () => web.props.onMessage({ nativeEvent: { data: JSON.stringify({ t: 'error', code: 152, text: 'player error' }) } }));
    await wait(40);
    // the player is gone, the round runs as text: the choices and a way to go on are there, nothing waits for a video
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(0);
    expect(all(root, (n) => n.props.accessibilityLabel === 'Loading the video')).toHaveLength(0);
    expect(texts(root)).toContain('The video could not play');
    expect(find(root, 'Skip line').length + find(root, 'Next line').length).toBeGreaterThan(0);
  });
  it('mounts the player, waits for it, counts 3-2-1 and starts the video from the top', async () => {
    deviceState.getGapSong.mockResolvedValue(2);
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    const web = all(root, (n) => n.type === 'WebView');
    expect(web).toHaveLength(1);
    expect(all(root, (n) => n.props.accessibilityLabel === 'Loading the video').length).toBe(1);
    await act(async () => web[0].props.onLoadEnd());
    // no choices before the round runs, no Replay line yet
    expect(find(root, 'Replay line').length).toBe(0);
    await act(async () => web[0].props.onMessage({ nativeEvent: { data: JSON.stringify({ t: 'ready' }) } }));
    await wait(20);
    expect(all(root, (n) => n.props.accessibilityLabel === '3').length).toBe(1);
    expect(sfx.playTick).toHaveBeenCalledWith(false);
    await wait(2500);
    expect(sfx.playTick).toHaveBeenCalledWith(true);
    expect(injectJavaScript.mock.calls.map((c) => String(c[0])).some((js) => js.includes('seek(0)'))).toBe(true);
    expect(injectJavaScript.mock.calls.map((c) => String(c[0])).some((js) => js.includes('play()'))).toBe(true);
    expect(disabled(root, 'Replay line')).toBe(true);
    // the clock: the first line starts at 10 s, so its gap and buttons appear
    await act(async () => web[0].props.onMessage({ nativeEvent: { data: JSON.stringify({ t: 'time', ms: 10_500 }) } }));
    expect(texts(root)).toContain('そらいろ');
    expect(find(root, 'あおぞら').length).toBe(1);
    expect(find(root, 'Replay line').length).toBe(1);
  });
  it('waits at the end of the line, takes the answer, shows the word card and then sings the line again', async () => {
    deviceState.getGapSong.mockResolvedValue(2);
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    const web = all(root, (n) => n.type === 'WebView')[0];
    const message = (o: object) => act(async () => web.props.onMessage({ nativeEvent: { data: JSON.stringify(o) } }));
    await act(async () => web.props.onLoadEnd());
    await message({ t: 'ready' });
    await wait(2600);
    await message({ t: 'time', ms: 10_500 });
    injectJavaScript.mockClear();
    await message({ t: 'time', ms: 16_000 });
    expect(texts(root)).toContain('Your turn');
    const calls = () => injectJavaScript.mock.calls.map((c) => String(c[0]));
    expect(calls().some((js) => js.includes('kp.pause()'))).toBe(true);
    await press(root, 'あおぞら');
    expect(rightOf(root)).toBe(1);
    injectJavaScript.mockClear();
    now += 1000;
    await wait(1000);
    // from 0.6 s before the line, and it plays on; the word card is still up
    expect(calls()).toEqual(expect.arrayContaining(['window.kp&&window.kp.seek(9.4);true;', 'window.kp&&window.kp.play();true;']));
    expect(all(root, (n) => n.props.accessibilityHint === 'Closes the word')).toHaveLength(1);
    injectJavaScript.mockClear();
    now += 1000;
    await message({ t: 'time', ms: 9_400 });
    now += 5000;
    await message({ t: 'time', ms: 14_500 });
    await message({ t: 'time', ms: 15_200 });
    expect(calls().some((js) => js.includes('kp.pause()') || js.includes('seek('))).toBe(false);
    expect(find(root, 'ひかり')).toHaveLength(1); // the next line is asked
    expect(texts(root)).not.toContain('Your turn');
  }, 15_000);
  it('held (the app away): the video is paused, nothing starts it until Play, and a video that plays anyway is paused again', async () => {
    const handlers: ((state: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, fn: (state: string) => void) => {
      handlers.push(fn);
      return { remove: () => undefined };
    }) as unknown as typeof AppState.addEventListener);
    deviceState.getGapSong.mockResolvedValue(2);
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    const web = all(root, (n) => n.type === 'WebView')[0];
    const message = (o: object) => act(async () => web.props.onMessage({ nativeEvent: { data: JSON.stringify(o) } }));
    await act(async () => web.props.onLoadEnd());
    await message({ t: 'ready' });
    await wait(2600);
    await message({ t: 'time', ms: 10_500 });
    await message({ t: 'time', ms: 16_000 });
    const calls = () => injectJavaScript.mock.calls.map((c) => String(c[0]));
    // the video is not playing: our own cover is over it, YouTube's overlay is not seen
    expect(all(root, (n) => n.props.testID === 'video-cover').length).toBe(1);
    await message({ t: 'state', s: 1 });
    expect(all(root, (n) => n.props.testID === 'video-cover').length).toBe(0);
    await press(root, 'あおぞら');
    injectJavaScript.mockClear();
    await act(async () => handlers.forEach((fn) => fn('background')));
    expect(find(root, 'Play')).toHaveLength(1);
    expect(calls().some((js) => js.includes('kp.pause()'))).toBe(true);
    // the word card gives way while the screen is held: the round must not start the video
    injectJavaScript.mockClear();
    now += 1000;
    await wait(2300);
    expect(calls().some((js) => js.includes('kp.play()'))).toBe(false);
    // a video that reports playing while held is paused again
    await message({ t: 'state', s: 1 });
    expect(calls().some((js) => js.includes('kp.pause()'))).toBe(true);
    await message({ t: 'state', s: 2 });
    injectJavaScript.mockClear();
    await press(root, 'Play');
    expect(find(root, 'Pause')).toHaveLength(1);
    expect(calls().some((js) => js.includes('kp.play()'))).toBe(true);
  }, 15_000);

  /** A running video round, 16 s in: the first line's gap is answered before its pause, the video should be playing. */
  async function running() {
    deviceState.getGapSong.mockResolvedValue(2);
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    const web = all(root, (n) => n.type === 'WebView')[0];
    const message = (o: object) => act(async () => web.props.onMessage({ nativeEvent: { data: JSON.stringify(o) } }));
    await act(async () => web.props.onLoadEnd());
    await message({ t: 'ready' });
    await wait(2600);
    await message({ t: 'state', s: 1 });
    const calls = () => injectJavaScript.mock.calls.map((c) => String(c[0]));
    return { root, message, calls };
  }

  it('a video that stops by itself mid-round is told to play, once', async () => {
    const { message, calls } = await running();
    await message({ t: 'time', ms: 10_500 });
    injectJavaScript.mockClear();
    await message({ t: 'state', s: 2 }); // the audio session was taken from it
    expect(calls().filter((js) => js.includes('kp.play()'))).toHaveLength(1);
    await message({ t: 'state', s: 2 });
    expect(calls().filter((js) => js.includes('kp.play()'))).toHaveLength(1);
  }, 15_000);

  it('the pause we asked for at the line end is left alone', async () => {
    const { message, calls } = await running();
    await message({ t: 'time', ms: 10_500 });
    await message({ t: 'time', ms: 16_000 });
    injectJavaScript.mockClear();
    await message({ t: 'state', s: 2 });
    expect(calls().some((js) => js.includes('kp.play()'))).toBe(false);
  }, 15_000);

  it('a length learnt mid-round moves the video along with the lyrics, and a report from before the seek is ignored', async () => {
    const { root, message, calls } = await running();
    await message({ t: 'time', ms: 10_500 });
    injectJavaScript.mockClear();
    await message({ t: 'duration', sec: 42 }); // the song is 30 s: 12 s of intro
    expect(calls()).toContain('window.kp&&window.kp.seek(22.5);true;');
    await message({ t: 'time', ms: 10_600 }); // where it was: not taken as lyric time -1.4 s
    expect(texts(root)).toContain('そらいろ');
    expect(find(root, 'あおぞら').length).toBe(1);
  }, 15_000);

  it('Replay line plays the clip once more and stops at its end; the gap is still open, so it is the learner\'s turn', async () => {
    const { root, message, calls } = await running();
    await message({ t: 'time', ms: 10_500 });
    injectJavaScript.mockClear();
    await press(root, 'Replay line');
    const seek = calls().find((js) => js.includes('seek('));
    expect(seek).toBe('window.kp&&window.kp.seek(9.4);true;');
    expect(calls().some((js) => js.includes('kp.play()'))).toBe(true);
    expect(button(root, 'Replay line').props['aria-disabled'] ?? button(root, 'Replay line').props.accessibilityState?.disabled).toBeTruthy();
    injectJavaScript.mockClear();
    now += 1000;
    await message({ t: 'time', ms: 11_000 });
    expect(calls().some((js) => js.includes('kp.pause()'))).toBe(false);
    now += 5000;
    await message({ t: 'time', ms: 16_000 });
    expect(calls().some((js) => js.includes('kp.pause()'))).toBe(true);
    expect(texts(root)).toContain('Your turn');
  }, 15_000);

  it('a missed line is sung again too; asked for while the app is away, it starts at Play', async () => {
    const handlers: ((state: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, fn: (state: string) => void) => {
      handlers.push(fn);
      return { remove: () => undefined };
    }) as unknown as typeof AppState.addEventListener);
    const { root, message, calls } = await running();
    await message({ t: 'time', ms: 10_500 });
    await message({ t: 'time', ms: 16_000 });
    const wrong = ['ひかり', 'ゆうやけ', 'くもり', 'うみなり'].find((s) => find(root, s).length > 0) as string;
    await press(root, wrong);
    await act(async () => handlers.forEach((fn) => fn('background')));
    injectJavaScript.mockClear();
    now += 1000;
    await wait(1400);
    // the round itself waits: nothing is sought or played while held
    expect(calls().some((js) => js.includes('seek(') || js.includes('kp.play()'))).toBe(false);
    await press(root, 'Play');
    expect(calls()).toEqual(expect.arrayContaining(['window.kp&&window.kp.seek(9.4);true;', 'window.kp&&window.kp.play();true;']));
  }, 15_000);

  it('Settings hold the video; Timing moves the lyrics and stores the offset; closing goes on', async () => {
    const { root, message, calls } = await running();
    await message({ t: 'time', ms: 10_500 });
    injectJavaScript.mockClear();
    await press(root, 'Settings');
    expect(calls().some((js) => js.includes('kp.pause()'))).toBe(true);
    await press(root, 'Increase volume');
    expect(calls().some((js) => js.includes('setVolume(30)'))).toBe(true);
    await press(root, 'Timing');
    expect(texts(root)).toContain('0 s');
    await press(root, 'Later by half a second');
    expect(songsDb.setSongOffset).toHaveBeenLastCalledWith(2, 500);
    expect(texts(root)).toContain('+0.5 s');
    // the song plays on for the sheet and the round stays where it was
    expect(calls()).toContain('window.kp&&window.kp.play();true;');
    now += 1000;
    await message({ t: 'state', s: 1 });
    await message({ t: 'time', ms: 13_000 });
    const lines = all(root, (n) => String(n.props.accessibilityLabel ?? '').startsWith('Sung now:'));
    await act(async () => lines[0].props.onClick(CLICK));
    expect(songsDb.setSongOffset).toHaveBeenLastCalledWith(2, 3000); // the first line's own time is 10 s
    injectJavaScript.mockClear();
    await press(root, 'Close');
    await wait(260);
    expect(calls()).toContain('window.kp&&window.kp.seek(13.5);true;'); // 10.5 s in the lyrics
    expect(calls().some((js) => js.includes('kp.play()'))).toBe(true);
  }, 15_000);

  it('turning Wait for me off while it waits lets the video go on when the sheet closes', async () => {
    const { root, message, calls } = await running();
    await message({ t: 'time', ms: 10_500 });
    await message({ t: 'time', ms: 16_000 });
    expect(texts(root)).toContain('Your turn');
    await press(root, 'Settings');
    const [toggle] = all(root, (n) => n.props.accessibilityLabel === 'Wait for me' && typeof n.props.onChange === 'function');
    await act(async () => toggle.props.onChange({ nativeEvent: { value: false } }));
    expect(deviceState.setGapWait).toHaveBeenCalledWith(false);
    injectJavaScript.mockClear();
    await press(root, 'Close');
    await wait(260);
    expect(texts(root)).not.toContain('Your turn');
    expect(calls().some((js) => js.includes('kp.play()'))).toBe(true);
  }, 15_000);

  it('a sheet opened during the countdown stops it; it counts from 3 again when the sheet closes', async () => {
    deviceState.getGapSong.mockResolvedValue(2);
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    const web = all(root, (n) => n.type === 'WebView')[0];
    await act(async () => web.props.onLoadEnd());
    await act(async () => web.props.onMessage({ nativeEvent: { data: JSON.stringify({ t: 'ready' }) } }));
    await wait(900);
    expect(labelled(root, '2')).toHaveLength(1);
    await press(root, 'Settings');
    await wait(900);
    expect(['1', '2', '3'].flatMap((n) => all(root, (x) => x.props.accessibilityLabel === n))).toHaveLength(0);
    expect(sfx.playTick).not.toHaveBeenCalledWith(true);
    await press(root, 'Close');
    await wait(260);
    expect(all(root, (n) => n.props.accessibilityLabel === '3')).toHaveLength(1);
  }, 15_000);

  it('Replay on an answered line goes back to its start and plays on, with no stop at its end', async () => {
    const { root, message, calls } = await running();
    await message({ t: 'time', ms: 10_500 });
    await press(root, 'あおぞら');
    injectJavaScript.mockClear();
    await press(root, 'Replay line');
    expect(calls()).toEqual(expect.arrayContaining(['window.kp&&window.kp.seek(9.4);true;', 'window.kp&&window.kp.play();true;']));
    injectJavaScript.mockClear();
    now += 1000;
    await message({ t: 'time', ms: 9_400 });
    now += 8000;
    await message({ t: 'time', ms: 16_000 });
    expect(calls().some((js) => js.includes('kp.pause()'))).toBe(false);
  }, 15_000);
});

describe('Gap game Like and Pause', () => {
  const textRound = async () => {
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    return root;
  };

  it('Like keeps the line among the liked ones, and takes it back', async () => {
    const liked = jest.requireMock('@/services/db/likedLines') as Record<'likeLine' | 'unlikeLine', jest.Mock>;
    const root = await textRound();
    await press(root, 'Like line');
    await wait(20);
    expect(liked.likeLine).toHaveBeenCalledWith(expect.objectContaining({ songId: 1, lineText: lines[0].text }));
    expect(songsDb.saveSongLine).not.toHaveBeenCalled();
    expect(texts(root)).toContain('Liked');
    await press(root, 'Liked, tap to take back');
    await wait(20);
    expect(liked.unlikeLine).toHaveBeenCalledWith(1, lines[0].text);
    expect(find(root, 'Like line')).toHaveLength(1);
  });

  it('as text: Breakdown only on an answered line, and the way back through the lines', async () => {
    const root = await textRound();
    expect(find(root, 'Breakdown')).toHaveLength(0);
    expect(disabled(root, 'Previous line')).toBe(true);
    await press(root, 'あおぞら');
    now += 1000;
    await wait(2500);
    await press(root, 'Breakdown');
    await wait(40);
    expect(texts(root)).toContain('1 of 1');
    await press(root, 'Close');
    await wait(260);
    expect(texts(root)).not.toContain('1 of 1');
    await press(root, 'Next line'); // the second line's gap is open now
    expect(find(root, 'Breakdown')).toHaveLength(0);
    expect(find(root, 'Skip line')).toHaveLength(1);
    await press(root, 'Previous line');
    expect(find(root, 'Skip line')).toHaveLength(0); // answered: nothing is asked again
    expect(rightOf(root)).toBe(1);
    await press(root, 'Next line');
    expect(find(root, 'Skip line')).toHaveLength(1);
  });

  const english = (a: string, b: string, c: string) => translations.getSongTranslation.mockResolvedValue({ source: 'paste', lines: { 0: a, 1: b, 2: c } });
  async function answeredFirst() {
    const root = await textRound();
    await press(root, 'あおぞら');
    now += 1000;
    await wait(420);
    return root;
  }
  const openBreakdown = async (root: Root) => {
    now += 1000;
    await wait(2500);
    await press(root, 'Breakdown');
    await wait(400);
  };

  it('shows the learner’s wording on the answer card and in the Breakdown sheet', async () => {
    english('Sky.', 'Light.', 'Cloud.');
    wordings.getSongReviewEntries.mockResolvedValue([{
      songId: 1, key: 'k', basis: 'b', i: 0, text: lines[0].text, title: 'Invented · Invented - Night Text', startMs: 10_000, before: [], after: [],
      original: 'Sky.', english: 'My sky', target: null, review: null,
      decision: { key: 'k', revision: 'root>1', kind: 'manual', text: 'My sky', basis: 'b', dismissed: null },
    }]);
    const root = await answeredFirst();
    expect(texts(root)).toContain('My sky');
    expect(texts(root)).not.toContain('Sky.');
    await openBreakdown(root);
    expect(texts(root)).toContain('1 of 1');
    expect(texts(root).filter((t) => t === 'My sky').length).toBeGreaterThan(0);
    expect(texts(root)).not.toContain('Sky.');
    expect(texts(root)).toContain('Your wording');
  });

  it('shows the phrase’s kept answer for a line inside it, with nothing to pay for', async () => {
    english('Both.', 'Both.', 'Cloud.');
    const phrase = `${lines[0].text} ${lines[1].text}`;
    const answer = { key: 'k', text: phrase, body: ['About the phrase.'], compare: [], remember: '', unsure: false, model: 'm', createdAt: '2025-12-24' };
    kept.findKept.mockImplementation(async (text: string) => (text === phrase ? { exact: answer, others: [], covered: true } : { exact: null, others: [], covered: false }));
    const root = await answeredFirst();
    await openBreakdown(root);
    expect(texts(root)).toContain(phrase);
    expect(labelled(root, 'About the phrase.').length).toBeGreaterThan(0);
    expect(find(root, 'Explain')).toHaveLength(0);
    expect(find(root, '✦ Explain')).toHaveLength(0);
  });

  const SEEK = (sec: number) => `window.kp&&window.kp.seek(${sec});true;`;
  const PLAY = 'window.kp&&window.kp.play();true;';

  it('back to an answered line: it plays on without a question, and the open one after it is asked', async () => {
    const { root, message, calls } = await videoRound();
    await message({ t: 'time', ms: 10_500 });
    await press(root, 'あおぞら');
    now += 1000;
    await wait(420);
    await message({ t: 'time', ms: 16_000 }); // sung to its end, then once more
    now += 1000;
    await message({ t: 'time', ms: 9_500 });
    now += 1000;
    await message({ t: 'time', ms: 15_300 }); // the second line, its gap open
    expect(find(root, 'ひかり')).toHaveLength(1);
    injectJavaScript.mockClear();
    await press(root, 'Previous line');
    expect(calls()).toEqual(expect.arrayContaining([SEEK(9.4), PLAY]));
    expect(find(root, 'ひかり')).toHaveLength(0);
    now += 1000;
    await message({ t: 'time', ms: 9_600 });
    injectJavaScript.mockClear();
    now += 1000;
    await message({ t: 'time', ms: 14_900 });
    now += 1000;
    await message({ t: 'time', ms: 15_300 });
    expect(calls().some((js) => js.includes('kp.pause()') || js.includes('seek('))).toBe(false);
    expect(find(root, 'ひかり')).toHaveLength(1);
    expect(texts(root)).not.toContain('Missed');
    now += 5000;
    await message({ t: 'time', ms: 21_000 });
    expect(texts(root)).toContain('Your turn');
  }, 15_000);

  it('paused, the lines are gone through standing still; Play sings the one on screen', async () => {
    const { root, message, calls } = await videoRound();
    await message({ t: 'time', ms: 10_500 });
    await press(root, 'Pause');
    injectJavaScript.mockClear();
    await press(root, 'Next line');
    expect(find(root, 'ひかり')).toHaveLength(1);
    expect(calls()).toContain(SEEK(14.4));
    expect(calls()).not.toContain(PLAY);
    await press(root, 'Previous line');
    expect(find(root, 'あおぞら')).toHaveLength(1); // still open, still asked
    expect(calls()).not.toContain(PLAY);
    await press(root, 'Play');
    expect(calls()).toContain(PLAY);
    expect(find(root, 'Pause')).toHaveLength(1);
  }, 15_000);

  it('at "Your turn" the middle button is Play: the line is sung once more', async () => {
    const { root, message, calls } = await videoRound();
    await message({ t: 'time', ms: 10_500 });
    await message({ t: 'time', ms: 16_000 });
    expect(texts(root)).toContain('Your turn');
    injectJavaScript.mockClear();
    await press(root, 'Play');
    expect(calls()).toEqual(expect.arrayContaining([SEEK(9.4), PLAY]));
  }, 15_000);

  it('an answered line stays held behind Pause, with its Breakdown: the round goes on only at Play', async () => {
    const { root, message, calls } = await videoRound();
    await message({ t: 'time', ms: 10_500 });
    await message({ t: 'time', ms: 16_000 });
    await press(root, 'あおぞら');
    await press(root, 'Pause');
    injectJavaScript.mockClear();
    now += 1000;
    await wait(3000);
    expect(calls().some((js) => js.includes('seek(') || js.includes('kp.play()'))).toBe(false);
    await press(root, 'Breakdown');
    await wait(40);
    expect(texts(root)).toContain('1 of 1');
    await press(root, 'Close');
    await wait(260);
    expect(calls().some((js) => js.includes('seek(') || js.includes('kp.play()'))).toBe(false);
    await press(root, 'Play');
    expect(calls()).toEqual(expect.arrayContaining([SEEK(9.4), PLAY]));
  }, 15_000);

  it('a replay paused in the middle is not ended by its timer, and plays on at Play', async () => {
    const { root, message, calls } = await videoRound();
    await message({ t: 'time', ms: 10_500 });
    await press(root, 'Replay line');
    now += 1000;
    await message({ t: 'time', ms: 11_000 });
    await press(root, 'Pause');
    injectJavaScript.mockClear();
    await wait(20_000);
    expect(texts(root)).not.toContain('Your turn');
    await press(root, 'Play');
    expect(calls().some((js) => js.includes('kp.play()'))).toBe(true);
    expect(disabled(root, 'Replay line')).toBe(true);
    now += 6000;
    await message({ t: 'time', ms: 16_000 });
    expect(texts(root)).toContain('Your turn');
  }, 15_000);

  /** A running video round. */
  async function videoRound() {
    deviceState.getGapSong.mockResolvedValue(2);
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    const web = all(root, (n) => n.type === 'WebView')[0];
    const message = (o: object) => act(async () => web.props.onMessage({ nativeEvent: { data: JSON.stringify(o) } }));
    await act(async () => web.props.onLoadEnd());
    await message({ t: 'ready' });
    await wait(2600);
    await message({ t: 'state', s: 1 });
    const calls = () => injectJavaScript.mock.calls.map((c) => String(c[0]));
    return { root, message, calls };
  }
});

// ---- the review and the end ----

const SURFACE_OF: Record<string, string> = { 'blue sky': 'あおぞら', light: 'ひかり', cloudy: 'くもり', 'sea sound': 'うみなり' };
const REVIEW_CLUES = Object.keys(SURFACE_OF);

/** Plays the text song: the first gap right (when `first`), every other line skipped; stops at the review or the end. */
async function playText(root: Root, first: boolean) {
  await press(root, 'Play');
  await wait(40);
  for (let n = 0; n < 8 && find(root, 'Play again').length === 0 && !texts(root).includes('Quick review'); n += 1) {
    if (find(root, 'Skip line').length > 0) {
      if (first && n === 0) {
        await press(root, 'あおぞら');
        now += 1000;
        await wait(700);
      } else await press(root, 'Skip line');
    }
    if (find(root, 'Next line').length > 0) await press(root, 'Next line');
  }
}
/** Answers the review right, a question at a time (the clue is the gloss, the buttons are the words). */
async function reviewRight(root: Root) {
  for (let n = 0; n < 12 && texts(root).includes('Quick review'); n += 1) {
    const clue = REVIEW_CLUES.find((c) => texts(root).includes(c)) as string;
    await press(root, SURFACE_OF[clue]);
    await press(root, 'Next');
  }
}
const disabled = (root: Root, label: string): boolean => {
  const node = button(root, label);
  return !!(node.props['aria-disabled'] ?? node.props.accessibilityState?.disabled);
};

describe('Gap game review and end', () => {
  beforeEach(() => {
    // the first two lines' words are new: they can be kept
    know.set(1, 'new');
    know.set(3, 'new');
  });

  it('a round with misses shows the quick review, then the end with the seal, how many were right and a new best', async () => {
    songsDb.getBests.mockResolvedValue(new Map([[1, 20]]));
    const root = await mount();
    await playText(root, true);
    expect(texts(root)).toContain('Quick review');
    const clears = sfx.playClear.mock.calls.length; // the line that was cleared
    // the clue is a gloss, the buttons are the words: a right pick shows sage, Next goes on
    await reviewRight(root);
    expect(texts(root)).not.toContain('Quick review');
    await wait(60);
    expect(sfx.playClear).toHaveBeenCalledTimes(clears + 1); // the end
    expect(texts(root).join('')).toContain('がんばりました');
    expect(labelled(root, 'Stamp: Good effort').length).toBe(1);
    expect(labelled(root, '1 of 3 right').length).toBe(1);
    expect(texts(root)).toContain('New best');
    expect(texts(root)).toContain('Readable');
    expect(find(root, 'Retry my misses').length).toBe(1);
    expect(find(root, 'Play again').length).toBe(1);
    expect(texts(root)).toContain('Words from this song');
    // the missed words first, each with its mark; the right word is last and the reviewed ones are ticked
    expect(labelled(root, 'Missed').length).toBe(2);
    expect(labelled(root, 'Got it').length).toBe(1);
    expect(labelled(root, 'Right in the review').length).toBe(2);
    // the best is kept once: the song, the level and the percentage right
    expect(songsDb.recordBest).toHaveBeenCalledTimes(1);
    expect(songsDb.recordBest).toHaveBeenCalledWith(1, 'one', 33);
  });

  it('a round that does not beat the saved best says nothing of it and keeps it', async () => {
    const root = await mount();
    await playText(root, true);
    await press(root, 'Skip review');
    await wait(60);
    expect(texts(root)).not.toContain('New best');
    expect(songsDb.recordBest).not.toHaveBeenCalled();
  });

  it('a wrong answer in the review shows the right one and logs nothing', async () => {
    const root = await mount();
    await playText(root, true);
    const clue = REVIEW_CLUES.find((c) => texts(root).includes(c)) as string;
    const wrong = Object.values(SURFACE_OF).find((surface) => surface !== SURFACE_OF[clue] && find(root, surface).length > 0) as string;
    await press(root, wrong);
    expect(sfx.playMiss).toHaveBeenCalled();
    expect(find(root, 'Next').length).toBe(1);
    await press(root, 'Next');
    await press(root, 'Skip review');
    expect(labelled(root, 'Right in the review').length).toBe(0);
    expect(songsDb.saveSongWord).not.toHaveBeenCalled();
  });

  it('a perfect round skips the review and gets the other stamp', async () => {
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    for (let n = 0; n < 3; n += 1) {
      const surface = lines[n].pieces.map((p) => p.surface).find((text) => find(root, text).length > 0) as string;
      await press(root, surface);
      now += 1000;
      await wait(700);
      await press(root, 'Next line');
    }
    await wait(60);
    expect(texts(root)).not.toContain('Quick review');
    expect(texts(root).join('')).toContain('よくできました');
    expect(labelled(root, 'Stamp: Well done').length).toBe(1);
    expect(find(root, 'Retry my misses').length).toBe(0);
    expect(labelled(root, '3 of 3 right').length).toBe(1);
  });

  it('Keep saves the word with the line it was gapped in, flips to Saved, and Undo takes it back', async () => {
    const root = await mount();
    await playText(root, true);
    await press(root, 'Skip review');
    await wait(60);
    expect(find(root, 'Keep ひかり').length).toBe(1);
    await press(root, 'Keep ひかり');
    await wait(20);
    expect(songsDb.saveSongWord).toHaveBeenCalledTimes(1);
    const save = songsDb.saveSongWord.mock.calls[0][0];
    expect(save).toMatchObject({ songId: 1, wordId: 3, lineText: 'ひかり ゆうやけ', startMs: 15_000 });
    expect(save.endMs).toBeGreaterThan(save.startMs);
    expect(find(root, 'Keep ひかり').length).toBe(0);
    expect(labelled(root, 'ひかり: Saved').length).toBe(1);
    expect(texts(root)).toContain('Saved');
    await press(root, 'Undo');
    await wait(20);
    expect(songsDb.undoSongWord).toHaveBeenCalledWith(expect.objectContaining({ wordId: 3, savedLineKey: 'line-3' }));
    expect(find(root, 'Keep ひかり').length).toBe(1);
    expect(texts(root)).toContain('Taken back');
  });

  it('Keep saves to the destination Reels remembers', async () => {
    deviceState.getSongSaveTo.mockResolvedValueOnce(12);
    const root = await mount();
    await playText(root, true);
    await press(root, 'Skip review');
    await wait(60);
    await press(root, 'Keep ひかり');
    await wait(20);
    expect(songsDb.saveSongWord.mock.calls[0][0]).toMatchObject({ wordId: 3, to: 12 });
  });

  it('Keep all saves every new word in turn with one Undo, and is then disabled', async () => {
    const root = await mount();
    await playText(root, true);
    await press(root, 'Skip review');
    await wait(60);
    expect(disabled(root, 'Keep all')).toBe(false);
    await press(root, 'Keep all');
    await wait(40);
    expect(songsDb.saveSongWord.mock.calls.map((c) => c[0].wordId).sort()).toEqual([1, 3]);
    expect(texts(root)).toContain('Saved 2 words');
    expect(disabled(root, 'Keep all')).toBe(true);
    await press(root, 'Undo');
    await wait(40);
    expect(songsDb.undoSongWord).toHaveBeenCalledTimes(2);
    expect(disabled(root, 'Keep all')).toBe(false);
  });

  it('Keep all is disabled when nothing is new', async () => {
    know.set(1, 'learning');
    know.set(3, 'learning');
    const root = await mount();
    await playText(root, true);
    await press(root, 'Skip review');
    await wait(60);
    expect(disabled(root, 'Keep all')).toBe(true);
    expect(find(root, 'Keep ひかり').length).toBe(0);
    expect(labelled(root, 'ひかり: Saved').length).toBe(1);
  });

  it('meets: only saved words answered right are met once', async () => {
    myWords.myWordIdsAmong.mockResolvedValue(new Set([1, 3]));
    const root = await mount();
    await playText(root, true);
    await press(root, 'Skip review');
    await wait(60);
    expect(myWords.myWordIdsAmong).toHaveBeenCalledWith([1]);
    expect(songsDb.bumpMeet).toHaveBeenCalledTimes(1);
    expect(songsDb.bumpMeet).toHaveBeenCalledWith(1);
  });

  it('Retry my misses plays only the misses and does not set a best; Play again does', async () => {
    songsDb.getBests.mockResolvedValue(new Map());
    const root = await mount();
    await playText(root, true);
    await press(root, 'Skip review');
    await wait(60);
    expect(songsDb.recordBest).toHaveBeenCalledTimes(1);
    songsDb.recordBest.mockClear();
    await press(root, 'Retry my misses');
    await wait(40);
    for (let n = 0; n < 8 && find(root, 'Play again').length === 0 && !texts(root).includes('Quick review'); n += 1) {
      if (find(root, 'Skip line').length > 0) await press(root, 'Skip line');
      if (find(root, 'Next line').length > 0) await press(root, 'Next line');
    }
    if (texts(root).includes('Quick review')) await press(root, 'Skip review');
    await wait(60);
    expect(find(root, 'Play again').length).toBe(1);
    expect(songsDb.recordBest).not.toHaveBeenCalled();
    expect(texts(root).some((t) => t.startsWith('Best'))).toBe(false);
    expect(texts(root)).not.toContain('New best');
  });
});

describe('Gap game translations', () => {
  // Invented English lines for song 1 (the text song); song 2 has none.
  const withTranslation = () =>
    translations.getSongTranslation.mockImplementation(async (id: number) =>
      id === 1
        ? {
            songId: 1,
            source: 'lyricstranslate',
            url: 'https://example.test/translation/1',
            title: 'Invented Translator',
            lines: { 0: 'Invented sky line', 1: 'Invented light line', 2: 'Invented weather line' },
            matched: 3,
            total: 3,
            fetchedAt: '2026-12-21T00:00:00.000Z',
          }
        : null,
    );

  it('the word card shows the line in English under the meaning', async () => {
    withTranslation();
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    await press(root, 'あおぞら');
    now += 1000;
    await wait(420);
    const [card] = all(root, (n) => n.props.accessibilityHint === 'Closes the word');
    expect(texts(card)).toEqual(expect.arrayContaining(['blue sky', 'Invented sky line']));
    expect(card.props.accessibilityLabel).toContain('Invented sky line');
  });

  it('a machine translation never reaches the game', async () => {
    translations.getSongTranslation.mockImplementation(async (id: number) =>
      id === 1
        ? { songId: 1, source: 'machine', url: null, title: 'Apple Translation', lines: { 0: 'Invented sky line' }, matched: 1, total: 1, fetchedAt: '2026-12-21T00:00:00.000Z' }
        : null,
    );
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    await press(root, 'あおぞら');
    now += 1000;
    await wait(420);
    const [card] = all(root, (n) => n.props.accessibilityHint === 'Closes the word');
    expect(texts(card)).toContain('blue sky');
    expect(texts(card)).not.toContain('Invented sky line');
    expect(card.props.accessibilityLabel).not.toContain('Invented sky line');
  });

  it('a song without a translation has a word card as before', async () => {
    const root = await mount();
    await press(root, 'Play');
    await wait(40);
    await press(root, 'あおぞら');
    now += 1000;
    await wait(420);
    const [card] = all(root, (n) => n.props.accessibilityHint === 'Closes the word');
    expect(texts(card).filter((t) => t.startsWith('Invented'))).toHaveLength(0);
  });

  it('the quick review shows the English of the line the word was in, under the clue', async () => {
    withTranslation();
    know.set(1, 'new');
    know.set(3, 'new');
    const root = await mount();
    await playText(root, true);
    expect(texts(root)).toContain('Quick review');
    const clue = REVIEW_CLUES.find((c) => texts(root).includes(c)) as string;
    const english: Record<string, string> = { 'blue sky': 'Invented sky line', light: 'Invented light line', cloudy: 'Invented weather line', 'sea sound': 'Invented weather line' };
    expect(texts(root)).toContain(english[clue]);
  });
});

// ---- loading states (docs/reels-n5-plan.md U1) ----

const FAILED = 'Could not load your songs';
const stateLine = (root: Root, text: string) => all(root, (n) => n.type === 'Text' && n.props.accessibilityLiveRegion === 'polite' && texts(n).join('') === text);
const embed = (onAddSongs: () => void = () => undefined) => ({ onPlay: () => undefined, onAddSongs });
const noJapanese = (id: number): ReelSong => ({ ...reelSong(id, `Invented - Hum ${id}`, null), lines: [{ i: 0, tMs: 10_000, text: 'la la', jp: false, repeat: 1, firstIndex: 0, pieces: [] }] });

describe('Gap game loading states', () => {
  it('a failed load says so and Try again loads the songs', async () => {
    songsDb.listSongs.mockRejectedValueOnce(new Error('SQLITE_BUSY: invented'));
    const back = jest.fn();
    const root = await mount({ onBack: back });
    expect(stateLine(root, FAILED)).toHaveLength(1);
    expect(texts(root)).not.toContain('No songs yet');
    expect(texts(root).join(' ')).not.toContain('SQLITE_BUSY');
    await press(root, 'Back to Songs');
    expect(back).toHaveBeenCalled();
    await press(root, 'Try again');
    await wait(40);
    expect(texts(root)).toContain('Night Video');
  });

  it('failing twice shows it again; leaving during the retry ignores the result', async () => {
    songsDb.listSongs.mockRejectedValue(new Error('no'));
    const root = await mount({ embedded: embed() });
    await press(root, 'Try again');
    await wait(40);
    expect(stateLine(root, FAILED)).toHaveLength(1);
    let arrive: (v: unknown) => void = () => undefined;
    songsDb.listSongs.mockImplementationOnce(() => new Promise((resolve) => (arrive = resolve)));
    await press(root, 'Try again');
    expect(all(root, (n) => n.props.accessibilityLabel === 'Loading').length).toBeGreaterThan(0);
    // nothing is left to draw: the late result must simply not throw
    await act(async () => roots.splice(0).forEach((r) => r.unmount()));
    await act(async () => arrive([{ id: 1 }]));
    await wait(40);
  });

  it('full screen with no songs: Add songs', async () => {
    songsDb.listSongs.mockResolvedValue([]);
    const onAddSongs = jest.fn();
    const root = await mount({ onAddSongs });
    await press(root, 'Add songs');
    expect(onAddSongs).toHaveBeenCalled();
  });

  it('no song with a line to gap says so and offers Add songs; one such song among others stays in the list', async () => {
    songImport.loadReelSong.mockImplementation(async (id: number) => noJapanese(id));
    const onAddSongs = jest.fn();
    const root = await mount({ embedded: embed(onAddSongs) });
    expect(stateLine(root, 'No lines to study in your songs')).toHaveLength(1);
    await press(root, 'Add songs');
    expect(onAddSongs).toHaveBeenCalled();
    songImport.loadReelSong.mockImplementation(async (id: number) => (id === 1 ? noJapanese(1) : reelSong(2, 'Invented - Night Video', VIDEO)));
    const some = await mount({ songId: 1 });
    expect(texts(some).join(' ')).toContain('No gaps in this song');
  });

  it('a song asked for that is gone: says so, and Choose a song opens the start screen', async () => {
    songsDb.listSongs.mockResolvedValue([{ id: 2 }]);
    const root = await mount({ songId: 1, autoPlay: true });
    expect(stateLine(root, 'This song is no longer here')).toHaveLength(1);
    await press(root, 'Choose a song');
    expect(texts(root)).toContain('Night Video');
    expect(find(root, 'Play').length).toBeGreaterThan(0);
    songsDb.listSongs.mockResolvedValue([]);
    expect(stateLine(await mount({ songId: 1 }), 'No songs yet')).toHaveLength(1);
  });

  it('one broken song does not take the others down; the broken one asked for, or all broken, is a failure', async () => {
    songImport.loadReelSong.mockImplementation(async (id: number) => {
      if (id === 1) throw new Error('bad row');
      return reelSong(2, 'Invented - Night Video', VIDEO);
    });
    expect(texts(await mount())).toContain('Night Video');
    expect(stateLine(await mount({ songId: 1 }), FAILED)).toHaveLength(1);
    songImport.loadReelSong.mockRejectedValue(new Error('bad row'));
    expect(stateLine(await mount(), FAILED)).toHaveLength(1);
  });
});
