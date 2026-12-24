/**
 * "I know this" and its Undo (services/db/wordStates.ts): Undo brings back exactly the mark there was, none included,
 * here and on a device the mark has already synced to.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('a known mark taken back', () => {
  const backup = require('../backup');
  const { parseBackupSnapshot } = require('../backupFormat');
  const { checkedMergeAndApply } = require('../__testSupport__/syncPaths');
  const { mergeSnapshots } = require('../syncMerge');
  const { pruneTombstones } = require('../tombstonePruning');
  const { getWordKnowledge, markWordKnown, restoreWordMark, setWordKnown } = require('../wordStates');

  const at = (day, ms = 0) => new Date(Date.UTC(2026, 9, day, 12, 0, 0, ms));
  const rows = () => mockDb.getAllAsync('SELECT word_id, state, updated_at FROM word_states');
  const knowledge = async (id) => (await getWordKnowledge([id])).get(id);
  const reviews = () => mockDb.getAllAsync('SELECT * FROM srs_cards ORDER BY id');
  const sync = (remote) =>
    checkedMergeAndApply(
      () => mockDb,
      (db) => {
        mockDb = db;
      },
      remote,
    );

  let word;
  /** A card held for weeks: known by itself, with no mark. */
  const hold = (stability) =>
    mockDb.runAsync(
      `INSERT INTO srs_cards (kind, ref_id, due_date, created_at, stability, difficulty, state) VALUES ('word', ?, '2026-12-01', ?, ?, 5, 2)`,
      word,
      at(1).toISOString(),
      stability,
    );

  beforeEach(async () => {
    mockDb = createNodeDatabase();
    word = (await require('../words').findWordsFor([{ text: '食べる' }])).get('食べる').id;
  });

  it('leaves no mark where there was none, so the flashcard decides again', async () => {
    await hold(3);
    const before = await reviews();
    expect(await markWordKnown(word, at(2))).toBeNull();
    expect(await knowledge(word)).toBe('known');
    await restoreWordMark(word, null, at(2, 5));
    expect(await rows()).toEqual([]);
    expect(await knowledge(word)).toBe('learning');
    expect(await reviews()).toEqual(before);
    // The card grows to weeks later: the word is recognised by itself ('unknown' would have barred it for good).
    await mockDb.runAsync('UPDATE srs_cards SET stability = 30');
    expect(await knowledge(word)).toBe('known');
  });

  it.each([true, false])('puts an earlier mark back (known: %s)', async (known) => {
    await setWordKnown(word, known, at(1));
    const state = known ? 'known' : 'unknown';
    expect(await markWordKnown(word, at(2))).toBe(state);
    await restoreWordMark(word, state, at(2, 5));
    expect(await rows()).toEqual([{ word_id: word, state, updated_at: at(2, 5).toISOString() }]);
  });

  it('is later than the mark it takes back, even in the same millisecond', async () => {
    await markWordKnown(word, at(2));
    const marked = await backup.createUserDataSnapshot();
    await restoreWordMark(word, null, at(2));
    const undone = await backup.createUserDataSnapshot();
    expect(mergeSnapshots(marked, undone).wordStates).toEqual([]);
    expect(mergeSnapshots(undone, marked).wordStates).toEqual([]);
  });

  it('reaches a device the mark had synced to, and a mark made again afterwards stands', async () => {
    const phone = mockDb;
    const pc = createNodeDatabase();
    await markWordKnown(word, at(2));
    const marked = await backup.createUserDataSnapshot();
    mockDb = pc;
    await sync(marked);
    expect(await knowledge(word)).toBe('known');

    mockDb = phone;
    await restoreWordMark(word, null, at(2, 5));
    const undone = await backup.createUserDataSnapshot();
    mockDb = pc;
    await sync(undone);
    expect(await rows()).toEqual([]);
    const back = await backup.createUserDataSnapshot();
    mockDb = phone;
    await sync(back);
    expect(await rows()).toEqual([]);

    await setWordKnown(word, true, at(3));
    await sync(back);
    expect(await knowledge(word)).toBe('known');
  });

  it('survives a backup file and is never forgotten', async () => {
    await markWordKnown(word, at(2));
    const marked = await backup.createUserDataSnapshot();
    await restoreWordMark(word, null, at(2, 5));
    await pruneTombstones(new Date(Date.UTC(2029, 0, 1)));
    const file = parseBackupSnapshot(JSON.stringify(await backup.createUserDataSnapshot()));
    expect(file.tombstones).toEqual([{ entity: 'wordState', key: String(word), deletedAt: at(2, 5).toISOString() }]);
    await sync(marked);
    expect(await rows()).toEqual([]);
  });
});
