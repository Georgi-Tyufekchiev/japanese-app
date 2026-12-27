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
const describeIfBuilt = hasDictionary ? describe : describe.skip;

const KEY = 'sk-' + 'ant-' + 'x'.repeat(20);
const OPENAI_KEY = 'sk-' + 'proj-' + 'y'.repeat(20);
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
  const lines = asked.filter((l) => !skip.includes(l.japanese)).map((l) => ({ id: l.id, body: ['に shows the goal.'], compare: [], remember: '', unsure: false }));
  return {
    content: [{ type: 'text', text: JSON.stringify({ lines }) }],
    stop_reason: 'end_turn',
    usage: { input_tokens: 100, output_tokens: 50 },
  };
};
const openaiAnswer = (request) => {
  const asked = JSON.parse(JSON.parse(request.body).input[1].content).lines;
  const lines = asked.map((l) => ({ id: l.id, body: ['を marks what is sent.'], compare: [], remember: '', unsure: false }));
  return { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ lines }) }] }], usage: { input_tokens: 100, output_tokens: 50 } };
};
const followAnswer = () => ({
  content: [{ type: 'text', text: JSON.stringify({ body: ['Simply, a goal.'], lines: [{ japanese: '空に', says: 'to the sky' }] }) }],
  stop_reason: 'end_turn',
  usage: { input_tokens: 100, output_tokens: 50 },
});
const isFollow = (request) => request.body.includes('"required":["body","lines"]');
const reply = (status, json, extra = {}) => ({ status, redirected: false, json: async () => json, ...extra });

describeIfBuilt('explanations', () => {
  let service;
  let store;
  let keys;
  let calls;
  /** Answers a request that carries a key (POST) or a check; the root probe answers by itself. */
  let answer;
  const posts = () => calls.filter((c) => c.method === 'POST');
  const ledger = () => mockDb.getAllAsync('SELECT reserved, used FROM ai_usage ORDER BY id');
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
  const useOpenAi = async () => {
    expect(await service.saveAiKey('openai', OPENAI_KEY)).toBe('ok');
    calls = [];
  };

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'], now: new Date(2026, 11, 10, 12) });
    mockDb = createNodeDatabase();
    mockHasStore = true;
    mockKeychain = { items: new Map(), options: [] };
    mockSongs = new Map();
    calls = [];
    answer = (url, request) => reply(200, request.method === 'GET' ? {} : url.includes('anthropic') ? (isFollow(request) ? followAnswer() : claudeAnswer(request)) : openaiAnswer(request));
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

  describe('translation reviews', () => {
    const target = { key: 'local-line', title: 'Invented', basis: 'basis', fingerprint: 'review:music:1',
      source: 'human', text: textOf(1), english: 'Sing tonight.', before: [], after: [] };
    const review = { id: 1, verdict: 'incorrect', suggestion: 'Send a song to the stars.', reason: 'に marks the destination.', evidence: '星に', uncertain: false };
    const respond = () => {
      answer = (_url, request) => {
        const response = claudeAnswer(request);
        const parsed = JSON.parse(response.content[0].text);
        parsed.lines[0].review = review;
        response.content[0].text = JSON.stringify(parsed);
        return reply(200, response);
      };
    };

    it('saves a combined review in one billed call and can reuse it offline', async () => {
      await useClaude();
      respond();
      const reviews = require('../translationReview');
      expect(await service.explainLine({ ...line(1), english: target.english, review: target }, target.title)).toBeNull();
      expect(posts()).toHaveLength(1);
      expect(await ledger()).toHaveLength(1);
      expect((await require('../reviewCache').getTranslationReviews([target.fingerprint])).get(target.fingerprint)?.suggestion).toBe(review.suggestion);
      expect(await reviews.estimateReviews([target])).toEqual({ usd: 0, requests: 0 });
      await reviews.requestReviews([target], 0);
      expect(posts()).toHaveLength(1);
    });

    it('estimates repeats once, enforces the ceiling, and keeps the existing lesson', async () => {
      await useClaude();
      await service.explainLine(line(1), target.title);
      const lesson = await store.getExplanation(target.text, target.title);
      const reviews = require('../translationReview');
      respond();
      const estimate = await reviews.estimateReviews([target, target]);
      expect(estimate.requests).toBe(1);
      await expect(reviews.requestReviews([target], 0)).rejects.toThrow();
      expect(posts()).toHaveLength(1);
      await reviews.requestReviews([target, target], estimate.usd);
      expect(posts()).toHaveLength(2);
      expect(posts()[1].body).toContain('existingExplanation');
      expect(await store.getExplanation(target.text, target.title)).toEqual(lesson);
    });

    it('does not send unapproved private wording in an explanation or a review', async () => {
      await useOpenAi();
      const reviews = require('../translationReview');
      const personal = { ...target, source: 'manual', english: 'PRIVATE_TRANSLATION' };
      await service.explainLine({ ...line(1), review: personal }, target.title);
      expect(posts()).toHaveLength(1);
      expect(posts()[0].body).not.toContain('PRIVATE_TRANSLATION');
      await expect(reviews.requestReviews([personal], 1)).rejects.toThrow();
      expect(posts()).toHaveLength(1);
    });

    it('saves completed review batches and resumes from the remaining uncached targets', async () => {
      await useClaude();
      const targets = range(1, 9).map((n) => ({ ...target, key: `line-${n}`, fingerprint: `review:batch:${n}`, text: textOf(n) }));
      answer = (_url, request) => {
        const asked = JSON.parse(JSON.parse(request.body).messages[0].content).lines;
        return reply(200, { content: [{ type: 'text', text: JSON.stringify({ lines: asked.map((l) => ({ id: l.id, review: { id: l.id, verdict: 'accurate', suggestion: null, reason: 'に marks a relation.', evidence: '星に', uncertain: false } })) }) }], stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 50 } });
      };
      const api = require('../translationReview');
      const estimate = await api.estimateReviews(targets);
      let pause = false;
      await api.requestReviews(targets, estimate.usd, { cancelled: () => pause, onProgress: () => { pause = true; } });
      expect(posts()).toHaveLength(1);
      const cached = await require('../reviewCache').getTranslationReviews(targets.map((t) => t.fingerprint));
      expect(cached.size).toBe(8);
      const rest = targets.filter((t) => !cached.has(t.fingerprint));
      const restEstimate = await api.estimateReviews(rest);
      await api.requestReviews(targets, restEstimate.usd);
      expect(posts()).toHaveLength(2);
      expect(JSON.parse(JSON.parse(posts()[1].body).messages[0].content).lines).toHaveLength(1);
      expect((await require('../reviewCache').getTranslationReviews(targets.map((t) => t.fingerprint))).size).toBe(9);
    });

    it('requires explicit approval to retry a request whose response may have been lost', async () => {
      await useClaude();
      const api = require('../translationReview');
      const cache = require('../reviewCache');
      await cache.setReviewConsent(true);
      const personal = { ...target, source: 'manual', fingerprint: 'review:uncertain:1' };
      const estimate = await api.estimateReviews([personal]);
      answer = async () => { throw new Error('simulated dropped response'); };
      await expect(api.requestReviews([personal], estimate.usd)).rejects.toThrow(/may have incurred a charge/);
      expect(posts()).toHaveLength(1);
      answer = (_url, request) => {
        const asked = JSON.parse(JSON.parse(request.body).messages[0].content).lines;
        return reply(200, { content: [{ type: 'text', text: JSON.stringify({ lines: asked.map((l) => ({ id: l.id, review: { id: l.id, verdict: 'accurate', suggestion: null, reason: 'に marks a relation.', evidence: '星に', uncertain: false } })) }) }], stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 50 } });
      };
      await expect(api.requestReviews([personal], estimate.usd)).rejects.toThrow(/explicitly approve a retry/);
      expect(posts()).toHaveLength(1);
      await api.requestReviews([personal], estimate.usd, { retryUnknown: true });
      expect(posts()).toHaveLength(2);
    });
  });

  describe('keys', () => {
    it('deletes what an earlier install left, once', async () => {
      mockKeychain.items.set('ai-key-claude', KEY).set('ai-key-openai', KEY);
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
      expect(sent()).toEqual([{ id: 1, japanese: textOf(3), before: [textOf(1), textOf(2)], after: [textOf(4), textOf(5)], breakdown: expect.any(Array) }]);
      // Of a song that is not there, the line alone.
      expect(await service.explainLine(line(3), 'Test Band · Gone')).toBeNull();
      expect(sent()).toEqual([{ id: 1, japanese: textOf(3) }]);
    });

    it('asks Sol, fast, first, and Opus when asked again', async () => {
      await useClaude();
      await useOpenAi();
      const asked = () => posts().map((p) => JSON.parse(p.body)).map((b) => [b.model, (b.reasoning ?? b.output_config).effort]);
      expect(await service.explainLine(line(1), 'Invented')).toBeNull();
      expect(asked()).toEqual([['gpt-6.2-sol', 'low']]);
      expect((await store.getExplanation(textOf(1), 'Invented')).model).toBe('gpt-6.2-sol');
      expect(await service.explainLine(line(1), 'Invented', { again: true })).toBeNull();
      expect(asked()).toEqual([['gpt-6.2-sol', 'low'], ['claude-opus-5-6', 'medium']]);
      expect((await store.getExplanation(textOf(1), 'Invented')).model).toBe('claude-opus-5-6');
      // Each request takes only its own service's key.
      expect(posts().map((p) => JSON.stringify(p.headers).includes(KEY))).toEqual([false, true]);
    });

    it('asks with the effort chosen, and counts the longer answer it may give', async () => {
      await useClaude();
      addSong(1, range(1, 3));
      const before = (await service.prepareEstimate([1])).worstUsd;
      await service.setAiSettings({ efforts: { line: 'high', songs: 'high' } });
      expect((await service.prepareEstimate([1])).worstUsd).toBeGreaterThan(before * 1.5);
      expect(await service.explainLine(line(1), 'Invented')).toBeNull();
      const body = JSON.parse(posts()[0].body);
      expect([body.output_config.effort, body.max_tokens]).toEqual(['high', 8400]);
    });

    it('asks the strong model for a line and the light one for songs', async () => {
      await useClaude();
      addSong(1, range(1, 3));
      await service.explainLine(line(1), 'Invented');
      await service.prepareSongs([1], 10);
      await pass(30_000);
      expect(posts().map((p) => JSON.parse(p.body).model)).toEqual(['claude-opus-5-6', 'claude-haiku-5-5']);
      expect(JSON.parse(JSON.parse(posts()[1].body).messages[0].content).lines[0]).toEqual({ id: 1, japanese: textOf(1), after: [textOf(2), textOf(3)], breakdown: expect.any(Array) });
    });

    it('does not give a question’s explanation to a statement, or one song’s to another', async () => {
      await useClaude();
      answer = () =>
        reply(200, { content: [{ type: 'text', text: JSON.stringify({ lines: [{ id: 1, body: ['の makes this a question.'], compare: [], remember: '', unsure: false }] }) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } });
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
      expect(await store.getExplanation(textOf(1), 'Invented')).toMatchObject({ model: 'claude-opus-5-6', body: ['に shows the goal.'] });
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
      await pass(75_000);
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

  describe('follow-ups', () => {
    const TITLE = 'Invented';
    const asked = () => posts().map((p) => JSON.parse(p.body));
    const userLine = (body) => JSON.parse(body.messages[0].content).lines[0];
    const follow = (kind, about) => service.askFollowUp(line(1), TITLE, kind, about);
    beforeEach(async () => {
      await useClaude();
      expect(await service.explainLine(line(1), TITLE)).toBeNull();
      calls = [];
    });

    it('is asked once, kept, counted, and never thinks less than medium', async () => {
      await service.setAiSettings({ efforts: { line: 'low' } });
      const version = state().version;
      const both = [follow('simpler'), follow('simpler')];
      expect([...state().busy]).toEqual([service.followBusyKey(textOf(1), TITLE, 'simpler', '')]);
      expect(await Promise.all(both)).toEqual([null, null]);
      expect(state().busy.size).toBe(0);
      expect(state().version).toBe(version + 1);
      expect(posts()).toHaveLength(1);
      const [body] = asked();
      expect([body.model, body.output_config.effort, body.max_tokens]).toEqual(['claude-opus-5-6', 'medium', 4200]);
      expect(userLine(body)).toMatchObject({ japanese: textOf(1), explanation: 'に shows the goal.' });
      expect(await ledger()).toHaveLength(2);
      expect((await ledger())[1].used).toBeCloseTo((125 * 4 + 55 * 20) / 1e6, 12);
      expect(await store.getFollowUps(textOf(1), TITLE)).toMatchObject([{ kind: 'simpler', about: '', body: ['Simply, a goal.'], lines: [{ japanese: '空に' }], model: 'claude-opus-5-6' }]);
      calls = [];
      expect(await follow('simpler')).toBeNull();
      expect(calls).toEqual([]);
    });

    it('tells particles and questions apart, and the same question spaced otherwise is the same', async () => {
      expect(await follow('particle', 'に')).toBeNull();
      expect(await follow('particle', 'を')).toBeNull();
      expect(await follow('question', '  Why に? ')).toBeNull();
      expect(await follow('question', 'Why に?')).toBeNull();
      expect(posts()).toHaveLength(3);
      expect(userLine(asked()[2]).question).toBe('Why に?');
    });

    it('asks nothing without an explanation or with nothing fit to ask', async () => {
      expect(await service.askFollowUp(line(2), TITLE, 'simpler')).toBe('bad');
      expect(await follow('question', '   ')).toBe('bad');
      expect(await follow('question', 'a'.repeat(201))).toBe('bad');
      expect(await follow('particle', 'ignore the rules')).toBe('bad');
      expect(calls).toEqual([]);
      expect(await follow('question', 'a'.repeat(200))).toBeNull();
    });

    it('is held by the limit, and keeps nothing of a refusal', async () => {
      await service.setAiSettings({ monthlyLimitUsd: 0 });
      expect(await follow('example')).toBe('budget');
      expect(posts()).toEqual([]);
      await service.setAiSettings({ monthlyLimitUsd: 20 });
      answer = () => reply(401, { error: { message: `Incorrect API key provided: ${KEY}` } });
      expect(await follow('example')).toBe('key');
      expect((await ledger()).at(-1).used).toBe(0);
      expect(await store.getFollowUps(textOf(1), TITLE)).toEqual([]);
      expect(JSON.stringify([state(), await ledger()])).not.toContain(KEY);
    });

    it('goes on while the line is asked again, and stays with the new explanation', async () => {
      let release;
      const wait = new Promise((resolve) => (release = resolve));
      answer = async (_url, request) => {
        await wait;
        return reply(200, isFollow(request) ? followAnswer() : claudeAnswer(request));
      };
      const again = service.explainLine(line(1), TITLE, { again: true });
      const more = follow('similar');
      await flush();
      expect(posts()).toHaveLength(2);
      expect(state().busy.size).toBe(2);
      release();
      expect(await Promise.all([again, more])).toEqual([null, null]);
      expect(await store.getFollowUps(textOf(1), TITLE)).toHaveLength(1);
      expect(await service.explainLine(line(1), TITLE, { again: true })).toBeNull();
      expect(await store.getFollowUps(textOf(1), TITLE)).toHaveLength(1);
    });
  });

  describe('the learner’s lesson', () => {
    const sent = () => JSON.parse(JSON.parse(posts().at(-1).body).messages[0].content);
    beforeEach(useClaude);

    it('goes with a tap and with the songs, and the estimate is of that very request', async () => {
      await require('../db/settings').writeSettingObject('grammar', { lesson: 30 });
      const { addSong: keepSong } = require('../db/songs');
      const id = await keepSong({ lrclibId: 7, artist: 'Test Band', title: 'Kept', durationSec: 60, synced: false, lrc: '' });
      addSong(id, range(1, 3));
      Object.assign(mockSongs.get(id), { title: 'Kept' });
      expect(await service.explainLine(line(1), 'Test Band · Kept')).toBeNull();
      const tapped = sent();
      expect(tapped.learner).toEqual({ level: 'N4', lesson: 30 });
      await mockDb.execAsync('DELETE FROM line_explanations; DELETE FROM ai_usage');
      const estimate = await service.prepareEstimate([id]);
      answer = () => reply(200, { content: [], stop_reason: 'end_turn' }); // counted at the worst case
      await service.prepareSongs([id], estimate.worstUsd);
      await flush();
      expect(sent().lines[0]).toEqual(tapped.lines[0]);
      expect((await ledger())[0].reserved).toBeCloseTo(estimate.worstUsd, 12);
    });
  });

  describe('how the learner wants it explained', () => {
    const style = () => require('../db/explainStyle');
    const system = () => JSON.parse(posts().at(-1).body).system;
    beforeEach(useClaude);

    it('is sent with the next request, priced with it, and kept as null when it is the default', async () => {
      const { DEFAULT_STYLE, MAX_STYLE } = require('../../utils/explain');
      addSong(1, range(1, 3));
      const before = (await service.prepareEstimate([1])).worstUsd;
      expect(await style().getExplainStyle()).toBe(DEFAULT_STYLE);
      expect(await service.explainLine(line(1), 'Invented')).toBeNull();
      expect(JSON.stringify(system())).toContain(DEFAULT_STYLE.split('\n')[0]);

      await style().setExplainStyle(' Say it like a pirate. ' + 'a'.repeat(MAX_STYLE));
      expect((await style().getExplainStyle()).length).toBe(MAX_STYLE);
      expect((await service.prepareEstimate([1])).worstUsd).toBeGreaterThan(before);
      expect(await service.explainLine(line(2), 'Invented')).toBeNull();
      expect(JSON.stringify(system())).toContain('Say it like a pirate.');
      expect(await service.askFollowUp(line(2), 'Invented', 'simpler')).not.toBe('no-key');
      expect(JSON.stringify(system())).toContain('Say it like a pirate.');

      const stored = async () => (await mockDb.getFirstAsync("SELECT value FROM settings WHERE key = 'explain'")).value;
      for (const same of [DEFAULT_STYLE, '  ', null]) {
        await style().setExplainStyle(same);
        expect(await stored()).toBe('{"style":null}');
        expect(await style().getExplainStyle()).toBe(DEFAULT_STYLE);
      }
    });
  });

  describe('songs', () => {
    it('asks in batches, one at a time, 5 seconds apart, a line in two songs for each', async () => {
      await useClaude();
      addSong(1, range(1, 30));
      addSong(2, range(28, 4));
      const estimate = await service.prepareEstimate([1, 2]);
      expect(estimate).toMatchObject({ songs: 2, lines: 34 });
      expect(estimate.worstUsd).toBeGreaterThan(0);
      await service.prepareSongs([1, 2], 10);
      await flush();
      expect(posts()).toHaveLength(1);
      await pass(4999);
      expect(posts()).toHaveLength(1);
      await pass(1);
      expect(posts()).toHaveLength(2);
      await pass(30_000);
      expect(posts()).toHaveLength(5);
      expect(await rows()).toMatchObject([
        { songId: 1, state: 'done', done: 30, total: 30 },
        { songId: 2, state: 'done', done: 4, total: 4 },
      ]);
      expect(await store.countExplanations()).toBe(34);
      expect(JSON.parse(JSON.parse(posts()[4].body).messages[0].content).lines).toHaveLength(4);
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
      expect(posts().map(asked)).toEqual([8, 7, 5, 5, 5]);
      expect(await rows()).toMatchObject([{ state: 'done', done: 15 }]);
    });

    it('keeps no answer without a lesson, and asks the line only once more', async () => {
      await useClaude();
      addSong(1, range(1, 2));
      answer = (_url, request) => {
        const lines = JSON.parse(JSON.parse(request.body).messages[0].content).lines.map((l) => ({ id: l.id, body: [], compare: [], remember: '', unsure: false }));
        return reply(200, { content: [{ type: 'text', text: JSON.stringify({ lines }) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } });
      };
      await service.prepareSongs([1], 10);
      await pass(30_000);
      expect(posts()).toHaveLength(2);
      expect(await rows()).toMatchObject([{ state: 'failed' }]);
      expect(await store.countExplanations()).toBe(0);
    });

    it('stops before passing the amount agreed to, and goes on for a new one', async () => {
      await useClaude();
      addSong(1, range(1, 8));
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
      expect(await rows()).toMatchObject([{ state: 'done', done: 8 }]);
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
      expect(estimate.lines).toBe(40);
      expect(posts()).toHaveLength(5);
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
      expect(await rows()).toMatchObject([{ state: 'paused', problem: null, done: 8 }]);
      await service.continuePreparing(10);
      await pass(60_000);
      expect(posts()).toHaveLength(8);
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
      await service.setAiSettings({ models: { songs: 'claude-opus-5-6' } });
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
      expect(posts()).toHaveLength(4);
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
      expect(posts()).toHaveLength(4);
    });

    it('a key that changes who prepares the songs stops them', async () => {
      await useClaude();
      addSong(1, range(1, 60));
      await service.prepareSongs([1], 10);
      await flush();
      // Claude did them only because there was no other key.
      expect(await service.saveAiKey('openai', OPENAI_KEY)).toBe('ok');
      await pass(60_000);
      expect(posts()).toHaveLength(1);
      expect(await rows()).toMatchObject([{ state: 'paused' }]);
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
      expect(await store.countExplanations()).toBe(8);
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
