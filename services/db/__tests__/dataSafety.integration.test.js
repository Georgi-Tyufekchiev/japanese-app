/** @jest-environment node */
// Exercise the real user schema and inspect integrity after failures.
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
(hasDictionary ? describe : describe.skip)('data safety under interruptions and collisions', () => {
  const { recordPracticeAnswer } = require('../practiceLog');
  const { runInTransactionAsync } = require('../transaction');
  const { createUserDataSnapshot, importUserDataSnapshot } = require('../backup');
  let mockFile;
  jest.mock('expo-file-system', () => ({
    File: { pickFileAsync: async () => ({ canceled: false, result: { text: async () => JSON.stringify(mockFile) } }) },
    Paths: {},
  }));
  jest.mock('expo-sharing', () => ({}));
  const { pickAndImportBackup } = require('../backupFiles');
  const { mergeAndApply } = require('../syncApply');
  const { addPaidAnswers, allPaidAnswers } = require('../explanations');
  const { mergeSnapshots } = require('../syncMerge');
  const at = new Date('2026-12-01T10:00:00.000Z');
  const answer = (correct) => recordPracticeAnswer({ format: 'grammar', patternId: 'dake', wordId: null, correct }, at);
  beforeEach(() => {
    mockDb = createNodeDatabase();
  });
  afterEach(async () => {
    expect(await mockDb.getAllAsync('PRAGMA main.integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    expect(await mockDb.getAllAsync('PRAGMA main.foreign_key_check')).toEqual([]);
    mockDb._sqlite.close();
  });
  test('a concurrent answer survives an unrelated rollback', async () => {
    let entered, resume;
    const started = new Promise((r) => {
      entered = r;
    });
    const wait = new Promise((r) => {
      resume = r;
    });
    const writing = runInTransactionAsync(mockDb, async () => {
      entered();
      await wait;
      throw Error('injected failure');
    });
    await started;
    const saved = answer(true);
    resume();
    await expect(writing).rejects.toThrow('injected failure');
    await saved;
    expect((await createUserDataSnapshot()).practiceLog).toHaveLength(1);
  });
  test('a partial current backup cannot delete practice', async () => {
    await answer(true);
    await mockDb.runAsync("INSERT INTO custom_lists (name,created_at) VALUES ('keep',?)", at.toISOString());
    const local = await createUserDataSnapshot();
    const partial = JSON.parse(JSON.stringify(local));
    delete partial.practiceLog;
    mockFile = partial;
    await expect(pickAndImportBackup()).rejects.toThrow();
    expect((await createUserDataSnapshot()).practiceLog).toHaveLength(1);
  });
  test('a complete backup can still replace history after a read-only safety copy', async () => {
    await answer(true);
    mockFile = await createUserDataSnapshot();
    await answer(false);
    const beforeApply = jest.fn(async () => { await require('../backup').createBackup(); });
    await expect(pickAndImportBackup({ beforeApply })).resolves.toMatchObject({ practiceLog: 1 });
    expect(beforeApply).toHaveBeenCalledTimes(1);
    expect((await createUserDataSnapshot()).practiceLog).toEqual(mockFile.practiceLog);
  });
  test('restore stops if a new answer arrives during the safety copy', async () => {
    await answer(true);
    mockFile = await createUserDataSnapshot();
    await expect(pickAndImportBackup({ beforeApply: () => answer(false) })).rejects.toThrow('progress changed');
    expect((await createUserDataSnapshot()).practiceLog).toHaveLength(2);
  });
  test('failed safety copy leaves paid answers and practice unchanged', async () => {
    const old = {
      key: 'demo',
      text: '水',
      body: 'original',
      remember: '',
      compare: '',
      unsure: false,
      model: 'model',
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    await addPaidAnswers({ explanations: [old] });
    await answer(true);
    const remote = await createUserDataSnapshot();
    mockDb._sqlite.exec('DELETE FROM practice_log');
    remote.explanations = [{ ...old, body: 'replacement', createdAt: '2026-12-02T00:00:00.000Z' }];
    await expect(
      mergeAndApply(remote, {
        beforeApply: async () => {
          throw Error('copy failed');
        },
      }),
    ).rejects.toThrow('copy failed');
    expect((await allPaidAnswers()).explanations[0].body).toBe('original');
    expect((await createUserDataSnapshot()).practiceLog).toHaveLength(0);
  });
  test('same millisecond grammar miss and retry both survive merge', async () => {
    await answer(false);
    await answer(true);
    const local = await createUserDataSnapshot();
    expect(local.practiceLog).toHaveLength(2);
    expect(mergeSnapshots(local, local).practiceLog).toEqual(local.practiceLog);
  });
  test('successful rollback of interrupted destructive restore', async () => {
    const empty = await createUserDataSnapshot();
    await answer(false);
    const original = mockDb.execAsync;
    mockDb.execAsync = async (sql) => {
      await original(sql);
      if (sql.includes('DELETE FROM practice_log')) throw Error('simulated I/O failure');
    };
    await expect(importUserDataSnapshot(empty)).rejects.toThrow('simulated I/O failure');
    expect((await createUserDataSnapshot()).practiceLog).toHaveLength(1);
  });
  test('interrupted deletion keeps both song and translation', async () => {
    const songs = require('../songs');
    const translations = require('../songTranslations');
    const id = await songs.addSong(
      { lrclibId: 123, artist: 'Test', title: 'Example', durationSec: 100, synced: true, lrc: '[00:01.00]水' },
      at,
    );
    await translations.setSongTranslation(
      { songId: id, source: 'paste', lines: { 0: 'Water' }, matched: 1, total: 1 },
      at,
    );
    const original = mockDb.runAsync;
    mockDb.runAsync = async (sql, ...args) => {
      if (sql.includes('DELETE FROM song_best')) throw Error('interrupted');
      return original(sql, ...args);
    };
    await expect(songs.deleteSong(id)).rejects.toThrow('interrupted');
    expect(await songs.listSongs()).toHaveLength(1);
    expect(await translations.getSongTranslation(id)).not.toBeNull();
  });
  test('retention excludes an interrupted seven-day gap', async () => {
    const { getLearningAttempts } = require('../learningAttempts');
    const add = (correct, date) =>
      recordPracticeAnswer({ format: 'grammar', patternId: 'dake', wordId: null, correct }, new Date(date));
    await add(true, new Date(2026, 11, 1, 10));
    await add(false, new Date(2026, 11, 1, 11));
    await add(true, new Date(2026, 11, 8, 10));
    const result = await getLearningAttempts(new Date(2026, 11, 8, 12));
    expect(result.metrics.retention['7']).toMatchObject({ retained: 0, eligible: 0 });
  });
  test('unknown dictionary entries alone cannot replace local history', async () => {
    await answer(true);
    mockFile = {
      ...(await createUserDataSnapshot()),
      practiceLog: [],
      myWords: [{ wordId: 999999999, addedAt: at.toISOString() }],
    };
    await expect(pickAndImportBackup()).rejects.toThrow();
    expect((await createUserDataSnapshot()).practiceLog).toHaveLength(1);
  });
  test('a failure in the final restore bookkeeping rolls back all restored rows', async () => {
    const incoming = await createUserDataSnapshot();
    await answer(true);
    const original = mockDb.runAsync;
    mockDb.runAsync = async (sql, ...args) => {
      if (sql.includes('INSERT OR REPLACE INTO device_state')) throw Error('failed to write reminder');
      return original(sql, ...args);
    };
    await expect(importUserDataSnapshot(incoming)).rejects.toThrow('failed to write reminder');
    expect((await createUserDataSnapshot()).practiceLog).toHaveLength(1);
  });
});
