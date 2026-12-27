/**
 * Tombstones older than the horizon are pruned (services/db/tombstonePruning.ts), and a merge that could bring back
 * what they deleted is refused instead: a device or a file last up to date before the pruned deletions.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
const { checkedMergeAndApply } = require('../__testSupport__/syncPaths');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('tombstone pruning', () => {
  const backup = require('../backup');
  const queries = require('../queries');
  const myWords = require('../myWords');
  const writing = require('../writing');
  const { mergeAndApply } = require('../syncApply');
  const { mergeSnapshots } = require('../syncMerge');
  const { parseBackupSnapshot } = require('../backupFormat');
  const pruning = require('../tombstonePruning');

  const id = (literal) => literal.codePointAt(0);
  const on = async (device, work) => {
    mockDb = device;
    return work();
  };
  const tombstones = () => mockDb.getAllAsync('SELECT entity, key, deleted_at FROM sync_tombstones ORDER BY entity, key');
  // A year and a half ago, and (for the stale device's items) before that.
  const LONG_AGO = '2025-05-01T00:00:00.000Z';
  const LONGER_AGO = '2025-03-01T00:00:00.000Z';
  const NOW = new Date('2026-11-24T12:00:00.000Z');

  let phone;
  let ipad;
  let word;
  let listed;
  beforeEach(async () => {
    phone = createNodeDatabase();
    ipad = createNodeDatabase();
    [word, listed] = (await phone.getAllAsync('SELECT id FROM words WHERE common = 1 ORDER BY id LIMIT 2 OFFSET 500')).map((w) => w.id);
    // Both devices have an old list, note and My word (as after a sync long ago).
    const start = await on(phone, async () => {
      const list = await queries.createCustomList('Old list');
      await queries.setKanjiInList(list, id('学'), true);
      await queries.saveKanjiNote(id('日'), 'sun');
      await myWords.addMyWords([word], new Date(LONGER_AGO));
      await writing.recordWritingReview(id('月'), true, { now: LONGER_AGO });
      for (const table of ['custom_lists SET created_at', 'kanji_list_items SET added_at', 'kanji_notes SET updated_at']) {
        await mockDb.runAsync(`UPDATE ${table} = ?`, LONGER_AGO);
      }
      return backup.createUserDataSnapshot();
    });
    await on(ipad, () => backup.importUserDataFromJson(JSON.stringify(start)));
    // Then the phone deleted them all, long ago; the iPad was put away before it heard.
    await on(phone, async () => {
      await queries.deleteCustomList((await queries.getCustomLists())[0].id);
      await queries.saveKanjiNote(id('日'), '');
      await myWords.removeMyWord(word);
      await writing.setLeitnerStatus(id('月'), null);
      await mockDb.runAsync('UPDATE sync_tombstones SET deleted_at = ?', LONG_AGO);
    });
  });

  it('removes deletions older than the horizon, but never a Back to New or a list word taken out of My words', async () => {
    await on(phone, async () => {
      // A word taken out of My words but still in a list: the list would put it back without its tombstone.
      const list = await queries.createCustomList('Kept');
      await queries.setWordInList(list, listed, true);
      await myWords.removeMyWord(listed);
      await mockDb.runAsync("UPDATE sync_tombstones SET deleted_at = ? WHERE entity = 'myWord'", LONG_AGO);
      await queries.saveWordNote(word, 'x');
      await queries.saveWordNote(word, '');
      const recent = (await tombstones()).find((t) => t.entity === 'wordNote');

      // The list (two rows: its name and `listGone`), the note and the My word.
      expect(await pruning.pruneTombstones(NOW)).toBe(4);
      expect(await tombstones()).toEqual([
        { entity: 'myWord', key: String(listed), deleted_at: LONG_AGO },
        { entity: 'pruned', key: pruning.PRUNED_KEY, deleted_at: LONG_AGO },
        recent,
        { entity: 'writing', key: '月', deleted_at: LONG_AGO },
      ]);
      // Twice changes nothing; the word still out of My words stays out after a sync's backfill.
      expect(await pruning.pruneTombstones(NOW)).toBe(0);
      await myWords.addListWordsToMyWords();
      expect(await myWords.isMyWord(listed)).toBe(false);
    });
  });

  it('refuses to merge a device last up to date before the pruned deletions, either way round, writing nothing', async () => {
    await on(phone, () => pruning.pruneTombstones(NOW));
    const stale = await on(ipad, () => backup.createUserDataSnapshot());
    const before = await on(phone, () => backup.createUserDataSnapshot());
    let copies = 0;
    await expect(on(phone, () => mergeAndApply(stale, { now: NOW, beforeApply: async () => void (copies += 1) }))).rejects.toThrow(
      pruning.StaleDataError,
    );
    expect(copies).toBe(0);
    const after = await on(phone, () => backup.createUserDataSnapshot());
    expect({ ...after, exportedAt: null }).toEqual({ ...before, exportedAt: null });

    // The other way: the iPad (nothing pruned) merges and replies; the phone refuses the reply.
    const fresh = await on(phone, () => backup.createUserDataSnapshot());
    const merged = await on(ipad, () => mergeAndApply(fresh, { now: NOW }));
    expect(merged.customLists.map((l) => l.name)).toEqual(['Old list']);
    await expect(on(phone, () => mergeAndApply(merged, { now: NOW }))).rejects.toThrow(/Not merged/);
    expect((await on(phone, () => queries.getCustomLists())).map((l) => l.name)).toEqual([]);
  });

  it('without pruning, the same merge deletes them on the stale device (the tombstones at work)', async () => {
    const fresh = await on(phone, () => backup.createUserDataSnapshot());
    const merged = await on(ipad, () => checkedMergeAndApply(() => mockDb, (db) => (mockDb = db), fresh, { now: NOW }));
    expect(merged.customLists).toEqual([]);
    expect(merged.kanjiNotes).toEqual([]);
    expect(merged.myWords).toEqual([]);
    // The iPad prunes them now it has applied them (and keeps the marker), as the phone will at launch.
    expect((await on(ipad, tombstones)).map((t) => t.entity)).toEqual(['pruned', 'writing']);
  });

  it('refuses to merge an old backup file, which a restore still takes', async () => {
    const file = JSON.stringify({ ...(await on(ipad, () => backup.createUserDataSnapshot())), exportedAt: LONG_AGO });
    await on(phone, () => pruning.pruneTombstones(NOW));
    await expect(on(phone, () => mergeAndApply(parseBackupSnapshot(file), { now: NOW }))).rejects.toThrow(pruning.StaleDataError);
    const restored = await on(phone, () => backup.importUserDataFromJson(file));
    expect(restored.customLists).toBe(1);
  });

  it('a device that has not pruned yet brings nothing new: no write, no safety copy', async () => {
    // Both have the same data and tombstones; only the phone has pruned them.
    await on(ipad, async () => {
      for (const table of ['kanji_list_items', 'custom_lists', 'kanji_notes', 'my_words', 'writing_progress', 'srs_cards']) {
        await mockDb.runAsync(`DELETE FROM ${table}`);
      }
      await mockDb.runAsync('DELETE FROM sync_tombstones');
      for (const t of await on(phone, tombstones)) {
        await ipad.runAsync('INSERT INTO sync_tombstones (entity, key, deleted_at) VALUES (?, ?, ?)', t.entity, t.key, t.deleted_at);
      }
    });
    await on(phone, () => pruning.pruneTombstones(NOW));
    const peer = await on(ipad, () => backup.createUserDataSnapshot());
    expect(peer.tombstones.length).toBeGreaterThan(2);
    // The peer lacks the marker, so the phone's merge holds it and the peer gets it in the reply (the iPad's side).
    let writes = 0;
    mockDb = { ...phone, runAsync: (...args) => ((writes += 1), phone.runAsync(...args)), execAsync: (...args) => ((writes += 1), phone.execAsync(...args)) };
    let copies = 0;
    const reply = await mergeAndApply(peer, { now: NOW, beforeApply: async () => void (copies += 1) });
    expect([writes, copies]).toEqual([0, 0]);
    expect(pruning.prunedBefore(reply)).toBe(LONG_AGO);
  });

  it('the marker travels: a device restored from a backup of a pruned one refuses the stale device too', async () => {
    await on(phone, () => pruning.pruneTombstones(NOW));
    const file = JSON.stringify(await on(phone, () => backup.createUserDataSnapshot()));
    const tablet = createNodeDatabase();
    await on(tablet, () => backup.importUserDataFromJson(file));
    const stale = await on(ipad, () => backup.createUserDataSnapshot());
    await expect(on(tablet, () => mergeAndApply(stale, { now: NOW }))).rejects.toThrow(pruning.StaleDataError);
  });

  it('merges the marker as any tombstone: the later one, whichever side merges', () => {
    const snap = (tombstones) => parseBackupSnapshot(JSON.stringify({ format: 'kanjiapp-backup', version: 16, exportedAt: LONG_AGO, leitner: [], srsCards: [], customSentences: [], customLists: [], tombstones }));
    const a = snap([{ entity: 'pruned', key: pruning.PRUNED_KEY, deletedAt: LONGER_AGO }]);
    const b = snap([{ entity: 'pruned', key: pruning.PRUNED_KEY, deletedAt: LONG_AGO }]);
    expect(mergeSnapshots(a, b).tombstones).toEqual(mergeSnapshots(b, a).tombstones);
    expect(pruning.prunedBefore(mergeSnapshots(a, b))).toBe(LONG_AGO);
  });
});
