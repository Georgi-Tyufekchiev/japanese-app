/**
 * AI explanations on the phone (services/db/explanations.ts): above all, that nothing gets past the spending limit. The
 * real tables; invented lines only. Against the built dict.db; skipped until `npm run db:build`.
 *
 * @jest-environment node
 */
const { explainKey } = require('../../../utils/explain');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

// local times, as the ledger counts them
const at = (month, day, hour = 12) => new Date(2026, month - 1, day, hour);
const NOW = at(12, 10);

describeIfBuilt('explanations and their ledger', () => {
  const store = require('../explanations');
  const backup = require('../backup');
  const { parseBackupSnapshot } = require('../backupFormat');
  const { MODELS } = require('../../../utils/explainModels');
  const model = (id) => MODELS.find((m) => m.id === id);
  const opus = model('claude-opus-5-6');
  const hydrogen = model('gemini-4-hydrogen');
  const lite = model('gemini-3.5-flash-lite');
  const month = async (now = NOW) => (await store.getAiUsage(now)).monthUsd;
  const putSettings = (raw) => store.setAiState('settings', raw);

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('starts at 1 dollar, counting money, with no provider', async () => {
    expect(await store.getAiSettings()).toEqual({
      provider: null,
      model: { gemini: 'gemini-4-hydrogen', claude: 'claude-opus-5-6', openai: 'gpt-6.2-sol' },
      songModel: { gemini: 'gemini-3.5-flash-lite', claude: 'claude-haiku-5-5', openai: 'gpt-6-luna' },
      monthlyLimitUsd: 1,
      geminiFree: false,
    });
  });

  it('lets only one of two requests at once through near the limit', async () => {
    expect((await store.reserve(opus, false, 0.9, NOW)).ok).toBe(true);
    const both = await Promise.all([store.reserve(opus, false, 0.08, NOW), store.reserve(opus, false, 0.08, NOW)]);
    expect(both.map((r) => r.ok).sort()).toEqual([false, true]);
    expect(both.find((r) => !r.ok).problem).toBe('budget');
    expect(await month()).toBeCloseTo(0.98, 10);
  });

  it('refuses what cannot be counted', async () => {
    for (const usd of [-1, 0, NaN, Infinity, undefined]) expect((await store.reserve(opus, false, usd, NOW)).ok).toBe(false);
    expect(await month()).toBe(0);
  });

  it.each([
    ['{"monthlyLimitUsd":1000}', 5],
    ['{"monthlyLimitUsd":-1}', 1],
    ['{"monthlyLimitUsd":"x"}', 1],
    ['{"monthlyLimitUsd":null}', 1],
    ['{"monthlyLimitUsd":1e999}', 5],
    ['not json', 1],
    ['null', 1],
  ])('reads a stored limit %s as %d, never more', async (raw, limit) => {
    await putSettings(raw);
    expect((await store.getAiSettings()).monthlyLimitUsd).toBe(limit);
    expect((await store.reserve(opus, false, limit, NOW)).ok).toBe(true);
    expect((await store.reserve(opus, false, 0.001, NOW)).ok).toBe(false);
  });

  it('cannot be given a limit over 5', async () => {
    expect((await store.setAiSettings({ monthlyLimitUsd: 500 })).monthlyLimitUsd).toBe(5);
    expect((await store.setAiSettings({ monthlyLimitUsd: NaN })).monthlyLimitUsd).toBe(1);
  });

  it('counts the reservation until it is settled, then what was used, once', async () => {
    const first = await store.reserve(opus, false, 0.6, NOW);
    expect(await month()).toBeCloseTo(0.6, 10);
    expect((await store.reserve(opus, false, 0.6, NOW)).ok).toBe(false);
    await store.settle(first.id, NaN);
    await store.settle(first.id, -5);
    expect(await month()).toBeCloseTo(0.6, 10);
    await store.settle(first.id, 0.01);
    await store.settle(first.id, 0);
    expect(await month()).toBeCloseTo(0.01, 10);
    expect((await store.reserve(opus, false, 0.6, NOW)).ok).toBe(true);
  });

  it('keeps the real cost when it is more than was reserved', async () => {
    const first = await store.reserve(opus, false, 0.1, NOW);
    await store.settle(first.id, 2);
    expect(await month()).toBe(2);
    expect((await store.reserve(opus, false, 0.01, NOW)).problem).toBe('budget');
  });

  it('a new month and day start again; a clock moved back does not', async () => {
    await store.reserve(opus, false, 1, at(11, 30, 23));
    expect((await store.reserve(opus, false, 0.5, at(11, 30, 23))).ok).toBe(false);
    expect((await store.reserve(opus, false, 0.9, at(12, 1, 0))).ok).toBe(true);
    // back to November, or to a year before: December's sum holds
    for (const back of [at(11, 15), new Date(2025, 0, 1)]) {
      expect((await store.reserve(opus, false, 0.5, back)).ok).toBe(false);
      expect(await month(back)).toBeCloseTo(0.9, 10);
    }
    // what a moved-back clock does let through is counted in December
    expect((await store.reserve(opus, false, 0.1, at(10, 1))).ok).toBe(true);
    expect(await month(at(12, 2))).toBeCloseTo(1, 10);
    expect((await store.reserve(opus, false, 0.01, at(12, 2))).ok).toBe(false);
  });

  it('allows 150 paid requests a day, of every service together', async () => {
    await store.setAiSettings({ monthlyLimitUsd: 5 });
    const paid = [opus, hydrogen, model('gpt-6-luna')];
    for (let n = 0; n < 150; n += 1) {
      const reserved = await store.reserve(paid[n % 3], false, 0.001, NOW);
      expect(reserved.ok).toBe(true);
      await store.settle(reserved.id, 0);
    }
    for (const m of paid) expect(await store.reserve(m, false, 0.001, NOW)).toEqual({ ok: false, problem: 'today' });
    expect((await store.reserve(opus, false, 0.001, at(12, 9))).problem).toBe('today');
    expect((await store.reserve(opus, false, 0.001, at(12, 11))).ok).toBe(true);
  });

  it('free Gemini costs nothing and has each model’s own daily cap', async () => {
    await store.reserve(opus, false, 1, NOW);
    for (let n = 0; n < 20; n += 1) expect((await store.reserve(hydrogen, true, 0.5, NOW)).ok).toBe(true);
    expect(await store.reserve(hydrogen, true, 0.5, NOW)).toEqual({ ok: false, problem: 'today' });
    for (let n = 0; n < 50; n += 1) expect((await store.reserve(lite, true, 0, NOW)).ok).toBe(true);
    expect((await store.reserve(lite, true, 0, NOW)).problem).toBe('today');
    expect(await month()).toBe(1);
    expect((await store.getAiUsage(NOW)).today).toEqual({ 'claude-opus-5-6': 1, 'gemini-4-hydrogen': 20, 'gemini-3.5-flash-lite': 50 });
  });

  it('is never free for Claude or OpenAI', async () => {
    for (const m of [opus, model('gpt-6.2-sol')]) expect((await store.reserve(m, true, 0.4, NOW)).ok).toBe(true);
    expect(await month()).toBeCloseTo(0.8, 10);
    expect((await store.reserve(opus, true, 0.4, NOW)).problem).toBe('budget');
  });

  it('turns free mode on only for a plain yes', async () => {
    for (const geminiFree of [undefined, 1, 'true', null]) expect((await store.setAiSettings({ geminiFree })).geminiFree).toBe(false);
    expect((await store.setAiSettings({ geminiFree: true })).geminiFree).toBe(true);
    expect((await store.setAiSettings({ monthlyLimitUsd: 2 })).geminiFree).toBe(true);
  });

  it('keeps an explanation by the line’s key', async () => {
    const e = { key: explainKey('星に　歌を。', 'Song'), text: '星に　歌を。', points: [{ text: 'に', why: 'The goal.' }], unsure: true, model: 'claude-opus-5-6', createdAt: NOW.toISOString() };
    await store.saveExplanations([e]);
    expect(await store.getExplanation('星に 歌を', 'Song')).toEqual(e);
    expect(await store.getExplanation('星に 歌を！', 'Song')).toBeNull();
    expect(await store.getExplanation('海へ', 'Song')).toBeNull();
    expect([...(await store.getExplanations([e.key, 'x'])).keys()]).toEqual([e.key]);
    expect([...(await store.listExplainedKeys())]).toEqual([e.key]);
    expect(await store.countExplanations()).toBe(1);
    // An answer with nothing in it is kept, not shown as an explanation.
    await store.saveExplanations([{ ...e, points: [] }]);
    expect((await store.listExplainedKeys()).size).toBe(0);
    expect((await store.getExplanation('星に 歌を', 'Song')).points).toEqual([]);
  });

  it('keeps a reservation when another transaction rolls back', async () => {
    const { runInTransactionAsync } = require('../transaction');
    await store.ensureExplainTables();
    const failing = runInTransactionAsync(mockDb, async () => {
      await new Promise((resolve) => setImmediate(resolve));
      throw new Error('invented');
    }).catch(() => undefined);
    const [reserved] = await Promise.all([store.reserve(opus, false, 0.5, NOW), failing]);
    expect(reserved.ok).toBe(true);
    expect(await month()).toBeCloseTo(0.5, 10);
  });

  it('is in no backup, and a restore changes none of it', async () => {
    await store.setAiSettings({ monthlyLimitUsd: 0.5, provider: 'claude' });
    await store.reserve(opus, false, 0.4, NOW);
    await store.enqueueSong(7, NOW);
    await store.saveExplanations([{ key: 'k', text: '星に', points: [], unsure: false, model: 'invented-model', createdAt: NOW.toISOString() }]);
    const tables = ['line_explanations', 'ai_usage', 'ai_state', 'explain_queue'];
    const all = () => Promise.all(tables.map((t) => mockDb.getAllAsync(`SELECT * FROM ${t}`)));
    const before = await all();
    const json = JSON.stringify(await backup.createUserDataSnapshot());
    expect(json).not.toMatch(/line_explanations|ai_usage|ai_state|explain_queue|monthlyLimit|invented-model/);
    const forged = { ...JSON.parse(json), ai_state: [{ key: 'settings', value: '{"monthlyLimitUsd":5}' }], ai_usage: [] };
    parseBackupSnapshot(JSON.stringify(forged));
    await backup.importUserDataFromJson(JSON.stringify(forged));
    expect(await all()).toEqual(before);
    expect(await mockDb.getAllAsync('SELECT * FROM sync_tombstones')).toEqual([]);
  });
});
