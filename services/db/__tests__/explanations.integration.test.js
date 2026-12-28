/**
 * AI explanations on the phone (services/db/explanations.ts): above all, that nothing gets past the spending limit. The
 * real tables; invented lines only. Against the built dict.db; skipped until `npm run db:build`.
 *
 * @jest-environment node
 */
const { sha256 } = require('../../../utils/sha256');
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
  const sol = model('gpt-6.2-sol');
  const month = async (now = NOW) => (await store.getAiUsage(now)).monthUsd;
  const putSettings = (raw) => store.setAiState('settings', raw);

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  afterEach(() => mockDb._sqlite.close());

  it('starts at 20 dollars, counting money', async () => {
    expect(await store.getAiSettings()).toEqual({
      models: { line: 'gpt-6.2-sol', again: 'claude-opus-5-6', songs: 'gpt-6-luna' },
      efforts: { line: 'low', again: 'medium', songs: 'medium' },
      monthlyLimitUsd: 20,
    });
  });

  it('lets only one of two requests at once through near the limit', async () => {
    await store.setAiSettings({ monthlyLimitUsd: 1 });
    expect((await store.reserve(opus, 0.9, NOW)).ok).toBe(true);
    const both = await Promise.all([store.reserve(opus, 0.08, NOW), store.reserve(opus, 0.08, NOW)]);
    expect(both.map((r) => r.ok).sort()).toEqual([false, true]);
    expect(both.find((r) => !r.ok).problem).toBe('budget');
    expect(await month()).toBeCloseTo(0.98, 10);
  });

  it('refuses what cannot be counted', async () => {
    for (const usd of [-1, 0, NaN, Infinity, undefined]) expect((await store.reserve(opus, usd, NOW)).ok).toBe(false);
    expect(await month()).toBe(0);
  });

  it.each([
    ['{"monthlyLimitUsd":1000}', 20],
    ['{"monthlyLimitUsd":-1}', 20],
    ['{"monthlyLimitUsd":"x"}', 20],
    ['{"monthlyLimitUsd":null}', 20],
    ['{"monthlyLimitUsd":1e999}', 20],
    ['not json', 20],
    ['null', 20],
  ])('reads a stored limit %s as %d, never more', async (raw, limit) => {
    await putSettings(raw);
    expect((await store.getAiSettings()).monthlyLimitUsd).toBe(limit);
    expect((await store.reserve(opus, limit, NOW)).ok).toBe(true);
    expect((await store.reserve(opus, 0.001, NOW)).ok).toBe(false);
  });

  it('cannot be given a limit over 20', async () => {
    expect((await store.setAiSettings({ monthlyLimitUsd: 500 })).monthlyLimitUsd).toBe(20);
    expect((await store.setAiSettings({ monthlyLimitUsd: NaN })).monthlyLimitUsd).toBe(20);
  });

  it('counts the reservation until it is settled, then what was used, once', async () => {
    await store.setAiSettings({ monthlyLimitUsd: 1 });
    const first = await store.reserve(opus, 0.6, NOW);
    expect(await month()).toBeCloseTo(0.6, 10);
    expect((await store.reserve(opus, 0.6, NOW)).ok).toBe(false);
    await store.settle(first.id, NaN);
    await store.settle(first.id, -5);
    expect(await month()).toBeCloseTo(0.6, 10);
    await store.settle(first.id, 0.01);
    await store.settle(first.id, 0);
    expect(await month()).toBeCloseTo(0.01, 10);
    expect((await store.reserve(opus, 0.6, NOW)).ok).toBe(true);
  });

  it('keeps the real cost when it is more than was reserved', async () => {
    await store.setAiSettings({ monthlyLimitUsd: 1 });
    const first = await store.reserve(opus, 0.1, NOW);
    await store.settle(first.id, 2);
    expect(await month()).toBe(2);
    expect((await store.reserve(opus, 0.01, NOW)).problem).toBe('budget');
  });

  it('a new month and day start again; a clock moved back does not', async () => {
    await store.setAiSettings({ monthlyLimitUsd: 1 });
    await store.reserve(opus, 1, at(11, 30, 23));
    expect((await store.reserve(opus, 0.5, at(11, 30, 23))).ok).toBe(false);
    expect((await store.reserve(opus, 0.9, at(12, 1, 0))).ok).toBe(true);
    // back to November, or to a year before: December's sum holds
    for (const back of [at(11, 15), new Date(2025, 0, 1)]) {
      expect((await store.reserve(opus, 0.5, back)).ok).toBe(false);
      expect(await month(back)).toBeCloseTo(0.9, 10);
    }
    // what a moved-back clock does let through is counted in December
    expect((await store.reserve(opus, 0.1, at(10, 1))).ok).toBe(true);
    expect(await month(at(12, 2))).toBeCloseTo(1, 10);
    expect((await store.reserve(opus, 0.01, at(12, 2))).ok).toBe(false);
  });

  it('allows 150 paid requests a day, of both services together', async () => {
    await store.setAiSettings({ monthlyLimitUsd: 5 });
    const paid = [opus, sol, model('gpt-6-luna')];
    for (let n = 0; n < 150; n += 1) {
      const reserved = await store.reserve(paid[n % 3], 0.001, NOW);
      expect(reserved.ok).toBe(true);
      await store.settle(reserved.id, 0);
    }
    for (const m of paid) expect(await store.reserve(m, 0.001, NOW)).toEqual({ ok: false, problem: 'today' });
    expect((await store.reserve(opus, 0.001, at(12, 9))).problem).toBe('today');
    expect((await store.reserve(opus, 0.001, at(12, 11))).ok).toBe(true);
  });

  it('keeps a model it knows, and only those', async () => {
    expect((await store.setAiSettings({ models: { songs: 'claude-haiku-5-5' } })).models).toEqual({ line: 'gpt-6.2-sol', again: 'claude-opus-5-6', songs: 'claude-haiku-5-5' });
    expect((await store.setAiSettings({ efforts: { line: 'high' } })).efforts).toEqual({ line: 'high', again: 'medium', songs: 'medium' });
    expect((await store.setAiSettings({ efforts: { line: 'max' } })).efforts.line).toBe('low');
    await putSettings('{"models":{"line":"invented-model","again":3},"provider":"gemini","geminiFree":true}');
    expect(await store.getAiSettings()).toEqual(store.DEFAULT_SETTINGS);
  });

  it('only carries the English fingerprint on the device that asked', async () => {
    const text = '雨だ。';
    const lesson = { key: explainKey(text, 'Clouds'), text, model: 'test', body: ['Plain form.'], compare: [],
      remember: '', unsure: false, createdAt: NOW.toISOString(), wordingHash: sha256('Rain.') };
    await store.saveExplanations([lesson]);
    expect(await store.getExplanation(text, 'Clouds')).toEqual(lesson);
    expect((await store.allPaidAnswers()).explanations[0]).not.toHaveProperty('wordingHash');
    const { wordingHash, ...legacy } = lesson;
    await store.saveExplanations([legacy]);
    expect(await store.getExplanation(text, 'Clouds')).not.toHaveProperty('wordingHash');
  });

  it('keeps an explanation by the line’s key', async () => {
    const e = {
      key: explainKey('星に　歌を。', 'Song'),
      text: '星に　歌を。',
      body: ['に shows the goal.'],
      compare: [{ japanese: '星へ', says: 'towards the star' }],
      remember: 'に can show a goal.',
      usage: 'everyday',
      natural: { japanese: '星に歌う', says: 'sing to the stars' },
      example: { japanese: '友だちに話す', says: 'talk to a friend' },
      bridge: 'The に phrase names the target.',
      unsure: true,
      model: 'claude-opus-5-6',
      createdAt: NOW.toISOString(),
    };
    await store.saveExplanations([e]);
    expect(await store.getExplanation('星に 歌を', 'Song')).toEqual(e);
    expect(await store.getExplanation('星に 歌を！', 'Song')).toBeNull();
    expect(await store.getExplanation('海へ', 'Song')).toBeNull();
    expect([...(await store.getExplanations([e.key, 'x'])).keys()]).toEqual([e.key]);
    expect([...(await store.listExplainedKeys())]).toEqual([e.key]);
    expect(await store.countExplanations()).toBe(1);
    // An answer with nothing in it is kept, not shown as an explanation.
    await store.saveExplanations([{ ...e, body: [], compare: [], remember: '' }]);
    expect((await store.listExplainedKeys()).size).toBe(0);
    expect((await store.getExplanation('星に 歌を', 'Song')).body).toEqual([]);
  });

  it('reads a row from before, losing none of its reasons', async () => {
    await store.ensureExplainTables();
    const old = (text, points) =>
      mockDb.runAsync('INSERT INTO line_explanations (key, text, points, unsure, model, created_at) VALUES (?, ?, ?, 0, ?, ?)', explainKey(text, null), text, points, 'gpt-6.2-sol', NOW.toISOString());
    await old('星に歌を', JSON.stringify([{ text: 'に', why: 'The goal.' }, { text: 'を', why: 'The object.' }]));
    await old('海へ', '[]');
    expect(await store.getExplanation('星に歌を', null)).toMatchObject({ body: ['に: The goal.', 'を: The object.'], compare: [], remember: '', model: 'gpt-6.2-sol' });
    expect((await store.getExplanation('海へ', null)).body).toEqual([]);
    expect([...(await store.listExplainedKeys())]).toEqual([explainKey('星に歌を', null)]);
  });

  it('keeps follow-ups by line, kind and what they are about, oldest first', async () => {
    const f = (kind, about, hour, body = 'One.') => ({
      key: explainKey('星に', 'Song'),
      kind,
      about,
      body: [body],
      lines: [{ japanese: '空に', says: 'to the sky' }],
      model: 'gpt-6.2-sol',
      createdAt: at(12, 10, hour).toISOString(),
    });
    await store.saveFollowUp(f('similar', '', 13));
    await store.saveFollowUp(f('particle', 'に', 12));
    await store.saveFollowUp(f('question', 'why?', 14));
    await store.saveFollowUp(f('question', 'why not?', 15));
    expect((await store.getFollowUps('星に。', 'Song')).map((x) => x.kind)).toEqual(['particle', 'similar', 'question', 'question']);
    expect((await store.getFollowUps('星に', 'Song'))[0]).toEqual(f('particle', 'に', 12));
    expect(await store.getFollowUps('星に', 'Other')).toEqual([]);
    expect(await store.getFollowUps('', 'Song')).toEqual([]);
  });

  it('keeps a reservation when another transaction rolls back', async () => {
    const { runInTransactionAsync } = require('../transaction');
    await store.ensureExplainTables();
    const failing = runInTransactionAsync(mockDb, async () => {
      await new Promise((resolve) => setImmediate(resolve));
      throw new Error('invented');
    }).catch(() => undefined);
    const [reserved] = await Promise.all([store.reserve(opus, 0.5, NOW), failing]);
    expect(reserved.ok).toBe(true);
    expect(await month()).toBeCloseTo(0.5, 10);
  });

  it('is in no sync, a backup has only the answers, and a restore changes nothing of the money', async () => {
    await store.setAiSettings({ monthlyLimitUsd: 0.5 });
    await store.reserve(opus, 0.4, NOW);
    await store.enqueueSong(7, NOW);
    await store.saveExplanations([{ key: 'k', text: '星に', body: [], compare: [], remember: '', unsure: false, model: 'invented-model', createdAt: NOW.toISOString() }]);
    await store.saveFollowUp({ key: 'k', kind: 'question', about: 'why?', body: ['One.'], lines: [], model: 'invented-model', createdAt: NOW.toISOString() });
    const tables = ['line_explanations', 'line_followups', 'ai_usage', 'ai_state', 'explain_queue'];
    const all = () => Promise.all(tables.map((t) => mockDb.getAllAsync(`SELECT * FROM ${t}`)));
    const before = await all();
    expect(JSON.stringify(await backup.createUserDataSnapshot())).not.toMatch(/explanations|followUps|invented-model/);
    const json = JSON.stringify(await backup.createBackup());
    expect(json).toContain('invented-model');
    expect(json).not.toMatch(/ai_usage|ai_state|explain_queue|monthlyLimit|reserved/);
    const forged = { ...JSON.parse(json), ai_state: [{ key: 'settings', value: '{"monthlyLimitUsd":5}' }], ai_usage: [] };
    parseBackupSnapshot(JSON.stringify(forged));
    await backup.importUserDataFromJson(JSON.stringify(forged));
    expect(await all()).toEqual(before);
    expect(await mockDb.getAllAsync('SELECT * FROM sync_tombstones')).toEqual([]);
  });

  describe('in a backup', () => {
    const { mergeAndApply } = require('../syncApply');
    const TITLE = '架空 · 星の歌';
    const line = (text, body, day) => ({ key: explainKey(text, TITLE), text, body: [body], compare: [{ japanese: '星が', says: 'a star' }, { japanese: '星は', says: 'as for a star' }], remember: 'One.', usage: 'casual', natural: { japanese: '星が見える', says: 'you can see the stars' }, example: { japanese: '星が光る', says: 'the stars shine' }, bridge: 'The subject is explicit.', unsure: true, model: 'gpt-6.2-sol', createdAt: at(12, day).toISOString() });
    const asked = (text, about, body, day) => ({ key: explainKey(text, TITLE), kind: 'question', about, body: [body], lines: [{ japanese: '星だ', says: 'it is a star' }], model: 'gpt-6.2-sol', createdAt: at(12, day).toISOString() });
    const file = async () => JSON.stringify(await backup.createBackup());

    it('comes back whole on a new phone, and the next backup is the same', async () => {
      const explanation = line('星が出た', 'First "quoted".', 1);
      const questions = [asked('星が出た', 'Why が?', 'So.', 2), asked('星が出た', 'And は?', 'Not so.', 3)];
      await store.saveExplanations([explanation]);
      for (const q of questions) await store.saveFollowUp(q);
      const json = await file();
      mockDb._sqlite.close();
      mockDb = createNodeDatabase();
      await backup.importUserDataFromJson(json);
      expect(await store.getExplanation('星が出た', TITLE)).toEqual(explanation);
      expect(await store.getFollowUps('星が出た', TITLE)).toEqual(questions);
      expect({ ...JSON.parse(await file()), exportedAt: '' }).toEqual({ ...JSON.parse(json), exportedAt: '' });
    });

    it.each([
      ['a restore', (json) => backup.importUserDataFromJson(json)],
      ['a merge', (json) => mergeAndApply(parseBackupSnapshot(json))],
    ])('%s only adds: what is newer or only here stays', async (_name, bring) => {
      await store.saveExplanations([line('星が出た', 'old', 1), line('月が出た', 'newer in the file', 9), line('空', 'only in the file', 2)]);
      await store.saveFollowUp(asked('星が出た', 'from the file?', 'yes', 2));
      const json = await file();
      mockDb._sqlite.close();
      mockDb = createNodeDatabase();
      await store.saveExplanations([line('星が出た', 'asked again', 5), line('月が出た', 'older here', 3), line('雨', 'only here', 4)]);
      await store.saveFollowUp(asked('星が出た', 'from here?', 'yes', 4));
      await bring(json);
      const body = async (text) => (await store.getExplanation(text, TITLE)).body[0];
      expect(await Promise.all(['星が出た', '月が出た', '空', '雨'].map(body))).toEqual(['asked again', 'newer in the file', 'only in the file', 'only here']);
      expect((await store.getFollowUps('星が出た', TITLE)).map((f) => f.about)).toEqual(['from the file?', 'from here?']);
    });

    it('a file from before has none and takes none away; a broken answer never stops a restore', async () => {
      await store.saveExplanations([line('星が出た', 'mine', 1)]);
      const old = JSON.parse(JSON.stringify(await backup.createUserDataSnapshot()));
      await backup.importUserDataFromJson(JSON.stringify(old));
      const broken = [null, 5, { key: 'x' }, { ...line('空', 'x', 1), createdAt: 'never' }, { ...line('雨', 'kept', 1), body: ['kept', 7], compare: 'no', remember: null }];
      await backup.importUserDataFromJson(JSON.stringify({ ...old, explanations: broken, followUps: [{ ...asked('空', 'a', 'b', 1), kind: 'other' }] }));
      expect((await backup.createBackup()).explanations.map((e) => e.body)).toEqual(expect.arrayContaining([['mine'], ['kept']]));
      expect(await store.countExplanations()).toBe(2);
      expect(await store.getFollowUps('空', TITLE)).toEqual([]);
    });
  });
});
