/**
 * From a song import to a graded answer and a saved word, on a real database (docs/claude-reels.md Q3): importSong,
 * loadReelSong, loadBoot, the Reels screen and every write. Only the network and the native modules are stand-ins.
 * The lines are invented, never real lyrics. Against the built dict.db; skipped until `npm run db:build`.
 */
import { act } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createRoot, type TestInstance } from 'test-renderer';

import { ReelsScreen } from '@/components/songs/reels/ReelsScreen';
import { loadBoot, type Boot } from '@/components/songs/reels/reelsBoot';
import { addMyWords } from '@/services/db/myWords';
import * as savedLines from '@/services/db/savedLines';
import { currentDictVersion, importSong, loadReelSong } from '@/services/db/songImport';
import { setSongLines, setSongOffset, setSongOffsetMarks } from '@/services/db/songs';
import { setSongTranslation } from '@/services/db/songTranslations';
import { getSongLyrics } from '@/services/lrclib';
import { chooseGaps } from '@/utils/gapGame';
import { startRound } from '@/utils/gapRound';
import { shortLabel } from '@/utils/learningEvidence';
import { asksMeaning, type FeedCard, type FeedLine, type QuizCard, type SongPiece, type WordKnowledge } from '@/utils/reelsFeed';
import { isRightChoice, playable, type QuestionCard } from '@/utils/reelsQuiz';

type Db = { getAllAsync: <T>(sql: string, ...params: unknown[]) => Promise<T[]> };
const { createNodeDatabase, hasDictionary } = jest.requireActual('../../services/db/__testSupport__/nodeDatabase') as { createNodeDatabase: () => Db; hasDictionary: boolean };
const { cloneDatabase } = jest.requireActual('../../services/db/__testSupport__/syncPaths') as { cloneDatabase: (db: Db) => Db };

let mockDb: Db;
jest.mock('@/services/db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('@/services/lrclib', () => ({ ...jest.requireActual('@/services/lrclib'), getSongLyrics: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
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

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const describeIfBuilt = hasDictionary ? describe : describe.skip;

// ---- the song ----

const OPEN = 'このままいれたら';
const CLEAR = 'これをこのままいれたら';
const REST = 'あとは任せた';
const AFTER = '雨のあとは晴れ';
const LINES = [
  'このままいる', OPEN, CLEAR, REST, AFTER, '三人目の子',
  '新しい本を読む', '青い空を見る', '朝ご飯を食べる', '友達と学校へ行く', '冷たい水を飲む', '赤い花が好きだ',
  '駅で電車を待つ', '静かな夜に寝る', '海で魚を見た', '先生に手紙を書く', '母と料理を作る', '雪の日は寒い',
];
const lineNo = (text: string) => LINES.indexOf(text);
const IRU = 157798099;
const IRERU = 146561000;
const ME = 160489000;
const two = (n: number) => String(n).padStart(2, '0');
// ten seconds apart: past the break, so no line is joined to the next into one phrase
const LRC = LINES.map((text, i) => `[${two(Math.floor(i / 6))}:${two((i % 6) * 10)}.00]${text}`).join('\n');
/** Floors at about 80% of what was measured over the 20 seeds: 114 questions; 1460 and 980 gaps, 160 beside a doubt. */
const QUESTIONS_FLOOR = 90;
const GAPS_FLOOR = { chosen: 1150, round: 780, besideDoubt: 125 };
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

// ---- the screen ----

type Root = ReturnType<typeof createRoot>;
const CLICK = { stopPropagation: () => undefined, nativeEvent: {} };
const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
/** The clock of the feed: the session's seed, and the time between two taps. */
let now = 1;
let songId = 0;
let imported: Db;
const roots: Root[] = [];

const all = (node: TestInstance, pred: (n: TestInstance) => boolean) => node.queryAll(pred, { includeSelf: true });
function texts(node: TestInstance): string[] {
  const out: string[] = [];
  const walk = (n: TestInstance | string) => {
    if (typeof n === 'string') out.push(n);
    else n.children.forEach(walk);
  };
  walk(node);
  return out;
}
const buttons = (root: Root, pred: (label: string, node: TestInstance) => boolean) =>
  all(root.container, (n) => n.props.accessibilityRole === 'button' && pred(String(n.props.accessibilityLabel ?? ''), n));
function button(root: Root, label: string): TestInstance {
  const found = buttons(root, (l, n) => l === label || texts(n).includes(label));
  if (found.length === 0) throw new Error(`no button ${label}`);
  return found[0];
}
const click = (node: TestInstance) => act(async () => node.props.onClick(CLICK));
const press = (root: Root, label: string) => click(button(root, label));
const wait = (ms: number) => act(async () => new Promise<void>((resolve) => setTimeout(resolve, ms)));

async function mount(line?: number): Promise<Root> {
  const root = createRoot();
  roots.push(root);
  await act(async () => {
    root.render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ReelsScreen songId={songId} line={line} focused onBack={() => undefined} onOpenPattern={() => undefined} onAddSongs={() => undefined} onPlayAll={() => undefined} />
      </SafeAreaProvider>,
    );
  });
  await wait(60);
  return root;
}
const unmountAll = () => act(async () => roots.splice(0).forEach((r) => r.unmount()));

const listOf = (root: Root) => all(root.container, (n) => typeof n.props.onMomentumScrollEnd === 'function')[0];
const dataOf = (root: Root) => listOf(root).props.data as FeedCard[];
async function scrollTo(root: Root, k: number) {
  const list = listOf(root);
  const length = list.props.getItemLayout(null, 0).length as number;
  const y = list.props.getItemLayout(null, k).offset as number;
  const size = { width: 390, height: length * dataOf(root).length };
  await act(async () => {
    list.props.onLayout?.({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: length } } });
    list.props.onContentSizeChange?.(size.width, size.height);
  });
  await act(async () => {
    list.props.onScroll?.({ nativeEvent: { contentOffset: { x: 0, y }, contentSize: size, layoutMeasurement: { width: 390, height: length }, velocity: { x: 0, y: 0 } } });
    list.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: 0, y } } });
  });
  await wait(150);
}
/** The choices of the card the learner is on (the list keeps earlier cards mounted). */
function choiceButtons(root: Root): TestInstance[] {
  const groups = all(root.container, (n) => n.props.accessibilityLabel === 'Choices');
  return all(groups[groups.length - 1], (n) => n.props.accessibilityRole === 'button');
}
const label = (p: SongPiece) => shortLabel(p.gloss);
async function pick(root: Root, choice: SongPiece) {
  await click(choiceButtons(root).find((n) => n.props.accessibilityLabel === label(choice)) as TestInstance);
  await wait(700);
}
const rightOf = (card: QuestionCard) => card.choices.find((c) => isRightChoice(card, c)) as SongPiece;
const wrongOf = (card: QuestionCard) => card.choices.find((c) => !isRightChoice(card, c)) as SongPiece;

/** A tap on the word of the card on screen; a new word's panel waits out a second tap. */
async function tapWord(root: Root, surface: string) {
  now += 1000;
  await click(buttons(root, (l) => l === surface || l.startsWith(`${surface}, `))[0]);
  await wait(330);
}
/** The word panel's texts (the card under it says some of the same words). */
function panel(root: Root): string[] {
  let node: TestInstance = button(root, 'Close word');
  while (node.parent && !texts(node).includes('I know this')) node = node.parent;
  return texts(node);
}
/** The panel's choice of word with this meaning (its word is written a letter at a time). */
const radio = (root: Root, meaning: string) => all(root.container, (n) => n.props.accessibilityRole === 'radio' && texts(n).some((t) => shortLabel(t) === meaning))[0];
const wordsButton = (root: Root) => buttons(root, (l) => l.startsWith('Words'))[0];
/** The rows of the Words sheet as VoiceOver says them: the word, its meaning, its song. Each has a Remove button beside it. */
const rowLabels = (root: Root) =>
  buttons(root, (l) => l.startsWith('Remove ') && l.endsWith(' from My words')).flatMap((b) =>
    all(b.parent as TestInstance, (n) => n.props.accessible === true && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityRole !== 'button').map((n) => String(n.props.accessibilityLabel)),
  );
/** The line the Words sheet's play button goes to. */
async function playedLine(root: Root, surface: string): Promise<string> {
  const before = dataOf(root).slice();
  await press(root, `Play the line of ${surface}`);
  await wait(60);
  return dataOf(root).find((c) => !before.includes(c))?.line.text ?? '';
}

// ---- the database ----

const rows = <T,>(sql: string, ...params: unknown[]) => mockDb.getAllAsync<T>(sql, ...params);
const practice = () => rows<{ format: string; word_id: number; correct: number }>('SELECT format, word_id, correct FROM practice_log');
const quizRows = () => rows<{ word_id: number; result: string }>('SELECT word_id, result FROM reel_word_quiz');
const meetRows = () => rows<{ word_id: number; n: number }>('SELECT word_id, n FROM song_meets');
const myWordIds = async () => (await rows<{ word_id: number }>('SELECT word_id FROM my_words')).map((r) => r.word_id).sort((a, b) => a - b);
const listWordIds = async () => (await rows<{ word_id: number }>('SELECT i.word_id FROM songs s JOIN word_list_items i ON i.list_id = s.list_id')).map((r) => r.word_id);
const lineSaves = () => rows<{ word_id: number; text: string }>('SELECT word_id, text FROM mined_sentences');

async function boot(seed: number): Promise<Boot> {
  now = seed;
  const loaded = await loadBoot(songId);
  if (loaded.status !== 'ready') throw new Error(loaded.status);
  return loaded.boot;
}
const questionsOf = (b: Boot) => b.session.cards.filter((c): c is QuestionCard => c.type !== 'line');
/** The first seed whose feed asks a question like this. */
async function seedWith(pred: (card: QuestionCard) => boolean): Promise<number> {
  for (let seed = 1; seed <= 60; seed++) if (questionsOf(await boot(seed)).some(pred)) return seed;
  throw new Error('the feed never asks it');
}
const lineOf = (b: Boot, text: string) => b.phrases[0].lines.find((l) => l.text === text) as FeedLine;
const uncertainOf = (lines: readonly FeedLine[]) => lines.flatMap((l) => l.pieces).filter((p) => p.uncertain);
/** Every word of the song that is not in doubt goes to My words: then a right answer has a pip to earn. */
async function learnClearWords() {
  const song = await loadReelSong(songId);
  const ids = (song?.lines ?? []).flatMap((l) => l.pieces).flatMap((p) => (p.wordId != null && !p.uncertain ? [p.wordId] : []));
  await addMyWords([...new Set(ids)]);
}

describeIfBuilt('reels from import to answer', () => {
  beforeAll(async () => {
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    jest.mocked(getSongLyrics).mockResolvedValue({ id: 5151, title: 'Paper Lantern', artist: 'Invented', durationSec: 200, synced: LRC, plain: null });
    imported = createNodeDatabase();
    mockDb = imported;
    songId = await importSong(5151, new Date(2026, 11, 22));
  });
  beforeEach(() => {
    mockDb = cloneDatabase(imported);
    now = 1;
  });
  afterEach(unmountAll);

  it('the feed asks nothing in doubt, and each question has one answer among three different choices', async () => {
    let asked = 0;
    let doubtful = 0;
    for (const seed of SEEDS) {
      const b = await boot(seed);
      doubtful = uncertainOf(b.phrases[0].lines).length;
      for (const card of questionsOf(b)) {
        asked++;
        expect([card.answerPiece, ...card.choices].filter((p) => p.uncertain)).toEqual([]);
        expect(card.choices.filter((c) => isRightChoice(card, c))).toHaveLength(1);
        expect(new Set(card.choices.map((c) => label(c).toLowerCase())).size).toBe(3);
      }
    }
    expect(doubtful).toBe(2); // the open いれたら and 目 are there to be asked
    expect(asked).toBeGreaterThanOrEqual(QUESTIONS_FLOOR);
  });

  it('a card grades the clear いれたら and not the open one', async () => {
    const b = await boot(1);
    const others = lineOf(b, '新しい本を読む').pieces.filter((p) => p.surface === '本' || p.surface === '読む');
    const cardFor = (text: string): QuizCard => {
      const line = lineOf(b, text);
      const answerPiece = line.pieces.find((p) => p.surface === 'いれたら') as SongPiece;
      return { type: 'quiz', kind: 'meaning', slug: b.phrases[0].slug, line, key: 'k', answerPiece, choices: [answerPiece, ...others] };
    };
    const clear = cardFor(CLEAR);
    expect(clear.answerPiece.wordId).toBe(IRERU);
    expect(asksMeaning(clear.answerPiece)).toBe(true);
    expect(playable(clear)).toBe(clear);
    expect(clear.choices.filter((c) => isRightChoice(clear, c))).toEqual([clear.answerPiece]);
    const open = cardFor(OPEN);
    expect(asksMeaning(open.answerPiece)).toBe(false);
    expect(playable(open).type).toBe('line');
    expect(open.choices.filter((c) => isRightChoice(open, c))).toEqual([]);
  });

  it('a question that is refused is the plain line, and leaves no trace: no log, no pip, no schedule', async () => {
    await learnClearWords();
    const kept = async () => Promise.all([practice(), quizRows(), meetRows(), lineSaves(), rows('SELECT * FROM my_words ORDER BY word_id'), rows('SELECT * FROM srs_cards'), rows('SELECT * FROM review_log')]);
    const before = await kept();
    const root = await mount(lineNo(OPEN));
    expect([dataOf(root)[0].type, dataOf(root)[0].line.text]).toEqual(['line', OPEN]);
    // the card itself has nothing to pick (the ones mounted below it may)
    const card = buttons(root, (l) => l === 'Save all new words' || l === 'いれたら');
    expect(card.length).toBeGreaterThan(0);
    await scrollTo(root, 1);
    await unmountAll();
    expect(await kept()).toEqual(before);
  });

  it('a right first pick is one right row, one meet, and nothing about it on the screen', async () => {
    await learnClearWords();
    const root = await mount();
    const at = dataOf(root).findIndex((c) => c.type !== 'line');
    const card = dataOf(root)[at] as QuestionCard;
    const id = card.answerPiece.wordId as number;
    await scrollTo(root, at);
    expect(await practice()).toEqual([]);
    await pick(root, rightOf(card));
    expect(await practice()).toEqual([{ format: 'song', word_id: id, correct: 1 }]);
    expect(await quizRows()).toEqual([{ word_id: id, result: 'right' }]);
    expect(await meetRows()).toEqual([{ word_id: id, n: 1 }]);
    expect(texts(root.container).join('\n')).not.toMatch(/\bMet\b|Recognised/);
  });

  it('a wrong first pick stays a miss after the right retry, counts no meet and comes back', async () => {
    await learnClearWords();
    const root = await mount();
    const at = dataOf(root).findIndex((c) => c.type !== 'line');
    const card = dataOf(root)[at] as QuestionCard;
    const id = card.answerPiece.wordId as number;
    await scrollTo(root, at);
    const before = dataOf(root).slice();
    await pick(root, wrongOf(card));
    await pick(root, rightOf(card));
    expect(await practice()).toEqual([{ format: 'song', word_id: id, correct: 0 }]);
    expect(await quizRows()).toEqual([{ word_id: id, result: 'wrong' }]);
    expect(await meetRows()).toEqual([]);
    const added = dataOf(root).filter((c) => !before.includes(c)) as QuestionCard[];
    expect(added.map((c) => [c.answerPiece.wordId, c.key])).toEqual([[id, card.key]]);
    const gap = dataOf(root).indexOf(added[0]) - at;
    expect(gap).toBeGreaterThanOrEqual(5);
    expect(gap).toBeLessThanOrEqual(8);
  });

  it('Save all takes the other new words of an open line, never a word in doubt', async () => {
    let root = await mount(lineNo(OPEN));
    const open = dataOf(root)[0].line;
    expect([dataOf(root)[0].type, open.text]).toEqual(['line', OPEN]);
    const others = open.pieces.flatMap((p) => (p.kind === 'word' && !p.uncertain ? [p.wordId as number] : [])).sort((a, b) => a - b);
    expect(others).toHaveLength(2);
    await press(root, 'Save all new words');
    await wait(100);
    expect(await myWordIds()).toEqual(others);
    expect(await myWordIds()).not.toContain(IRU);
    expect(await myWordIds()).not.toContain(IRERU);
    await unmountAll();

    root = await mount(lineNo('三人目の子'));
    await press(root, 'Save all new words');
    await wait(100);
    const saved = await myWordIds();
    expect(saved).toHaveLength(others.length + 2); // 三人 and 子
    expect(saved).not.toContain(ME);
    expect(await practice()).toEqual([]);
  });

  it.each([
    [IRERU, 'to put in', 'to be'],
    [IRU, 'to be (of animate objects)', 'to put in'],
  ])('choosing %i in the open line saves exactly that, listed with its own meaning at once and after reopening', async (id, meaning, other) => {
    let root = await mount(lineNo(OPEN));
    await tapWord(root, 'いれたら');
    await click(radio(root, meaning));
    await press(root, 'Save');
    await wait(100);
    expect(await myWordIds()).toEqual([id]);
    expect(await listWordIds()).toEqual([id]);
    expect(await lineSaves()).toEqual([{ word_id: id, text: OPEN }]);
    await press(root, 'Close word');
    const listed = async () => {
      await click(wordsButton(root));
      const found = rowLabels(root);
      expect(found).toHaveLength(1);
      expect(found[0]).toContain(`, ${meaning}, `);
      expect(found[0]).not.toContain(other);
    };
    await listed();
    await unmountAll();
    root = await mount();
    await listed();
    // without the saved line it would be the first line that holds the word, or no line at all
    expect(await playedLine(root, 'いれたら')).toBe(OPEN);
  });

  it('Undo leaves the Words sheet empty, at once and after reopening', async () => {
    let root = await mount(lineNo(OPEN));
    await tapWord(root, 'いれたら');
    await click(radio(root, 'to put in'));
    await press(root, 'Save');
    await wait(100);
    expect(wordsButton(root).props.accessibilityLabel).toBe('Words, 1 saved');
    await press(root, 'Undo');
    await wait(100);
    expect(await myWordIds()).toEqual([]);
    expect(await lineSaves()).toEqual([]);
    await press(root, 'Close word');
    await click(wordsButton(root));
    expect(texts(root.container)).toContain('My words (0)');
    await unmountAll();
    root = await mount();
    await click(wordsButton(root));
    expect(texts(root.container)).toContain('My words (0)');
  });

  it('いる saved from このままいる keeps that line, not the open one', async () => {
    let root = await mount(lineNo('このままいる'));
    await tapWord(root, 'いる');
    await press(root, 'Save');
    await wait(100);
    expect(await lineSaves()).toEqual([{ word_id: IRU, text: 'このままいる' }]);
    await unmountAll();
    root = await mount(lineNo(OPEN));
    await click(wordsButton(root));
    expect(rowLabels(root)).toEqual([expect.stringMatching(/^いる, /)]);
    expect(await playedLine(root, 'いる')).toBe('このままいる');
  });

  it('reads the reels all the same when the saved lines cannot be read', async () => {
    const read = jest.spyOn(savedLines, 'getSongSavedWords').mockRejectedValueOnce(new Error('invented'));
    expect((await boot(1)).savedLineKeys).toEqual({});
    expect(read).toHaveBeenCalledTimes(1);
    read.mockRestore();
  });

  /** あと is one dictionary word; each place that says it must give the line's own meaning. */
  async function meaningsOf(text: string) {
    // the question first: the lines opened afterwards would be kept away from the next session's start
    const asks = (c: QuestionCard) => c.line.text === text && c.answerPiece.surface === 'あと';
    now = await seedWith(asks);
    let root = await mount();
    const at = dataOf(root).findIndex((c) => c.type !== 'line' && asks(c));
    await scrollTo(root, at);
    const card = dataOf(root)[at] as QuestionCard;
    const right = rightOf(card);
    await pick(root, right);
    // the screen took that choice as the right one
    expect(await practice()).toEqual([{ format: 'song', word_id: card.answerPiece.wordId, correct: 1 }]);
    await unmountAll();

    const gloss = lineOf(await boot(1), text).pieces.find((p) => p.surface === 'あと')?.gloss ?? '';
    root = await mount(lineNo(text));
    await tapWord(root, 'あと');
    const inPanel = panel(root).includes(gloss) ? shortLabel(gloss) : panel(root).join(' ');
    await press(root, 'Close word');
    await press(root, 'Breakdown');
    const phrase = all(root.container, (n) => n.props.accessibilityHint === 'Long-press to copy' && String(n.props.accessibilityLabel).includes('あと'))[0];
    const inSheet = texts(phrase.parent as TestInstance).join(' ');
    await unmountAll();
    return { panel: inPanel, sheet: inSheet, choice: label(right) };
  }

  it.each([
    ['as the song is', null],
    ['under a translation that says the other', { [lineNo(REST)]: 'After that, it is up to you', [lineNo(AFTER)]: 'The rest of the rain, then sun' }],
  ])('あと is "the rest" in one line and "after" in the other: %s', async (_name, english) => {
    if (english) await setSongTranslation({ songId, source: 'paste', lines: english, matched: 2, total: LINES.length });
    const first = cloneDatabase(mockDb);
    const rest = await meaningsOf(REST);
    mockDb = first; // the second line starts with no answer logged
    const after = await meaningsOf(AFTER);
    expect([rest.panel, rest.choice]).toEqual(['the rest', 'the rest']);
    expect([after.panel, after.choice]).toEqual(['after', 'after']);
    expect(rest.sheet).toContain(rest.choice);
    expect(rest.sheet).not.toContain('after');
    expect(after.sheet).toContain(after.choice);
    expect(after.sheet).not.toContain('the rest');
  });

  it('a song stored in format 7 is made again, keeps the timing, and writes a right answer', async () => {
    const built = await loadReelSong(songId);
    // as an older build left it: other ids, and nothing marked as in doubt
    const old = built!.lines.map((l) => ({ ...l, pieces: l.pieces.map(({ uncertain: _u, options: _o, ...p }) => ({ ...p, wordId: p.wordId && 1 })) }));
    await setSongLines(songId, JSON.stringify(old), (await currentDictVersion()).replace(/^f\d+/, 'f7'));
    await setSongOffset(songId, 700);
    await setSongOffsetMarks(songId, [{ fromMs: 40_000, offsetMs: 900 }]);

    let asked = 0;
    for (const seed of SEEDS.slice(0, 5)) {
      const b = await boot(seed);
      expect(uncertainOf(b.phrases[0].lines)).toHaveLength(2);
      expect(b.songs[0]).toMatchObject({ offsetMs: 700, offsetMarks: [{ fromMs: 40_000, offsetMs: 900 }] });
      for (const card of questionsOf(b)) {
        asked++;
        expect([card.answerPiece, ...card.choices].filter((p) => p.uncertain || p.wordId === 1)).toEqual([]);
      }
    }
    expect(asked).toBeGreaterThanOrEqual(20);

    now = 1;
    const root = await mount();
    const at = dataOf(root).findIndex((c) => c.type !== 'line');
    const card = dataOf(root)[at] as QuestionCard;
    await scrollTo(root, at);
    await pick(root, rightOf(card));
    expect(await practice()).toEqual([{ format: 'song', word_id: card.answerPiece.wordId, correct: 1 }]);
    expect(await quizRows()).toEqual([{ word_id: card.answerPiece.wordId, result: 'right' }]);
  });

  it('listening through several cards writes no answer; with questions on again a right one writes one', async () => {
    await learnClearWords();
    const root = await mount();
    const at = dataOf(root).findIndex((c) => c.type !== 'line');
    const length = dataOf(root).length;
    await press(root, 'Settings');
    const setQuestions = (on: boolean) =>
      act(async () => all(root.container, (n) => n.props.accessibilityLabel === 'Questions' && typeof n.props.onChange === 'function')[0].props.onChange({ nativeEvent: { value: on } }));
    await setQuestions(false);
    for (let k = 1; k <= at + 3; k++) await scrollTo(root, k);
    expect(dataOf(root).filter((c) => c.type !== 'line')).toEqual([]);
    expect(all(root.container, (n) => n.props.accessibilityLabel === 'Choices')).toEqual([]);
    expect(await practice()).toEqual([]);
    expect(await quizRows()).toEqual([]);
    await setQuestions(true);
    expect(dataOf(root).length).toBeGreaterThanOrEqual(length);
    const next = dataOf(root).findIndex((c, n) => n > at + 3 && c.type !== 'line');
    expect(next).toBeGreaterThan(at + 3);
    const card = dataOf(root)[next] as QuestionCard;
    await scrollTo(root, next);
    await pick(root, rightOf(card));
    expect(await practice()).toEqual([{ format: 'song', word_id: card.answerPiece.wordId, correct: 1 }]);
    expect(await quizRows()).toEqual([{ word_id: card.answerPiece.wordId, result: 'right' }]);
  });

  it('the gap game makes no gap of a word in doubt', async () => {
    const song = (await loadReelSong(songId))!;
    const known = new Map<number, WordKnowledge>(song.lines.flatMap((l) => l.pieces.flatMap((p) => (p.wordId != null ? [[p.wordId, 'known'] as const] : []))));
    const count = { chosen: 0, round: 0, besideDoubt: 0 };
    const gapsOk = (li: number, places: readonly number[]) => {
      const line = song.lines.find((l) => l.i === li) as FeedLine;
      expect(places.map((p) => line.pieces[p]).filter((p) => p.uncertain)).toEqual([]);
      if (line.pieces.some((p) => p.uncertain)) count.besideDoubt += places.length;
    };
    for (const seed of SEEDS) {
      for (const knowledge of [new Map<number, WordKnowledge>(), known]) {
        for (const level of ['one', 'all'] as const) {
          for (const [li, places] of Object.entries(chooseGaps(song, knowledge, { level, seed }))) {
            count.chosen += places.length;
            gapsOk(Number(li), places);
          }
          const { state } = startRound(song, knowledge, { mode: 'mix', level, seed, wait: true, hasVideo: false });
          for (const [li, record] of Object.entries(state.lines)) {
            count.round += record.gaps.length;
            gapsOk(Number(li), record.gaps.map((g) => g.pi));
          }
        }
      }
    }
    expect(count.chosen).toBeGreaterThanOrEqual(GAPS_FLOOR.chosen);
    expect(count.round).toBeGreaterThanOrEqual(GAPS_FLOOR.round);
    expect(count.besideDoubt).toBeGreaterThanOrEqual(GAPS_FLOOR.besideDoubt); // the lines with a doubtful word have gaps to get wrong
  });
});
