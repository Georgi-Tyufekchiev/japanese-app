/**
 * A song's line saved on its own from the Breakdown (saveSongLine). Invented lines. Against the built dict.db; skipped
 * until `npm run db:build`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;
const LINE = '星に歌を届ける。';

describeIfBuilt('saving a song line', () => {
  const songs = require('../songs');
  const saved = require('../savedLines');
  let songId;
  const save = (startMs = 1000) => songs.saveSongLine({ songId, lineText: LINE, startMs, endMs: startMs + 2000 });

  beforeEach(async () => {
    mockDb = createNodeDatabase();
    songId = await songs.addSong({ lrclibId: 42, artist: 'Test Band', title: 'Paper Lantern', durationSec: 100, synced: true, lrc: null, videoId: null });
  });

  it('is in Saved lines once, with no word and no English, and is found again after the timing moved', async () => {
    const first = await save();
    expect(first.created).toBe(true);
    expect(await save(1500)).toEqual({ key: first.key, created: false });
    expect(await saved.getSavedLines()).toEqual([
      expect.objectContaining({ key: first.key, text: LINE, wordId: null, translation: '', sourceKind: 'song', sourceRef: 'lrclib:42', sourceTitle: 'Test Band · Paper Lantern' }),
    ]);
    expect(await songs.getSongLineKey(songId, LINE)).toBe(first.key);
    expect(await songs.getSongLineKey(songId, '別の行')).toBeNull();
  });

  it('is gone after taking it back, and can be saved again', async () => {
    const { key } = await save();
    await songs.removeSongLine(key);
    expect(await saved.getSavedLines()).toEqual([]);
    expect(await songs.getSongLineKey(songId, LINE)).toBeNull();
    expect((await save()).created).toBe(true);
  });
});
