/**
 * The PC's English of a song (services/db/songHints.ts): the device-local table. Invented lines only. Against the built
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

const LRC = '[00:00.50]作詞 : Invented\n[00:01.00]月が出た\n[00:05.00]♪\n[00:06.00]海へ行こう\n[00:09.00]月が出た';
const NEW_SONG = { lrclibId: 4242, artist: 'Test Band', title: 'Blue Moon Road', durationSec: 20, synced: true, lrc: LRC };
const PROFILE = {
  digest: 'a'.repeat(64),
  model: 'invented-model:26b',
  template: 'b'.repeat(64),
  ollama: '0.12.0',
  prompt: 'c'.repeat(64),
  schema: 'd'.repeat(64),
  options: { temperature: 0 },
};

describeIfBuilt('song hints', () => {
  const store = require('../songHints');
  const songs = require('../songs');
  const translations = require('../songTranslations');
  const backup = require('../backup');
  const { getLineStamps } = require('../lineStamps');
  const { writeHintFile, readHintFile } = require('../../../utils/songHints');
  const { rawSongLines, songLinesFromLrc } = require('../../../utils/songLines');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  const fileFor = (rows) => readHintFile(writeHintFile('lrclib:4242', rawSongLines(LRC).texts, PROFILE, rows));
  // raw lines: 0 the credit, 1 月が出た, 2 ♪ (the phone drops it), 3 海へ行こう, 4 月が出た
  const FILE = () => fileFor([{ index: 1, english: 'PC moon' }, { index: 2, english: 'PC note' }, { index: 3, english: 'PC sea' }, { index: 4, english: 'PC moon again' }]);
  const NOW = new Date('2026-12-25T10:00:00Z');

  it('imports, and reads by the song lines (a repeated line on its own place)', async () => {
    const id = await songs.addSong(NEW_SONG);
    expect(await store.getSongHints(id)).toBeNull();
    expect(await store.importSongHints(id, FILE(), NOW)).toEqual({ status: 'ok', lines: 3 });
    const lines = songLinesFromLrc(LRC);
    expect(lines.map((l) => l.text)).toEqual(['作詞 : Invented', '月が出た', '海へ行こう', '月が出た']);
    const read = { songId: id, model: 'invented-model:26b', lines: { 1: 'PC moon', 2: 'PC sea', 3: 'PC moon again' }, count: 3, importedAt: NOW.toISOString() };
    expect(await store.getSongHints(id)).toEqual(read);
    // the same file again, and a reopened app
    await store.importSongHints(id, FILE(), NOW);
    jest.resetModules();
    expect(await require('../songHints').getSongHints(id)).toEqual(read);
    expect([...(await store.songsWithHints())]).toEqual([id]);
  });

  it('a new file replaces the old; a failed write keeps it', async () => {
    const id = await songs.addSong(NEW_SONG);
    await store.importSongHints(id, FILE(), NOW);
    await store.importSongHints(id, fileFor([{ index: 3, english: 'Second sea' }]), NOW);
    expect((await store.getSongHints(id)).lines).toEqual({ 2: 'Second sea' });
    const run = mockDb.runAsync;
    mockDb.runAsync = async (sql, ...params) => {
      if (sql.includes('INTO song_hints')) throw new Error('disk full');
      return run(sql, ...params);
    };
    await expect(store.importSongHints(id, FILE(), NOW)).rejects.toThrow('disk full');
    mockDb.runAsync = run;
    expect((await store.getSongHints(id)).lines).toEqual({ 2: 'Second sea' });
  });

  it('refuses a file for other lyrics or no song, writing nothing', async () => {
    const id = await songs.addSong({ ...NEW_SONG, lrc: '[00:01.00]風の歌' });
    expect(await store.importSongHints(id, FILE())).toEqual({ status: 'no-fit' });
    expect(await store.importSongHints(999, FILE())).toEqual({ status: 'no-song' });
    expect(await mockDb.getAllAsync('SELECT * FROM song_hints')).toEqual([]);
  });

  it('gives nothing once the lyrics changed, or for a broken row', async () => {
    const id = await songs.addSong(NEW_SONG);
    await store.importSongHints(id, FILE(), NOW);
    await songs.setSongTimed(id, LRC.replace('海へ行こう', '海へ帰ろう'));
    expect(await store.getSongHints(id)).toBeNull();
    expect([...(await store.songsWithHints())]).toEqual([]);
    // the same words with other times are the same lyrics
    await songs.setSongTimed(id, LRC.replace('[00:06.00]', '[00:07.00]'));
    expect((await store.getSongHints(id)).count).toBe(3);
    for (const broken of ['not json', '{}', '[[1]]', '[["1","x"]]']) {
      await mockDb.runAsync('UPDATE song_hints SET rows_json = ?', broken);
      expect(await store.getSongHints(id)).toBeNull();
    }
    await mockDb.runAsync('UPDATE song_hints SET rows_json = ?', JSON.stringify([[1, '<b>x</b>'], [3, 'Sea']]));
    expect((await store.getSongHints(id)).lines).toEqual({ 2: 'Sea' });
  });

  it('goes with its song', async () => {
    const id = await songs.addSong(NEW_SONG);
    await store.importSongHints(id, FILE(), NOW);
    await songs.deleteSong(id);
    expect(await mockDb.getAllAsync('SELECT * FROM song_hints')).toEqual([]);
  });

  it('leaves the translation as it was, and is in no backup', async () => {
    const id = await songs.addSong(NEW_SONG);
    await translations.setSongTranslation({ songId: id, source: 'paste', lines: { 1: 'Human moon' }, matched: 1, total: 4 }, NOW);
    const row = () => mockDb.getAllAsync('SELECT * FROM song_translations');
    const before = JSON.stringify(await row());
    await store.importSongHints(id, FILE(), NOW);
    expect(JSON.stringify(await row())).toBe(before);
    expect(JSON.stringify(await backup.createUserDataSnapshot())).not.toMatch(/PC moon|invented-model|song_hints/);
    await store.deleteSongHints(id);
    expect(JSON.stringify(await row())).toBe(before);
    expect(await mockDb.getAllAsync('SELECT * FROM sync_tombstones')).toEqual([]);
  });

  it('moves the song stamp of the lesson lines', async () => {
    const id = await songs.addSong(NEW_SONG);
    const first = await getLineStamps();
    await store.importSongHints(id, FILE(), NOW);
    const second = await getLineStamps();
    expect(second.songs).not.toBe(first.songs);
    expect(second.saved).toBe(first.saved);
    await store.deleteSongHints(id);
    expect((await getLineStamps()).songs).not.toBe(second.songs);
  });
});
