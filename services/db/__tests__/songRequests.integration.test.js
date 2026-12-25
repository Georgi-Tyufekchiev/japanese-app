/**
 * The songs asked of the PC (services/db/songRequests.ts): the device-local table. Invented lines only. Against the built
 * dict.db; skipped until `npm run db:build`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

const LRC = '[00:01.00]月が出た\n[00:06.00]海へ行こう';
const song = (n, lrc = LRC) => ({ lrclibId: 4000 + n, artist: 'Test Band', title: `Song ${n}`, durationSec: 20, synced: true, lrc });
const at = (second) => new Date(Date.UTC(2026, 11, 25, 10, 0, second));

describeIfBuilt('song requests', () => {
  const store = require('../songRequests');
  const songs = require('../songs');
  const backup = require('../backup');
  const { songKey } = require('../../../utils/songHints');
  const { rawSongLines } = require('../../../utils/songLines');
  const { MAX_ASKED } = require('../../../utils/songWire');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('asks with the record and the hash of its lyrics, in the order asked; cancel takes it away', async () => {
    const one = await songs.addSong(song(1));
    const two = await songs.addSong(song(2));
    expect(await store.listSongRequests()).toEqual([]);
    expect(await store.canAskSong(one)).toBe(true);
    expect(await store.askSong(two, at(1))).toBe('ok');
    expect(await store.askSong(one, at(2))).toBe('ok');
    // asked twice: the same place in the line
    expect(await store.askSong(two, at(3))).toBe('ok');
    const key = songKey('lrclib:4002', rawSongLines(LRC).texts);
    expect((await store.listSongRequests()).map((r) => r.songId)).toEqual([two, one]);
    expect((await store.listSongRequests())[0]).toEqual({ songId: two, source: 'lrclib:4002', song: key, askedAt: at(1).toISOString(), problem: null });
    expect(await store.findSongRequest('lrclib:4002', key)).toBe(two);
    expect(await store.findSongRequest('lrclib:4001', 'f'.repeat(64))).toBeNull();
    await store.deleteSongRequest(two);
    expect((await store.listSongRequests()).map((r) => r.songId)).toEqual([one]);
  });

  it('a problem ends it, and asking again clears it and goes to the end', async () => {
    const one = await songs.addSong(song(1));
    const two = await songs.addSong(song(2));
    await store.askSong(one, at(1));
    await store.askSong(two, at(2));
    const [first] = await store.listSongRequests();
    expect(await store.failSongRequest(first.source, first.song, 'no-english')).toBe(true);
    expect(await store.failSongRequest(first.source, first.song, 'failed')).toBe(false);
    expect((await store.listSongRequests())[0].problem).toBe('no-english');
    expect(await store.findSongRequest(first.source, first.song)).toBeNull();
    await store.askSong(one, at(3));
    expect((await store.listSongRequests()).map((r) => [r.songId, r.problem])).toEqual([
      [two, null],
      [one, null],
    ]);
  });

  it('holds at most MAX_ASKED open ones; a failed one does not count', async () => {
    const ids = [];
    for (let n = 1; n <= MAX_ASKED + 1; n += 1) ids.push(await songs.addSong(song(n)));
    for (const id of ids.slice(0, MAX_ASKED)) expect(await store.askSong(id)).toBe('ok');
    expect(await store.askSong(ids[MAX_ASKED])).toBe('full');
    expect(await store.askSong(ids[0])).toBe('ok');
    const [first] = await store.listSongRequests();
    await store.failSongRequest(first.source, first.song, 'stopped');
    expect(await store.askSong(ids[MAX_ASKED])).toBe('ok');
  });

  it('needs a song with lyrics', async () => {
    const bare = await songs.addSong(song(1, null));
    expect(await store.askSong(bare)).toBe('no-lyrics');
    expect(await store.canAskSong(bare)).toBe(false);
    expect(await store.askSong(999)).toBe('no-song');
    expect(await store.listSongRequests()).toEqual([]);
  });

  it('is dropped once the lyrics changed, and goes with its song', async () => {
    const one = await songs.addSong(song(1));
    const two = await songs.addSong(song(2));
    await store.askSong(one);
    await store.askSong(two);
    // the same words with other times are the same lyrics
    await songs.setSongTimed(one, LRC.replace('[00:06.00]', '[00:07.00]'));
    expect(await store.listSongRequests()).toHaveLength(2);
    await songs.setSongTimed(one, LRC.replace('海へ行こう', '海へ帰ろう'));
    expect((await store.listSongRequests()).map((r) => r.songId)).toEqual([two]);
    await songs.deleteSong(two);
    expect(await mockDb.getAllAsync('SELECT * FROM song_requests')).toEqual([]);
  });

  it('is in no backup or sync, and leaves no tombstone', async () => {
    const one = await songs.addSong(song(1));
    await store.askSong(one);
    expect(JSON.stringify(await backup.createUserDataSnapshot())).not.toMatch(/song_requests|lrclib:4001/);
    await store.deleteSongRequest(one);
    expect(await mockDb.getAllAsync('SELECT * FROM sync_tombstones')).toEqual([]);
  });
});
