/**
 * Songs (docs/songs.md 11): the device-local song tables and Save / Undo from a song, linked to My words, the song's
 * list and saved lines. Invented lyric lines only. Against the built dict.db; skipped until `npm run db:build`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('songs', () => {
  const songs = require('../songs');
  const queries = require('../queries');
  const myWords = require('../myWords');
  const savedLines = require('../savedLines');
  const wordStates = require('../wordStates');
  const searchWords = (text) =>
    require('../words').searchWordsInGroup(text, require('../../../types/words').NO_WORD_FILTERS, 50);
  const find = async (word) => (await searchWords(word)).find((w) => w.word === word);
  const at = new Date(2026, 11, 21, 12);
  const NEW_SONG = { lrclibId: 4242, artist: 'Test Band', title: 'Blue Moon Road', durationSec: 200, synced: true, lrc: '[00:01.00]月が出た' };
  const tombstones = async () => (await mockDb.getAllAsync('SELECT entity, key FROM sync_tombstones ORDER BY entity, key')).map((t) => t.entity);

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('adds, lists, edits and deletes songs; the same LRCLIB song is added once', async () => {
    expect(await songs.listSongs()).toEqual([]);
    const id = await songs.addSong(NEW_SONG, at);
    expect(await songs.addSong(NEW_SONG, at)).toBe(id);
    const second = await songs.addSong({ ...NEW_SONG, lrclibId: 77, title: 'Second', synced: false, lrc: null }, new Date(2026, 11, 22));
    expect((await songs.listSongs()).map((s) => s.id)).toEqual([second, id]);
    expect(await songs.getSong(id)).toMatchObject({ artist: 'Test Band', title: 'Blue Moon Road', synced: true, videoId: null, offsetMs: null, listId: null, linesJson: null });

    await songs.setSongVideo(id, 'abcDEF12345');
    await songs.setSongOffset(id, -350);
    await songs.setSongLines(id, '[{"t":1}]', 'v1');
    expect(await songs.getSong(id)).toMatchObject({ videoId: 'abcDEF12345', offsetMs: -350, linesJson: '[{"t":1}]', dictVersion: 'v1' });
    await songs.setSongVideo(id, null);
    expect((await songs.getSong(id)).videoId).toBeNull();
    // 0 is a real offset, not "unset"; null puts it back to unset
    await songs.setSongOffset(id, 0);
    expect((await songs.getSong(id)).offsetMs).toBe(0);
    await songs.setSongOffset(id, null);
    expect((await songs.getSong(id)).offsetMs).toBeNull();

    await songs.deleteSong(id);
    expect(await songs.getSong(id)).toBeNull();
    expect(await songs.listSongs()).toHaveLength(1);
  });

  it('keeps the song tables out of backups', async () => {
    await songs.addSong(NEW_SONG, at);
    const { TABLE_COLUMNS: USER_TABLES } = require('../userTables');
    const names = JSON.stringify(USER_TABLES);
    expect(names).not.toMatch(/song_meets|"songs"|'songs'/);
  });

  it('caps meets at 3', async () => {
    expect((await songs.getMeets([5, 6])).size).toBe(0);
    for (let i = 0; i < 5; i++) await songs.bumpMeet(5);
    await songs.bumpMeet(6);
    const meets = await songs.getMeets([5, 6, 7]);
    expect(meets.get(5)).toBe(3);
    expect(meets.get(6)).toBe(1);
    expect(meets.has(7)).toBe(false);
    expect((await songs.getMeets([])).size).toBe(0);
  });

  it('Save puts the word in My words, the song’s list and saved lines, as learning; Undo leaves only tombstones', async () => {
    const tsuki = await find('月');
    const id = await songs.addSong(NEW_SONG, at);
    const receipt = await songs.saveSongWord({ songId: id, wordId: tsuki.id, lineText: '月が出た', startMs: 1000, endMs: 3500 }, at);
    expect(receipt).toMatchObject({ addedToMyWords: true, addedToList: true, wordId: tsuki.id });
    expect(receipt.savedLineKey).toEqual(expect.any(String));

    expect(await myWords.isMyWord(tsuki.id)).toBe(true);
    expect([...(await myWords.myWordIdsAmong([tsuki.id, 999_999_999]))]).toEqual([tsuki.id]);
    expect((await myWords.myWordIdsAmong([])).size).toBe(0);
    const song = await songs.getSong(id);
    expect(song.listId).toBe(receipt.listId);
    expect(await queries.getCustomList(song.listId)).toMatchObject({ name: 'Test Band · Blue Moon Road' });
    expect((await queries.getWordsInList(song.listId)).map((w) => w.id)).toEqual([tsuki.id]);
    expect((await wordStates.getWordKnowledge([tsuki.id])).get(tsuki.id)).toBe('learning');
    expect(await savedLines.getSavedLines({ wordId: tsuki.id })).toMatchObject([
      { text: '月が出た', sourceKind: 'song', sourceRef: 'lrclib:4242', sourceTitle: 'Test Band · Blue Moon Road', startMs: 1000, endMs: 3500 },
    ]);

    // With a video the line links to it.
    await songs.setSongVideo(id, 'abcDEF12345');
    const other = await find('海');
    const withVideo = await songs.saveSongWord({ songId: id, wordId: other.id, lineText: '海が見える', startMs: 5000, endMs: 7000 }, at);
    expect(await savedLines.getSavedLine(withVideo.savedLineKey)).toMatchObject({ sourceKind: 'youtube', sourceRef: 'abcDEF12345' });
    await songs.undoSongWord(withVideo);

    await songs.undoSongWord(receipt);
    expect(await myWords.isMyWord(tsuki.id)).toBe(false);
    expect(await queries.getWordsInList(song.listId)).toEqual([]);
    expect(await savedLines.getSavedLines()).toEqual([]);
    expect(await mockDb.getAllAsync('SELECT * FROM my_words')).toEqual([]);
    expect(await mockDb.getAllAsync('SELECT * FROM word_list_items')).toEqual([]);
    expect(await tombstones()).toEqual(expect.arrayContaining(['savedLine', 'listWord', 'myWord']));
  });

  it('Undo keeps a word that was already in My words, in its list and its line only when this save did not add them', async () => {
    const tsuki = await find('月');
    const id = await songs.addSong(NEW_SONG, at);
    await myWords.addMyWords([tsuki.id], at);
    const receipt = await songs.saveSongWord({ songId: id, wordId: tsuki.id, lineText: '月が出た', startMs: 1000, endMs: 3500 }, at);
    expect(receipt).toMatchObject({ addedToMyWords: false, addedToList: true });
    await songs.undoSongWord(receipt);
    expect(await myWords.isMyWord(tsuki.id)).toBe(true);
    expect(await queries.getWordsInList(receipt.listId)).toEqual([]);

    // Saved twice: the second save added nothing, so its Undo takes nothing back.
    const first = await songs.saveSongWord({ songId: id, wordId: tsuki.id, lineText: '月が出た', startMs: 1000, endMs: 3500 }, at);
    const again = await songs.saveSongWord({ songId: id, wordId: tsuki.id, lineText: '月が出た', startMs: 1000, endMs: 3500 }, at);
    expect(again).toMatchObject({ addedToMyWords: false, addedToList: false, savedLineKey: null });
    await songs.undoSongWord(again);
    expect(await savedLines.getSavedLines({ wordId: tsuki.id })).toHaveLength(1);
    expect((await queries.getWordsInList(first.listId)).map((w) => w.id)).toEqual([tsuki.id]);
  });

  it('makes the list again when the learner deleted it, and keeps list and lines when the song is deleted', async () => {
    const tsuki = await find('月');
    const umi = await find('海');
    const id = await songs.addSong(NEW_SONG, at);
    const first = await songs.saveSongWord({ songId: id, wordId: tsuki.id, lineText: '月が出た', startMs: 1000, endMs: 3500 }, at);
    await queries.deleteCustomList(first.listId);
    const second = await songs.saveSongWord({ songId: id, wordId: umi.id, lineText: '海が見える', startMs: 5000, endMs: 7000 }, at);
    expect(await queries.getCustomList(second.listId)).toMatchObject({ name: 'Test Band · Blue Moon Road' });
    expect((await songs.getSong(id)).listId).toBe(second.listId);
    expect((await queries.getWordsInList(second.listId)).map((w) => w.id)).toEqual([umi.id]);

    await songs.deleteSong(id);
    expect(await queries.getCustomList(second.listId)).not.toBeNull();
    expect((await savedLines.getSavedLines()).length).toBe(2);
  });

  it('refuses a song or a word that does not exist, saving nothing', async () => {
    const tsuki = await find('月');
    await expect(songs.saveSongWord({ songId: 99, wordId: tsuki.id, lineText: 'x', startMs: 0, endMs: 1 }, at)).rejects.toThrow(/song/);
    const id = await songs.addSong(NEW_SONG, at);
    await expect(songs.saveSongWord({ songId: id, wordId: -5, lineText: 'x', startMs: 0, endMs: 1 }, at)).rejects.toThrow(/word/);
    expect(await mockDb.getAllAsync('SELECT * FROM custom_lists')).toEqual([]);
  });
});
