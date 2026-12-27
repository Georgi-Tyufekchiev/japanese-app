/**
 * Saved lines on screen: one row for one lyric saved twice, deleting it, the way back to Reels, the list's sections,
 * search and filter, and the breakdown and explanation on a line's page (the AI and its kept answers are faked: nothing is sent).
 * Against the built dict.db; skipped until `npm run db:build`. Invented lines only.
 */
import * as Clipboard from 'expo-clipboard';
import { act } from 'react';
import { Alert, Linking } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import { ExampleBlock } from '@/components/ExampleBlock';
import SavedLineScreen from '@/app/(tabs)/words/saved-line/[key]';
import SavedLinesScreen from '@/app/(tabs)/words/saved-lines';
import * as explanations from '@/services/db/explanations';
import * as savedLines from '@/services/db/savedLines';
import * as savedLineReels from '@/services/db/savedLineReels';
import { getPatternInSavedLines } from '@/services/db/grammar';
import * as songs from '@/services/db/songs';
import { loadReelSong } from '@/services/db/songImport';
import { setSongTranslation, type TranslationSource } from '@/services/db/songTranslations';
import { askFollowUp, explainLine, useExplain } from '@/services/explain';
import * as explainText from '@/services/explainText';
import { createNodeDatabase, hasDictionary } from '@/services/db/__testSupport__/nodeDatabase';
import { explainKey, MAX_QUESTION, type FollowKind, type FollowUp, type LineExplanation } from '@/utils/explain';
import { GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';

let mockDb: ReturnType<typeof createNodeDatabase>;
jest.mock('@/services/db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
const mockPush = jest.fn();
let mockKey = '';
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => ({ key: mockKey }),
  useSegments: () => ['(tabs)', 'words', 'saved-lines'],
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/services/db', () => ({
  ...jest.requireActual<object>('@/services/db/savedLines'),
  breakDownTexts: jest.requireActual<typeof import('@/services/db/breakdown')>('@/services/db/breakdown').breakDownTexts,
}));
jest.mock('@/components/AudioButton', () => ({ AudioButton: () => null }));
jest.mock('@/components/GrammarSheet', () => ({ GrammarSheet: () => null }));
jest.mock('@/components/InfoButton', () => ({ InfoButton: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), selectionAsync: jest.fn(async () => undefined), ImpactFeedbackStyle: {} }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('@/services/explain', () => {
  const { create } = jest.requireActual<typeof import('zustand')>('zustand');
  return {
    useExplain: create(() => ({ version: 0, busy: new Set<string>(), settings: { models: { line: 'gpt-6.2-sol', again: 'claude-opus-5-6', songs: 'gpt-6-luna' } }, keys: {} })),
    loadExplain: jest.fn(async () => undefined),
    explainLine: jest.fn(async () => null),
    askFollowUp: jest.fn(async () => null),
    followBusyKey: (...parts: string[]) => parts.join('|'),
    withContext: async (line: object) => line,
    problemText: (problem: string) => `Problem: ${problem}`,
  };
});
jest.mock('@/services/db/explanations', () => {
  const { explainKey: keyOf } = jest.requireActual<typeof import('@/utils/explain')>('@/utils/explain');
  const kept = new Map<string, unknown>();
  const followed: unknown[] = [];
  return {
    ...jest.requireActual<object>('@/services/db/explanations'),
    kept,
    followed,
    getFollowUps: jest.fn(async () => [...followed]),
    getExplanation: jest.fn(async (text: string, title: string | null) => kept.get(keyOf(text, title)) ?? null),
    listExplainedKeys: jest.fn(async () => new Set(kept.keys())),
  };
});

const kept = (explanations as unknown as { kept: Map<string, LineExplanation> }).kept;
const followed = (explanations as unknown as { followed: FollowUp[] }).followed;
/** As a tap on Explain leaves it: the answer on the phone, and the store saying so. */
function keep(text: string, title: string, parts: Partial<LineExplanation> = {}) {
  const key = explainKey(text, title);
  kept.set(key, {
    key,
    text,
    body: ['The moon is what the sentence is about, so が brings it in.'],
    compare: [
      { japanese: '月が出た', says: 'look, the moon is out' },
      { japanese: '月は出た', says: 'the moon did, unlike the rest' },
    ],
    remember: 'が often brings in something just noticed.',
    unsure: true,
    model: 'claude-haiku-5-5',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...parts,
  });
  useExplain.setState((s) => ({ version: s.version + 1 }));
}
/** As the service leaves a follow-up: kept, and the store saying so. */
function follow(kind: FollowKind, about: string) {
  followed.push({ key: 'k', kind, about, body: [`Answer about ${kind} ${about}`], lines: [{ japanese: '星が出た', says: 'a star is out' }], model: 'claude-haiku-5-5', createdAt: '' });
  useExplain.setState((s) => ({ version: s.version + 1 }));
}

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 50))));
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => act(async () => roots.splice(0).forEach((root) => root.unmount())));
async function render(element: React.ReactElement) {
  const root = createRoot({ textComponentTypes: ['Text'] });
  roots.push(root);
  await act(async () => root.render(element));
  await settle();
  return root.container;
}
const textOf = (node: TestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const all = (from: TestInstance, test: (node: TestInstance) => boolean) => from.queryAll(test, { includeSelf: true });
const links = (from: TestInstance) => all(from, (n) => n.props.accessibilityRole === 'link' && typeof n.props.onClick === 'function');
const buttons = (from: TestInstance) => all(from, (n) => n.props.accessibilityRole === 'button' && typeof n.props.onClick === 'function');
const withText = (nodes: TestInstance[], text: string) => nodes.filter((n) => textOf(n) === text);
/** Lets the screen work until `find` has it: a fixed wait is too short on a slow machine. */
async function until<T>(find: () => T | undefined, what: string, limitMs = 5_000): Promise<T> {
  const deadline = Date.now() + limitMs;
  for (;;) {
    const found = find();
    if (found !== undefined) return found;
    if (Date.now() > deadline) throw new Error(`still no ${what} after ${limitMs} ms`);
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
  }
}
const press = async (node: TestInstance, event = 'onClick') => {
  await act(async () => node.props[event]({ nativeEvent: {}, persist: () => undefined }));
  await settle();
};

const labelled = (from: TestInstance, label: string) => all(from, (n) => n.props.accessibilityLabel === label && typeof n.props.onClick === 'function');
const row = (from: TestInstance, text: string) =>
  all(from, (n) => Boolean(n.props.accessibilityHint?.includes('Long-press')) && n.props.accessibilityLabel.startsWith(text))[0];
const rows = (from: TestInstance) => all(from, (n) => Boolean(n.props.accessibilityHint?.includes('Long-press'))).map((n) => n.props.accessibilityLabel as string);
const header = (from: TestInstance, title: string) => all(from, (n) => Boolean(n.props.accessibilityLabel?.startsWith(`${title}, `)))[0];
const type = async (from: TestInstance, text: string) => {
  const [input] = all(from, (n) => n.props.accessibilityLabel === 'Search saved lines' && typeof n.props.onChangeText === 'function');
  await act(async () => input.props.onChangeText(text));
  await settle();
};

const describeIfBuilt = hasDictionary ? describe : describe.skip;
// Longer than a test's few waits under `until`, so a screen that never gets there says what was missing.
jest.setTimeout(30_000);

describeIfBuilt('saved lines on screen', () => {
  let words: { id: number; word: string }[];
  const at = (day: number) => new Date(2026, 11, day, 12);
  const LINE = {
    text: '月が出た',
    translation: '',
    translationBy: null,
    card: null,
    sourceKind: 'song' as const,
    sourceRef: 'lrclib:4242',
    sourceTitle: 'Test Band · Blue Moon Road',
    startMs: 5000,
    endMs: 8000,
  };
  const save = (n: number) => savedLines.saveLine({ ...LINE, wordId: words[n].id }, at(n + 1));

  beforeEach(async () => {
    jest.clearAllMocks();
    kept.clear();
    followed.length = 0;
    mockDb = createNodeDatabase();
    words = await mockDb.getAllAsync("SELECT id, word FROM words WHERE word IN ('月', '出る') GROUP BY word ORDER BY word = '出る'");
  });

  it('shows one quiet row for a lyric saved for two words, and counts it once', async () => {
    await save(0);
    await save(1);
    const screen = await render(<SavedLinesScreen />);
    expect(all(screen, (n) => n.type === 'Text' && textOf(n) === LINE.text)).toHaveLength(1);
    expect(textOf(screen)).toContain('1 line');
    expect(await savedLines.countSavedLines()).toBe(1);
    expect(withText(all(screen, (n) => n.type === 'Text'), `${words[1].word} · ${words[0].word}`)).toHaveLength(1);
    // Nothing else on the row: the source is the section's, the links are on the line's page.
    expect(links(screen)).toHaveLength(0);
    expect(textOf(screen)).toContain('Song · 1 line');
    expect(textOf(screen)).not.toContain('✦');
    await press(row(screen, LINE.text));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/words/saved-line/[key]', params: { key: expect.any(String) } });
  });

  it('deletes every record of the row, each with its tombstone, and names the words first', async () => {
    await save(0);
    await save(1);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const screen = await render(<SavedLinesScreen />);
    const held = row(screen, LINE.text);
    // Held down past React Native's long-press delay.
    await act(async () => held.props.onResponderGrant({ nativeEvent: {}, persist: () => undefined }));
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 700))));
    expect(alert).toHaveBeenCalled();
    const [, message, buttons] = alert.mock.calls[0];
    expect(message).toContain(`${words[1].word} and ${words[0].word}`);
    await act(async () => buttons![1].onPress!());
    await settle();
    expect(await savedLines.getSavedLines()).toEqual([]);
    expect(await mockDb.getAllAsync("SELECT key FROM sync_tombstones WHERE entity = 'savedLine'")).toHaveLength(2);
  });

  /** The page's buttons that name a lyric to edit, when the saved line has no one occurrence. */
  const destinations = (screen: TestInstance) => buttons(screen).map((n) => textOf(n)).filter((label) => / · \d+:\d\d · Line \d+$/.test(label));
  const blueMoon = () =>
    songs.addSong({ lrclibId: 4242, artist: 'Test Band', title: 'Blue Moon Road', durationSec: 200, synced: true, lrc: '[00:01.00]空を見る\n[00:20.00]月が出た' });

  it('links the line page to every word, and to a named lyric when the saved time has no exact occurrence', async () => {
    const songId = await blueMoon();
    await save(0);
    mockKey = (await save(1)).key;
    const screen = await render(<SavedLineScreen />);
    for (const word of words) {
      const link = await until(() => withText(links(screen), `Saved for ${word.word}`)[0], `link “Saved for ${word.word}”`);
      await press(link);
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/words/[id]', params: { id: String(word.id) } });
    }
    const to = await until(() => withText(buttons(screen), 'Test Band · Blue Moon Road · 0:20 · Line 2')[0], 'button for the lyric');
    expect(destinations(screen)).toEqual(['Test Band · Blue Moon Road · 0:20 · Line 2']);
    expect(withText(buttons(screen), 'Open in Reels')).toHaveLength(0);
    await press(to);
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/reels', params: { songId: String(songId), line: '1' } });
  });

  it('offers Open in Reels when the saved line is one exact lyric of the song', async () => {
    const songId = await blueMoon();
    // A line saved in Reels: the song was opened there, so its lines are broken down.
    await loadReelSong(songId);
    await setSongTranslation({ songId, source: 'paste', lines: { 0: 'I look at the sky', 1: 'The moon came out' }, matched: 2, total: 2 });
    mockKey = (await savedLines.saveLine({ ...LINE, startMs: 20_000, endMs: 23_000, wordId: words[0].id }, at(1))).key;
    const screen = await render(<SavedLineScreen />);
    const open = await until(() => withText(buttons(screen), 'Open in Reels')[0], '“Open in Reels”');
    expect(destinations(screen)).toEqual([]);
    await press(open);
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/reels', params: { songId: String(songId), line: '1' } });
  });

  it('offers Open in Reels for an exact lyric without English, not a list of lyrics', async () => {
    const songId = await blueMoon();
    await loadReelSong(songId);
    mockKey = (await savedLines.saveLine({ ...LINE, startMs: 19_400, endMs: 23_000, wordId: words[0].id }, at(1))).key;
    const screen = await render(<SavedLineScreen />);
    await until(() => withText(buttons(screen), 'Open in Reels')[0], '“Open in Reels”');
    expect(destinations(screen)).toEqual([]);
  });

  it('drops the way to Reels once the song is out of the library', async () => {
    const songId = await songs.addSong({ lrclibId: 4242, artist: 'Test Band', title: 'Blue Moon Road', durationSec: 200, synced: true, lrc: '[00:01.00]月が出た' });
    await songs.addSong({ lrclibId: 77, artist: 'Other', title: 'Song', durationSec: 200, synced: true, lrc: '[00:01.00]月が出た' });
    mockKey = (await save(0)).key;
    const before = await render(<SavedLineScreen />);
    await until(() => destinations(before)[0], 'button for the lyric');
    await songs.deleteSong(songId);
    // Open in Reels is looked for after the page shows: wait for the answer, or its absence proves nothing.
    const lookup = jest.spyOn(savedLineReels, 'findReelsTarget');
    const screen = await render(<SavedLineScreen />);
    const answer = await until(() => lookup.mock.results[0], 'look for the line in Reels');
    await act(async () => void (await answer.value));
    lookup.mockRestore();
    expect(textOf(screen)).toContain('Delete saved line');
    expect(buttons(screen).map((n) => n.props.accessibilityLabel)).toContain('More for this line');
    expect(destinations(screen)).toEqual([]);
    expect(withText(buttons(screen), 'Open in Reels')).toHaveLength(0);
  });

  /** Three songs of three lines each: Song C's are the newest. */
  async function saveSongs() {
    let day = 0;
    for (const [ref, title, lines] of [
      ['lrclib:1', 'Song A', ['空が青い', '海が広い', '山が高い']],
      ['lrclib:2', 'Song B', ['犬が走る', '猫が寝る', '鳥が飛ぶ']],
      ['lrclib:3', 'Song C', ['雨が降る', '風が吹く', '雪が舞う']],
    ] as const) {
      for (const text of lines) await savedLines.saveLine({ ...LINE, text, sourceRef: ref, sourceTitle: title, wordId: null }, at((day += 1)));
    }
  }

  it('folds by source, the newest open, and a tap on a header opens it', async () => {
    await saveSongs();
    const screen = await render(<SavedLinesScreen />);
    expect(rows(screen)).toEqual(['雪が舞う', '風が吹く', '雨が降る']);
    expect(header(screen, 'Song C').props.accessibilityState.expanded).toBe(true);
    expect(header(screen, 'Song B').props.accessibilityState.expanded).toBe(false);
    await press(header(screen, 'Song C'));
    await press(header(screen, 'Song B'));
    expect(rows(screen)).toEqual(['鳥が飛ぶ', '猫が寝る', '犬が走る']);
  });

  it('opens both sections when there are only two, with no search or filter over a few lines', async () => {
    await savedLines.saveLine({ ...LINE, text: '空が青い', wordId: null }, at(1));
    await savedLines.saveLine({ ...LINE, text: '犬が走る', sourceRef: 'lrclib:2', wordId: null }, at(2));
    const screen = await render(<SavedLinesScreen />);
    expect(rows(screen)).toEqual(['犬が走る', '空が青い']);
    expect(all(screen, (n) => n.props.accessibilityLabel === 'Search saved lines')).toHaveLength(0);
    expect(labelled(screen, 'Explained')).toHaveLength(0);
  });

  it('searches closed sections too, and says when nothing matches', async () => {
    await saveSongs();
    const screen = await render(<SavedLinesScreen />);
    await type(screen, '海');
    expect(rows(screen)).toEqual(['海が広い']);
    await type(screen, 'song b');
    expect(rows(screen)).toEqual(['鳥が飛ぶ', '猫が寝る', '犬が走る']);
    await type(screen, 'zzz');
    expect(rows(screen)).toEqual([]);
    expect(textOf(screen)).toContain('No lines match.');
  });

  it('marks explained lines and can show only those', async () => {
    await saveSongs();
    keep('海が広い', 'Song A');
    const screen = await render(<SavedLinesScreen />);
    await press(labelled(screen, 'Explained')[0]);
    expect(rows(screen)).toEqual(['海が広い, explained']);
    expect(withText(all(screen, (n) => n.type === 'Text'), '✦ Explained')).toHaveLength(1);
    await press(labelled(screen, 'All')[0]);
    expect(rows(screen)).toHaveLength(3);
  });

  it('marks a line explained as part of a phrase', async () => {
    await blueMoon();
    keep('空を見る 月が出た', 'Test Band · Blue Moon Road');
    await savedLines.saveLine({ ...LINE, wordId: null }, at(1));
    const screen = await render(<SavedLinesScreen />);
    await until(() => (rows(screen).includes('月が出た, explained') ? true : undefined), 'the mark');
  });

  describe('the explanation on a line’s page', () => {
    beforeEach(async () => {
      mockKey = (await savedLines.saveLine({ ...LINE, translation: 'The moon came out', wordId: null }, at(1))).key;
    });
    const line = { text: LINE.text, english: 'The moon came out' };
    /** Opens the "⋯" menu; the buttons of the alert it shows. */
    async function menu(screen: TestInstance) {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
      await press(labelled(screen, 'More for this line')[0]);
      const [title, message, choices] = alert.mock.calls.at(-1)!;
      const choose = async (text: string) => {
        await act(async () => choices!.find((c) => c.text === text)!.onPress!());
        await settle();
      };
      return { title, message, names: choices!.map((c) => c.text), choose };
    }
    const asked = () => askFollowUp as jest.Mock;
    const answered = () =>
      asked().mockImplementation(async (_line: object, _title: string, kind: FollowKind, about = '') => {
        follow(kind, about);
        return null;
      });
    const tab = (screen: TestInstance, label: string) => all(screen, (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === label && typeof n.props.onClick === 'function')[0];
    const named = (screen: TestInstance, text: string) => withText(buttons(screen), text);
    const sent = expect.objectContaining({ ...line, blocks: expect.any(Array) });

    it('asks only on a tap, shows the lesson instead of the breakdown, and still has it offline', async () => {
      (explainLine as jest.Mock).mockImplementationOnce(async () => {
        keep(LINE.text, LINE.sourceTitle);
        return null;
      });
      const screen = await render(<SavedLineScreen />);
      expect(explainLine).not.toHaveBeenCalled();
      expect(rows(screen).length).toBeGreaterThan(0);
      expect(tab(screen, 'Breakdown')).toBeUndefined();
      await press(labelled(screen, 'Explain')[0]);
      expect(explainLine).toHaveBeenCalledWith(sent, LINE.sourceTitle, { again: false });
      expect(textOf(screen)).toContain('so が brings it in.');
      expect(textOf(screen)).toContain('Notice the difference');
      expect(textOf(screen)).toContain('the moon did, unlike the rest');
      expect(textOf(screen)).toContain('Remember');
      expect(textOf(screen)).toContain('✦ Claude Haiku · not certain');
      expect(rows(screen)).toHaveLength(0);
      expect(labelled(screen, 'Explain')).toHaveLength(0);

      const later = await render(<SavedLineScreen />);
      expect(tab(later, 'Explanation by AI').props.accessibilityState.checked).toBe(true);
      await press(tab(later, 'Breakdown'));
      expect(rows(later).length).toBeGreaterThan(0);
      expect(textOf(later)).not.toContain('so が brings it in.');
      expect(explainLine).toHaveBeenCalledTimes(1);
      expect(asked()).not.toHaveBeenCalled();
    });

    it('shows usage, a rewrite and a lesson link, and lets me practise the saved example offline', async () => {
      keep(LINE.text, LINE.sourceTitle, {
        unsure: false, usage: 'poetic', bridge: 'The subject marker from your lesson.',
        natural: { japanese: '月が出ている。', says: 'This describes what you see now.' },
        example: { japanese: '猫が来た。', says: 'A cat came.' },
      });
      const screen = await render(<SavedLineScreen />);
      expect(textOf(screen).match(/Poetic phrasing/g)).toHaveLength(1);
      expect(textOf(screen)).toContain('This describes what you see now.');
      expect(textOf(screen)).toContain('The subject marker from your lesson.');
      expect(textOf(screen)).not.toContain('A cat came.');
      await press(named(screen, 'Try it yourself')[0]);
      expect(textOf(screen)).toContain('A cat came.');
      expect(labelled(screen, 'Pronounce answer')).toHaveLength(0);
      await press(named(screen, 'Reveal answer')[0]);
      expect(textOf(screen)).toContain('One possible answer');
      expect(asked()).not.toHaveBeenCalled();
      expect(explainLine).not.toHaveBeenCalled();
    });

    it('reads the answer’s kanji, shows the line around it speaks of, and copies plain text', async () => {
      const spy = jest.spyOn(explainText, 'lineContext').mockResolvedValue({
        line: [],
        before: [{ text: '海を見た', segments: [{ text: '海', reading: 'うみ' }, { text: 'を' }, { text: '見', reading: 'み' }, { text: 'た' }], english: 'I saw the sea' }],
        after: [{ text: '風が来る', segments: [], english: null }],
      });
      keep(LINE.text, LINE.sourceTitle, { body: ['It goes on from 海を in the line before.'], compare: [], remember: '' });
      const screen = await render(<SavedLineScreen />);
      expect(textOf(screen)).toContain('Line before');
      expect(textOf(screen)).toContain('I saw the sea');
      expect(textOf(screen)).not.toContain('Next line');
      expect(textOf(screen)).toContain('うみ');
      const [paragraph] = all(screen, (n) => n.props.accessibilityLabel === 'It goes on from 海を in the line before.' && typeof n.props.onAccessibilityAction === 'function');
      await act(async () => paragraph.props.onAccessibilityAction({ nativeEvent: { actionName: 'copy' } }));
      expect(jest.requireMock('expo-clipboard').setStringAsync).toHaveBeenLastCalledWith('It goes on from 海を in the line before.');
      spy.mockRestore();
    });

    /** Opens "Ask…" and gives its choices. */
    const askMenu = async (screen: TestInstance) => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
      await press(named(screen, 'Ask…')[0]);
      return alert.mock.calls.at(-1)![2]!;
    };
    const choose = async (screen: TestInstance, text: string) => {
      const choice = (await askMenu(screen)).find((c) => c.text === text)!;
      await act(async () => choice.onPress!());
      await settle();
    };

    it('asks a follow-up at once, shows it under its heading and drops its button', async () => {
      keep(LINE.text, LINE.sourceTitle);
      answered();
      const screen = await render(<SavedLineScreen />);
      await press(named(screen, 'More simply')[0]);
      expect(asked()).toHaveBeenCalledWith(sent, LINE.sourceTitle, 'simpler', '');
      expect(textOf(screen)).toContain('Answer about simpler');
      expect(textOf(screen)).toContain('a star is out');
      // Its button is gone: what is left is the answer's own row, open.
      expect(named(screen, 'More simply').map((n) => n.props.accessibilityState.expanded)).toEqual([true]);
      expect(named(screen, 'Another example')).toHaveLength(1);
      await choose(screen, 'Why が?');
      expect(asked()).toHaveBeenLastCalledWith(sent, LINE.sourceTitle, 'particle', 'が');
      expect(textOf(screen)).toContain('Answer about particle');
      expect((await askMenu(screen)).map((c) => c.text)).toEqual(['Similar grammar', 'My own question', 'Cancel']);
    });

    it('folds the example that gives away the answer and copies plain Japanese after reveal', async () => {
      keep(LINE.text, LINE.sourceTitle, { unsure: false });
      answered();
      const screen = await render(<SavedLineScreen />);
      await press(named(screen, 'Another example')[0]);
      expect(textOf(screen)).toContain('Answer about example');
      await press(named(screen, 'Try it yourself')[0]);
      expect(textOf(screen)).not.toContain('Answer about example');
      expect(textOf(screen)).toContain('a star is out');
      expect(labelled(screen, '星が出た')).toHaveLength(0);
      await press(named(screen, 'Reveal answer')[0]);
      const [answer] = all(screen, (n) => n.props.accessibilityLabel === '星が出た' && typeof n.props.onAccessibilityAction === 'function');
      await act(async () => answer.props.onAccessibilityAction({ nativeEvent: { actionName: 'copy' } }));
      expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith('星が出た');
      await press(labelled(screen, 'Another example')[0]);
      await press(named(screen, 'Hide answer')[0]);
      expect(labelled(screen, '星が出た')).toHaveLength(0);
      expect(asked()).toHaveBeenCalledTimes(1);
    });

    it('folds the answers kept from before; a tap opens one', async () => {
      keep(LINE.text, LINE.sourceTitle);
      answered();
      await press(named(await render(<SavedLineScreen />), 'More simply')[0]);
      const screen = await render(<SavedLineScreen />);
      expect(textOf(screen)).toContain('More simply');
      expect(textOf(screen)).not.toContain('Answer about simpler');
      await press(labelled(screen, 'More simply')[0]);
      expect(textOf(screen)).toContain('Answer about simpler');
    });

    it('offers a choice of the particles not asked yet', async () => {
      await savedLines.saveLine({ ...LINE, text: '空に月が出た', wordId: null }, at(2));
      mockKey = (await savedLines.getSavedLines()).find((l) => l.text === '空に月が出た')!.key;
      keep('空に月が出た', LINE.sourceTitle);
      answered();
      const screen = await render(<SavedLineScreen />);
      expect((await askMenu(screen)).map((c) => c.text)).toEqual(['Why に?', 'Why が?', 'Similar grammar', 'My own question', 'Cancel']);
      expect(asked()).not.toHaveBeenCalled();
      await choose(screen, 'Why に?');
      expect(asked().mock.calls[0].slice(2)).toEqual(['particle', 'に']);
      expect((await askMenu(screen)).map((c) => c.text)).toEqual(['Why が?', 'Similar grammar', 'My own question', 'Cancel']);
    });

    it('takes a typed question, cut to size; an empty one asks nothing', async () => {
      keep(LINE.text, LINE.sourceTitle);
      answered();
      const prompt = jest.spyOn(Alert, 'prompt').mockImplementation(() => undefined);
      const screen = await render(<SavedLineScreen />);
      const ask = async (typed: string) => {
        await choose(screen, 'My own question');
        const choices = prompt.mock.calls.at(-1)![2] as { text: string; onPress?: (typed: string) => void }[];
        await act(async () => choices.find((c) => c.text === 'Ask')!.onPress!(typed));
        await settle();
      };
      await ask('   ');
      expect(asked()).not.toHaveBeenCalled();
      await ask('あ'.repeat(MAX_QUESTION + 5));
      expect(asked()).toHaveBeenCalledWith(sent, LINE.sourceTitle, 'question', 'あ'.repeat(MAX_QUESTION));
      expect(named(screen, 'Ask…')).toHaveLength(1);
    });

    it('holds the other buttons while one is out, and says why it failed', async () => {
      keep(LINE.text, LINE.sourceTitle);
      let answer: (problem: string) => void = () => undefined;
      asked().mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
      const screen = await render(<SavedLineScreen />);
      await press(named(screen, 'Another example')[0]);
      expect(named(screen, 'Asking…')[0].props.accessibilityState.disabled).toBe(true);
      expect(named(screen, 'More simply')[0].props.accessibilityState.disabled).toBe(true);
      await act(async () => answer('offline'));
      await settle();
      expect(textOf(screen)).toContain('Problem: offline');
      expect(named(screen, 'Another example')[0].props.accessibilityState.disabled).toBe(false);
    });

    it('asks again only from the menu, which says what it costs', async () => {
      keep(LINE.text, LINE.sourceTitle);
      await act(async () => useExplain.setState({ keys: { claude: true, openai: true } }));
      const screen = await render(<SavedLineScreen />);
      const asked = await menu(screen);
      expect(asked.title).toBe('More for this line');
      expect(asked.message).toBe('Asking again goes to Claude Opus and counts toward your limit.');
      expect(asked.names).toEqual(['Ask again', 'Open ChatGPT', 'Open Claude', 'Cancel']);
      expect(explainLine).not.toHaveBeenCalled();
      await asked.choose('Ask again');
      expect(explainLine).toHaveBeenCalledWith(sent, LINE.sourceTitle, { again: true });
      await act(async () => useExplain.setState({ keys: { claude: false, openai: false } }));
    });

    it('says a problem in one line and keeps the button', async () => {
      (explainLine as jest.Mock).mockImplementationOnce(async () => 'busy');
      const screen = await render(<SavedLineScreen />);
      await press(labelled(screen, 'Explain')[0]);
      expect(textOf(screen)).toContain('Problem: busy');
      expect(labelled(screen, 'Explain')).toHaveLength(1);
      expect(mockPush).not.toHaveBeenCalled();
    });

    it('never calls an empty answer a rule', async () => {
      keep(LINE.text, LINE.sourceTitle, { body: [], compare: [], remember: '', unsure: false });
      const screen = await render(<SavedLineScreen />);
      expect(textOf(screen)).toContain('No explanation returned.');
      expect(named(screen, 'Ask…')).toHaveLength(0);
      expect(labelled(screen, 'Explain')).toHaveLength(0);
    });

    it('opens AI help when there is no key', async () => {
      (explainLine as jest.Mock).mockImplementationOnce(async () => 'no-key');
      const screen = await render(<SavedLineScreen />);
      await press(labelled(screen, 'Explain')[0]);
      expect(mockPush).toHaveBeenLastCalledWith('/ai-help');
      expect(textOf(screen)).not.toContain('Problem');
    });

    it('reports whether the question can be pasted when a chat fails to open', async () => {
      jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('unavailable'));
      const screen = await render(<SavedLineScreen />);
      const actions = await menu(screen);
      await actions.choose('Open ChatGPT');
      expect(Alert.alert).toHaveBeenLastCalledWith('Couldn’t open ChatGPT', expect.stringContaining('paste it'));
      (Clipboard.setStringAsync as jest.Mock).mockResolvedValueOnce(false);
      await actions.choose('Open Claude');
      expect(Alert.alert).toHaveBeenLastCalledWith('Couldn’t open Claude', expect.stringContaining('couldn’t be copied'));
      expect(explainLine).not.toHaveBeenCalled();
    });

    it('copies the question before it opens a service', async () => {
      const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
      const copy = Clipboard.setStringAsync as jest.Mock;
      const screen = await render(<SavedLineScreen />);
      const asked = await menu(screen);
      expect(asked.message).toBeUndefined();
      expect(asked.names).toEqual(['Open ChatGPT', 'Open Claude', 'Cancel']);
      await asked.choose('Open ChatGPT');
      expect(copy.mock.calls[0][0]).toContain(LINE.text);
      expect(open).toHaveBeenLastCalledWith(expect.stringContaining('https://chatgpt.com/?q='));
      expect(copy.mock.invocationCallOrder[0]).toBeLessThan(open.mock.invocationCallOrder[0]);
      await asked.choose('Open Claude');
      expect(open).toHaveBeenLastCalledWith(expect.stringContaining('https://claude.ai/new?q='));
      expect(explainLine).not.toHaveBeenCalled();
    });
  });

  describe('the English of a line saved in Reels', () => {
    const PAGE = 'https://example.com/invented';
    const stored = () => mockDb.getAllAsync('SELECT translation FROM mined_sentences');
    async function saveFromReels(source: TranslationSource = 'lyricstranslate') {
      const songId = await songs.addSong({ lrclibId: 4242, artist: 'Test Band', title: 'Blue Moon Road', durationSec: 200, synced: true, lrc: '[00:05.00]月が出た' });
      await setSongTranslation({ songId, source, url: PAGE, lines: { 0: 'The moon came out' }, matched: 1, total: 1 });
      mockKey = (await savedLines.saveLine({ ...LINE, wordId: null }, at(1))).key;
      return songId;
    }

    it('shows on the list and the page, credited, and writes it nowhere', async () => {
      await saveFromReels();
      expect(rows(await render(<SavedLinesScreen />))).toEqual([`${LINE.text}, The moon came out`]);
      const screen = await render(<SavedLineScreen />);
      expect(textOf(screen)).toContain('The moon came out');
      const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
      await press(withText(links(screen), 'Translation: LyricsTranslate')[0]);
      expect(open).toHaveBeenCalledWith(PAGE);
      await press(labelled(screen, 'Explain')[0]);
      expect(explainLine).toHaveBeenCalledWith(expect.objectContaining({ text: LINE.text, english: 'The moon came out' }), LINE.sourceTitle, { again: false });
      expect(await stored()).toEqual([{ translation: '' }]);
    });

    it('is looked up when its folded section is opened', async () => {
      await saveFromReels();
      for (const [n, ref] of ['lrclib:1', 'lrclib:2'].entries()) await savedLines.saveLine({ ...LINE, text: '空が青い', sourceRef: ref, sourceTitle: ref, wordId: null }, at(n + 2));
      const screen = await render(<SavedLinesScreen />);
      expect(textOf(screen)).not.toContain('The moon came out');
      await press(header(screen, LINE.sourceTitle));
      expect(textOf(screen)).toContain('The moon came out');
    });

    it('is searched for in sections never opened, and no match is said only after looking', async () => {
      await saveFromReels();
      await saveSongs();
      const screen = await render(<SavedLinesScreen />);
      expect(textOf(screen)).not.toContain('The moon came out');
      await type(screen, 'moon came out');
      expect(rows(screen)).toEqual([`${LINE.text}, The moon came out`]);
      await type(screen, 'zzz');
      expect(textOf(screen)).toContain('No lines match.');
    });

    it('is gone with the song', async () => {
      await songs.deleteSong(await saveFromReels());
      const screen = await render(<SavedLineScreen />);
      expect(textOf(screen)).toContain('Delete saved line');
    expect(buttons(screen).map((n) => n.props.accessibilityLabel)).toContain('More for this line');
      expect(textOf(screen)).not.toContain('The moon came out');
    });

    it('is never a machine translation', async () => {
      await saveFromReels('machine');
      expect(rows(await render(<SavedLinesScreen />))).toEqual([LINE.text]);
      expect(textOf(await render(<SavedLineScreen />))).not.toContain('The moon came out');
    });
  });

  it('gives a pattern page the lyric once', async () => {
    await savedLines.saveLine({ ...LINE, text: '月を見てください', wordId: words[0].id }, at(1));
    await savedLines.saveLine({ ...LINE, text: '月を見てください', wordId: words[1].id }, at(2));
    const pattern = GRAMMAR_PATTERNS.find((p) => p.search.includes('てください'))!;
    const examples = await getPatternInSavedLines(pattern, 5);
    expect(examples).toHaveLength(1);
    const [example] = examples;
    const open = jest.fn();
    const screen = await render(<ExampleBlock example={example} onOpen={open} />);
    await press(labelled(screen, `Open saved line from ${LINE.sourceTitle}`)[0]);
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/words/saved-line/[key]', params: { key: example.savedKey } });
    expect((await savedLines.getSavedLine(example.savedKey!))?.text).toBe('月を見てください');
    expect(open).not.toHaveBeenCalled();
  });
});
