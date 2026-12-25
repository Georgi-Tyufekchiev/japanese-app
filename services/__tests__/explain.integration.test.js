/**
 * Asking for explanations (services/explain.ts + services/explain/): a stood-in network, keychain and song reader, the real
 * ledger. Invented lines only, and keys made of parts. Against the built dict.db; skipped until `npm run db:build`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../db/__testSupport__/nodeDatabase');

let mockDb;
let mockHasStore;
let mockKeychain;
let mockFetch;
let mockSongs;
let mockAppState;
jest.mock('../db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => (mockHasStore ? {} : null) }));
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'this-device',
  setItemAsync: async (name, value, options) => {
    mockKeychain.options.push(options);
    mockKeychain.items.set(name, value);
  },
  getItemAsync: async (name) => mockKeychain.items.get(name) ?? null,
  deleteItemAsync: async (name) => void mockKeychain.items.delete(name),
}));
jest.mock('expo/fetch', () => ({ fetch: (...args) => mockFetch(...args) }));
jest.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return mockAppState.state;
    },
    addEventListener: (_event, listener) => {
      mockAppState.listeners.push(listener);
      return { remove: () => undefined };
    },
  },
}));
jest.mock('../db/songImport', () => ({ loadReelSong: async (id) => mockSongs.get(id) ?? null }));
jest.mock('../db/songGlosses', () => ({ withFittingGlosses: async (songs) => songs }));
jest.mock('../db/songTranslations', () => ({
  getSongTranslation: async () => null,
  deleteSongTranslation: async () => undefined,
  ensureSongTranslationTable: async () => undefined,
}));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

const KEY = 'sk-' + 'ant-' + 'x'.repeat(20);
const GEMINI_KEY = 'g'.repeat(30);
const word = (surface, wordId) => ({ surface, reading: null, kind: 'word', wordId, gloss: 'thing', furigana: [] });
const textOf = (n) => `星に歌を届ける${n}。`;
const songLine = (n, i) => ({
  i,
  tMs: null,
  text: textOf(n),
  jp: true,
  repeat: 1,
  firstIndex: i,
  pieces: [word('星', 100), { surface: 'に', reading: null, kind: 'grammar', wordId: null, gloss: null, furigana: [] }, word('歌', 200)],
});
const addSong = (id, numbers) => mockSongs.set(id, { songId: id, slug: `s${id}`, title: `Invented ${id}`, artist: 'Test Band', lines: numbers.map((n, i) => songLine(n, i)) });
const range = (from, count) => Array.from({ length: count }, (_, i) => from + i);
const line = (n) => ({ text: textOf(n), english: null });

const claudeAnswer = (request, skip = []) => {
  const asked = JSON.parse(JSON.parse(request.body).messages[0].content).lines;
  const lines = asked.filter((l) => !skip.includes(l.japanese)).map((l) => ({ id: l.id, points: [{ text: 'に', why: 'The goal.' }], unsure: false }));
  return {
    content: [{ type: 'text', text: JSON.stringify({ lines }) }],
    stop_reason: 'end_turn',
    usage: { input_tokens: 100, output_tokens: 50 },
  };
};
const geminiAnswer = (request) => {
  const asked = JSON.parse(JSON.parse(request.body).contents[0].parts[0].text).lines;
  const lines = asked.map((l) => ({ id: l.id, points: [{ text: 'を', why: 'The object.' }], unsure: false }));
  return { candidates: [{ content: { parts: [{ text: JSON.stringify({ lines }) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50 } };
};
const reply = (status, json, extra = {}) => ({ status, redirected: false, json: async () => json, ...extra });

describeIfBuilt('explanations', () => {
  let service;
  let store;
  let keys;
  let calls;
  /** Answers a request that carries a key (POST) or a check; the root probe answers by itself. */
  let answer;
  const posts = () => calls.filter((c) => c.method === 'POST');
  const ledger = () => mockDb.getAllAsync('SELECT free, reserved, used FROM ai_usage ORDER BY id');
  const rows = () => store.listQueue();
  const flush = () => jest.advanceTimersByTimeAsync(0);
  const pass = (ms) => jest.advanceTimersByTimeAsync(ms);
  const state = () => service.useExplain.getState();
  const foreground = async (value) => {
    mockAppState.state = value;
    for (const listener of mockAppState.listeners) listener(value);
    await flush();
  };
  /** The app started again on the same phone. */
  const restart = () => {
    jest.resetModules();
    mockAppState = { state: 'active', listeners: [] };
    service = require('../explain');
    store = require('../db/explanations');
    keys = require('../explain/keys');
  };
  const useClaude = async () => {
    expect(await service.saveAiKey('claude', KEY)).toBe('ok');
    calls = [];
  };
  const useGemini = async (free) => {
    expect(await service.saveAiKey('gemini', GEMINI_KEY)).toBe('ok');
    await service.setAiSettings({ geminiFree: free });
    calls = [];
  };

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'], now: new Date(2026, 11, 10, 12) });
    mockDb = createNodeDatabase();
    mockHasStore = true;
    mockKeychain = { items: new Map(), options: [] };
    mockSongs = new Map();
    calls = [];
    answer = (url, request) => reply(200, request.method === 'GET' ? {} : url.includes('anthropic') ? claudeAnswer(request) : geminiAnswer(request));
    mockFetch = async (url, request) => {
      calls.push({ url, ...request });
      if (new URL(url).pathname === '/') return reply(404, {});
      return answer(url, request);
    };
    restart();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  describe('keys', () => {
    it('deletes what an earlier install left, once', async () => {
      mockKeychain.items.set('ai-key-claude', KEY).set('ai-key-openai', KEY).set('ai-key-gemini', GEMINI_KEY);
      expect(await keys.hasKey('claude')).toBe(false);
      expect(mockKeychain.items.size).toBe(0);
      await keys.saveKey('claude', KEY);
      restart();
      expect(await keys.hasKey('claude')).toBe(true);
      expect(mockKeychain.options.at(-1)).toEqual({ keychainAccessible: 'this-device' });
    });

    it('does not delete a key being saved by the first use', async () => {
      await Promise.all([keys.saveKey('claude', KEY), keys.hasKey('claude')]);
      expect(mockKeychain.items.get('ai-key-claude')).toBe(KEY);
    });

    it('stores nothing without the module', async () => {
      mockHasStore = false;
      expect(await service.saveAiKey('claude', KEY)).toBe('no-store');
      expect(await keys.saveKey('claude', KEY)).toBe(false);
      expect(await keys.hasKey('claude')).toBe(false);
      await service.loadExplain();
      expect(state().storeOk).toBe(false);
      await service.setAiSettings({ provider: 'claude' });
      expect(await service.explainLine(line(1), null)).toBe('no-store');
      expect(posts()).toEqual([]);
    });

    it('refuses a key of the wrong kind, or one the service refuses, and keeps none', async () => {
      expect(await service.saveAiKey('openai', KEY)).toBe('other');
      expect(await service.saveAiKey('claude', 'sk-' + 'ant-admin' + 'x'.repeat(20))).toBe('admin');
      expect(await service.saveAiKey('claude', 'short')).toBe('shape');
      expect(calls).toEqual([]);
      answer = () => reply(401, {});
      expect(await service.saveAiKey('claude', KEY)).toBe('wrong');
      expect(mockKeychain.items.size).toBe(0);
      answer = () => reply(403, {});
      expect(await service.saveAiKey('claude', KEY)).toBe('unknown');
      expect(state().keys.claude).toBe(true);
      expect(state().settings.provider).toBe('claude');
      expect(JSON.stringify(state())).not.toContain(KEY);
      expect(await keys.hasKey('claude')).toBe(true);
    });

    it('a removed key asks nothing', async () => {
      await useClaude();
      await service.removeAiKey('claude');
      expect(state().keys.claude).toBe(false);
      expect(await service.explainLine(line(1), null)).toBe('no-key');
      expect(posts()).toEqual([]);
      expect(await ledger()).toEqual([]);
    });
  });

  describe('one line', () => {
    beforeEach(useClaude);

    it('goes with the lines around it, from the song in the library', async () => {
      await useClaude();
      const { addSong: store1 } = require('../db/songs');
      const id = await store1({ lrclibId: 7, artist: 'Test Band', title: 'Kept', durationSec: 60, synced: false, lrc: '' });
      addSong(id, range(1, 5));
      Object.assign(mockSongs.get(id), { title: 'Kept' });
      const sent = () => JSON.parse(JSON.parse(posts().at(-1).body).messages[0].content).lines;
      expect(await service.explainLine(line(3), 'Test Band · Kept')).toBeNull();
      expect(sent()).toEqual([{ id: 1, japanese: textOf(3), before: [textOf(1), textOf(2)], after: [textOf(4), textOf(5)] }]);
      // Of a song that is not there, the line alone.
      expect(await service.explainLine(line(3), 'Test Band · Gone')).toBeNull();
      expect(sent()).toEqual([{ id: 1, japanese: textOf(3) }]);
    });

    it('asks the strong model for a line and the light one for songs', async () => {
      await useClaude();
      addSong(1, range(1, 3));
      await service.explainLine(line(1), 'Invented');
      await service.prepareSongs([1], 10);
      await pass(30_000);
      expect(posts().map((p) => JSON.parse(p.body).model)).toEqual(['claude-opus-5-6', 'claude-haiku-5-5']);
      expect(JSON.parse(JSON.parse(posts()[1].body).messages[0].content).lines[0]).toEqual({ id: 1, japanese: textOf(1), after: [textOf(2), textOf(3)] });
    });

    it('does not give a question’s explanation to a statement, or one song’s to another', async () => {
      await useClaude();
      answer = () =>
        reply(200, { content: [{ type: 'text', text: JSON.stringify({ lines: [{ id: 1, points: [{ text: 'の', why: 'It makes this a question.' }], unsure: false }] }) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } });
      expect(await service.explainLine({ text: '行くの？', english: 'Are you going?' }, 'A')).toBeNull();
      expect(await store.getExplanation('行くの。', 'A')).toBeNull();
      expect(await store.getExplanation('行くの？', 'B')).toBeNull();
      expect(await store.getExplanation('行くの？', 'A')).not.toBeNull();
      await service.explainLine({ text: '行くの。', english: 'I’m going.' }, 'A');
      expect(posts()).toHaveLength(2);
    });

    it('is asked once, kept, and charged what it used', async () => {
      const both = [service.explainLine(line(1), 'Invented'), service.explainLine(line(1), 'Invented')];
      expect(state().busy.size).toBe(1);
      expect(await Promise.all(both)).toEqual([null, null]);
      expect(state().busy.size).toBe(0);
      expect(posts()).toHaveLength(1);
      expect(await store.getExplanation(textOf(1), 'Invented')).toMatchObject({ model: 'claude-opus-5-6', points: [{ text: 'に' }] });
      expect(state().version).toBe(1);
      const [row] = await ledger();
      expect(row.used).toBeCloseTo((125 * 4 + 55 * 20) / 1e6, 12);
      expect(row.reserved).toBeGreaterThan(row.used);
      calls = [];
      expect(await service.explainLine(line(1), 'Invented')).toBeNull();
      expect(calls).toEqual([]);
      expect(await service.explainLine(line(1), 'Invented', { again: true })).toBeNull();
      expect(posts()).toHaveLength(1);
    });

    it('sends the key only in its header, refusing redirects and cookies', async () => {
      await service.explainLine(line(1), null);
      const [probe, post] = calls;
      expect(probe.url).toBe('https://api.anthropic.com/');
      expect(JSON.stringify(probe)).not.toContain(KEY);
      expect(post.url).not.toContain(KEY);
      expect(post.body).not.toContain(KEY);
      expect(post.headers['x-api-key']).toBe(KEY);
      expect(post).toMatchObject({ redirect: 'error', credentials: 'omit' });
    });

    it('costs nothing and sends no key when offline', async () => {
      mockFetch = async (url, request) => {
        calls.push({ url, ...request });
        throw new Error('no network');
      };
      expect(await service.explainLine(line(1), null)).toBe('offline');
      expect(calls).toHaveLength(1);
      expect(JSON.stringify(calls)).not.toContain(KEY);
      expect(await ledger()).toEqual([]);
    });

    it.each([
      [401, 'key'],
      [429, 'busy'],
      [529, 'server'],
      [400, 'bad'],
    ])('charges nothing for a %d, and never passes on what it says', async (status, problem) => {
      answer = () => reply(status, { error: { message: `Incorrect API key provided: ${KEY}` } });
      expect(await service.explainLine(line(1), null)).toBe(problem);
      expect(posts()).toHaveLength(1);
      expect((await ledger())[0].used).toBe(0);
      expect(JSON.stringify([state(), await mockDb.getAllAsync('SELECT * FROM ai_state'), await ledger(), service.problemText(problem, 'claude')])).not.toContain(KEY);
    });

    it.each([
      ['a lost connection', () => Promise.reject(new Error(`lost ${KEY}`)), 'offline'],
      ['a redirect', async () => reply(200, {}, { redirected: true }), 'bad'],
      ['an answer that cannot be read', async () => ({ status: 200, json: () => Promise.reject(new Error(KEY)) }), 'bad'],
      ['no count of what was used', async () => reply(200, { content: [], stop_reason: 'end_turn' }), 'bad'],
    ])('keeps the reservation in full after %s', async (_name, respond, problem) => {
      answer = respond;
      expect(await service.explainLine(line(1), null)).toBe(problem);
      const [row] = await ledger();
      expect(row.used).toBeNull();
      expect(state().usage.monthUsd).toBeCloseTo(row.reserved, 12);
    });

    it('keeps the reservation when a gateway gave up waiting', async () => {
      await useClaude();
      answer = () => reply(504, {});
      expect(await service.explainLine(line(1), null)).toBe('server');
      expect((await ledger())[0].used).toBeNull();
    });

    it('keeps the reservation after a timeout', async () => {
      answer = (_url, request) => new Promise((_resolve, reject) => request.signal.addEventListener('abort', () => reject(new Error('aborted'))));
      const asked = service.explainLine(line(1), null);
      await pass(60_000);
      expect(await asked).toBe('timeout');
      expect((await ledger())[0].used).toBeNull();
      expect(posts()).toHaveLength(1);
    });

    it('sends nothing past the limit', async () => {
      await service.setAiSettings({ monthlyLimitUsd: 0 });
      expect(await service.explainLine(line(1), null)).toBe('budget');
      expect(posts()).toEqual([]);
    });
  });

  describe('songs', () => {
    it('asks in batches, one at a time, 5 seconds apart, a line in two songs for each', async () => {
      await useClaude();
      addSong(1, range(1, 30));
      addSong(2, range(28, 4));
      const estimate = await service.prepareEstimate([1, 2]);
      expect(estimate).toMatchObject({ songs: 2, requests: 3, free: false });
      expect(estimate.worstUsd).toBeGreaterThan(0);
      await service.prepareSongs([1, 2], 10);
      await flush();
      expect(posts()).toHaveLength(1);
      await pass(4999);
      expect(posts()).toHaveLength(1);
      await pass(1);
      expect(posts()).toHaveLength(2);
      await pass(20_000);
      expect(posts()).toHaveLength(3);
      expect(await rows()).toMatchObject([
        { songId: 1, state: 'done', done: 30, total: 30 },
        { songId: 2, state: 'done', done: 4, total: 4 },
      ]);
      expect(await store.countExplanations()).toBe(34);
      expect(JSON.parse(JSON.parse(posts()[2].body).messages[0].content).lines).toHaveLength(4);
      expect(state().running).toBe(false);
    });

    it('asks a line left out once more, then leaves it out', async () => {
      await useClaude();
      addSong(1, range(1, 3));
      answer = (_url, request) => reply(200, claudeAnswer(request, [textOf(2)]));
      await service.prepareSongs([1], 10);
      await pass(30_000);
      expect(posts()).toHaveLength(2);
      expect(await rows()).toMatchObject([{ state: 'done', done: 2, total: 3 }]);
    });

    it('asks the lines of an answer cut short in small batches, once', async () => {
      await useClaude();
      addSong(1, range(1, 15));
      const asked = (request) => JSON.parse(JSON.parse(request.body).messages[0].content).lines.length;
      answer = (_url, request) =>
        reply(200, asked(request) > 5 ? { content: [{ type: 'text', text: '{"lines":[' }], stop_reason: 'max_tokens', usage: { input_tokens: 100, output_tokens: 9500 } } : claudeAnswer(request));
      await service.prepareSongs([1], 10);
      await pass(60_000);
      expect(posts().map(asked)).toEqual([15, 5, 5, 5]);
      expect(await rows()).toMatchObject([{ state: 'done', done: 15 }]);
    });

    it('keeps a line with nothing to explain, so it is not paid for twice', async () => {
      await useClaude();
      addSong(1, range(1, 2));
      answer = (_url, request) => {
        const lines = JSON.parse(JSON.parse(request.body).messages[0].content).lines.map((l) => ({ id: l.id, points: [], unsure: false }));
        return reply(200, { content: [{ type: 'text', text: JSON.stringify({ lines }) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } });
      };
      await service.prepareSongs([1], 10);
      await pass(30_000);
      expect(posts()).toHaveLength(1);
      expect(await rows()).toMatchObject([{ state: 'done', done: 2 }]);
      expect((await service.getExplanation(textOf(1), 'Test Band · Invented 1')).points).toEqual([]);
    });

    it('stops before passing the amount agreed to, and goes on for a new one', async () => {
      await useClaude();
      addSong(1, range(1, 15));
      const estimate = await service.prepareEstimate([1]);
      answer = (_url, request) =>
        reply(200, { content: [{ type: 'text', text: '{"lines":[' }], stop_reason: 'max_tokens', usage: { input_tokens: 1000, output_tokens: JSON.parse(request.body).max_tokens } });
      await service.prepareSongs([1], estimate.worstUsd);
      await pass(60_000);
      const used = (await ledger()).reduce((sum, r) => sum + r.used, 0);
      expect(posts()).toHaveLength(1);
      expect(used).toBeLessThanOrEqual(estimate.worstUsd);
      expect(await rows()).toMatchObject([{ state: 'paused', problem: 'approved' }]);
      answer = (_url, request) => reply(200, claudeAnswer(request));
      await service.continuePreparing((await service.prepareEstimate([1])).worstUsd);
      await pass(60_000);
      expect(await rows()).toMatchObject([{ state: 'done', done: 15 }]);
    });

    it('agrees to exactly what a good run needs', async () => {
      await useClaude();
      addSong(1, range(1, 40));
      const estimate = await service.prepareEstimate([1]);
      answer = (_url, request) => {
        const good = claudeAnswer(request);
        return reply(200, { ...good, usage: undefined }); // counted in full, the most a run can take
      };
      await service.prepareSongs([1], estimate.worstUsd);
      await pass(60_000);
      expect(posts()).toHaveLength(estimate.requests);
      expect(await rows()).toMatchObject([{ state: 'done', done: 40 }]);
    });

    describe('a line asked by a tap and the queue at once', () => {
      let release;
      const held = (make) => {
        const wait = new Promise((resolve) => (release = resolve));
        answer = async (_url, request) => {
          await wait;
          return make(request);
        };
      };

      it('is paid for once when the queue was first', async () => {
        await useClaude();
        addSong(1, [1]);
        held((request) => reply(200, claudeAnswer(request)));
        await service.prepareSongs([1], 10);
        await flush();
        expect(posts()).toHaveLength(1);
        expect(state().busy.size).toBe(1);
        const tap = service.explainLine(line(1), 'Test Band · Invented 1');
        await flush();
        release();
        expect(await tap).toBeNull();
        await pass(30_000);
        expect(posts()).toHaveLength(1);
        expect(state().busy.size).toBe(0);
        expect(await rows()).toMatchObject([{ state: 'done', done: 1 }]);
      });

      it('is paid for once when the tap was first, and the queue asks the others', async () => {
        await useClaude();
        addSong(1, [1, 2]);
        held((request) => reply(200, claudeAnswer(request)));
        const tap = service.explainLine(line(1), 'Test Band · Invented 1');
        await flush();
        await service.prepareSongs([1], 10);
        await flush();
        release();
        expect(await tap).toBeNull();
        await pass(30_000);
        expect(posts().map((p) => JSON.parse(JSON.parse(p.body).messages[0].content).lines.map((l) => l.japanese))).toEqual([[textOf(1)], [textOf(2)]]);
        expect(await rows()).toMatchObject([{ state: 'done', done: 2 }]);
      });

      it('can be asked again after the shared request failed', async () => {
        await useClaude();
        addSong(1, [1]);
        held(() => reply(500, {}));
        await service.prepareSongs([1], 10);
        await flush();
        const tap = service.explainLine(line(1), 'Test Band · Invented 1');
        release();
        expect(await tap).toBe('server');
        await flush();
        answer = (_url, request) => reply(200, claudeAnswer(request));
        expect(await service.explainLine(line(1), 'Test Band · Invented 1')).toBeNull();
        expect(posts()).toHaveLength(2);
      });
    });

    it('a song with nothing explained has failed', async () => {
      await useClaude();
      addSong(1, range(1, 3));
      answer = () => reply(200, { content: [], stop_reason: 'refusal', usage: { input_tokens: 1, output_tokens: 1 } });
      await service.prepareSongs([1], 10);
      await pass(30_000);
      expect(posts()).toHaveLength(2);
      expect(await rows()).toMatchObject([{ state: 'failed', problem: 'bad' }]);
    });

    it('stops and goes on, keeping what was out', async () => {
      await useClaude();
      addSong(1, range(1, 60));
      await service.prepareSongs([1], 10);
      await flush();
      await service.pausePreparing();
      await pass(60_000);
      expect(posts()).toHaveLength(1);
      expect(await rows()).toMatchObject([{ state: 'paused', problem: null, done: 15 }]);
      await service.continuePreparing(10);
      await pass(60_000);
      expect(posts()).toHaveLength(4);
      expect(await rows()).toMatchObject([{ state: 'done', done: 60 }]);
    });

    it('pauses the whole queue at the limit, and on a refused key', async () => {
      await useClaude();
      await service.setAiSettings({ monthlyLimitUsd: 0 });
      addSong(1, range(1, 3));
      addSong(2, range(10, 3));
      await service.prepareSongs([1, 2], 10);
      await pass(30_000);
      expect(posts()).toEqual([]);
      expect(await rows()).toMatchObject([
        { state: 'paused', problem: 'budget' },
        { state: 'paused', problem: 'budget' },
      ]);
      await service.setAiSettings({ monthlyLimitUsd: 1 });
      answer = () => reply(401, {});
      await service.continuePreparing(10);
      await pass(30_000);
      expect(posts()).toHaveLength(1);
      expect((await rows()).map((r) => r.problem)).toEqual(['key', 'key']);
    });

    it('stops when what it costs changes', async () => {
      await useClaude();
      addSong(1, range(1, 60));
      await service.prepareSongs([1], 10);
      await flush();
      await service.setAiSettings({ songModel: { claude: 'claude-opus-5-6' } });
      await pass(60_000);
      expect(posts()).toHaveLength(1);
      expect(await rows()).toMatchObject([{ state: 'paused' }]);
    });

    it('waits while the app is away', async () => {
      await useClaude();
      addSong(1, range(1, 30));
      await service.prepareSongs([1], 10);
      await flush();
      await foreground('background');
      await pass(60_000);
      expect(posts()).toHaveLength(1);
      await foreground('active');
      await pass(60_000);
      expect(posts()).toHaveLength(2);
    });

    it('a paid service waits for Continue after a restart', async () => {
      await useClaude();
      addSong(1, range(1, 30));
      await service.prepareSongs([1], 10);
      await flush();
      await foreground('background');
      restart();
      await service.loadExplain();
      await pass(60_000);
      expect(posts()).toHaveLength(1);
      expect(state().queue.get(1).state).toBe('paused');
      await service.continuePreparing(10);
      await pass(60_000);
      expect(posts()).toHaveLength(2);
    });

    it('free Gemini goes on by itself after a restart, and costs nothing', async () => {
      await useGemini(true);
      addSong(1, range(1, 30));
      await service.prepareSongs([1], 10);
      await flush();
      await foreground('background');
      restart();
      await service.loadExplain();
      await pass(60_000);
      expect(posts()).toHaveLength(2);
      expect(state().queue.get(1).state).toBe('done');
      expect((await ledger()).map((r) => [r.free, r.reserved, r.used])).toEqual([
        [1, 0, 0],
        [1, 0, 0],
      ]);
      expect(state().usage.monthUsd).toBe(0);
    });

    it('a new Gemini key counts money until it is said to be free again', async () => {
      await useGemini(true);
      await service.removeAiKey('gemini');
      expect(state().settings.geminiFree).toBe(false);
      await service.setAiSettings({ geminiFree: true });
      expect(await service.saveAiKey('gemini', 'b'.repeat(30))).toBe('ok');
      expect(await service.explainLine(line(1), 'Invented')).toBeNull();
      const [row] = await ledger();
      expect(row.free).toBe(0);
      expect(row.used).toBeGreaterThan(0);
    });

    it('Gemini counts money unless the key was said to be free', async () => {
      await useGemini(false);
      addSong(1, range(1, 3));
      await service.prepareSongs([1], 10);
      await flush();
      expect((await ledger())[0]).toMatchObject({ free: 0 });
      expect(state().usage.monthUsd).toBeGreaterThan(0);
    });

    it('free Gemini busy twice waits for Google’s next day', async () => {
      await useGemini(true);
      addSong(1, range(1, 3));
      answer = () => reply(429, {});
      expect(await service.explainLine(line(99), null)).toBe('busy');
      expect(await store.getAiState('gemini_blocked_until')).toBeNull();
      calls = [];
      await service.prepareSongs([1], 10);
      await flush();
      expect(posts()).toHaveLength(1);
      await pass(64_000);
      expect(posts()).toHaveLength(1);
      await pass(1000);
      expect(posts()).toHaveLength(2);
      expect(await rows()).toMatchObject([{ state: 'paused', problem: 'today' }]);
      expect(Number(await store.getAiState('gemini_blocked_until'))).toBeGreaterThan(Date.now());
      answer = (_url, request) => reply(200, geminiAnswer(request));
      await service.continuePreparing(10);
      await pass(60_000);
      expect(posts()).toHaveLength(2);
      restart();
      await pass(2 * 86_400_000);
      await service.loadExplain();
      await pass(10_000);
      expect(posts()).toHaveLength(3);
      expect(state().queue.get(1).state).toBe('done');
    });

    it('a deleted song leaves the queue, also midway', async () => {
      await useClaude();
      addSong(1, range(1, 60));
      const songs = require('../db/songs');
      await service.prepareSongs([1], 10);
      await flush();
      await songs.deleteSong(1);
      mockSongs.delete(1);
      await pass(60_000);
      expect(posts()).toHaveLength(1);
      expect(await rows()).toEqual([]);
      expect(state().queue.size).toBe(0);
      expect(await store.countExplanations()).toBe(15);
    });

    it('drops a song on request', async () => {
      await useClaude();
      addSong(1, range(1, 60));
      await service.prepareSongs([1], 10);
      await flush();
      await service.dropFromQueue(1);
      await pass(60_000);
      expect(posts()).toHaveLength(1);
      expect(await rows()).toEqual([]);
    });
  });
});
