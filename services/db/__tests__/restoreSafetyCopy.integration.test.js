/**
 * A safety copy precedes every real restore, and only a real one: picking nothing or a file that would erase the data
 * takes none.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
let mockPick;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({
  File: { pickFileAsync: (...args) => mockPick(...args) },
  Paths: {},
}));

(hasDictionary ? describe : describe.skip)('restore and the safety copy', () => {
  const backup = require('../backup');
  const writing = require('../writing');
  const { pickAndImportBackup, RestoreRefusedError } = require('../backupFiles');

  const picked = (text) => ({ canceled: false, result: { text: async () => text } });

  beforeEach(async () => {
    mockDb = createNodeDatabase();
    await writing.recordWritingReview('日'.codePointAt(0), true, { now: new Date(2026, 9, 1).toISOString() });
  });

  it('takes no copy when the pick is cancelled', async () => {
    mockPick = async () => ({ canceled: true });
    const beforeApply = jest.fn(async () => {});
    expect(await pickAndImportBackup({ beforeApply })).toBeNull();
    expect(beforeApply).not.toHaveBeenCalled();
  });

  it('takes no copy when the file would erase the data', async () => {
    const empty = createNodeDatabase();
    const saved = mockDb;
    mockDb = empty;
    const emptyText = JSON.stringify(await backup.createUserDataSnapshot());
    mockDb = saved;
    mockPick = async () => picked(emptyText);
    const beforeApply = jest.fn(async () => {});
    await expect(pickAndImportBackup({ beforeApply })).rejects.toBeInstanceOf(RestoreRefusedError);
    expect(beforeApply).not.toHaveBeenCalled();
  });

  it('takes the copy after the file is accepted and before the data is replaced', async () => {
    const text = JSON.stringify(await backup.createUserDataSnapshot());
    mockPick = async () => picked(text);
    const order = [];
    const result = await pickAndImportBackup({
      beforeApply: async () => {
        order.push('copy');
        // Nothing replaced yet: the review is still there.
        order.push((await backup.createUserDataSnapshot()).reviewLog.length > 0 ? 'data still here' : 'data gone');
      },
    });
    expect(result).not.toBeNull();
    expect(order).toEqual(['copy', 'data still here']);
  });
});
