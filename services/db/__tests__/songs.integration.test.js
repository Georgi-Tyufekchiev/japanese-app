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
    // another shift from a line on; it belongs to the video it was set for
    const marks = [{ fromMs: 60000, offsetMs: -1600 }];
    await songs.setSongVideo(id, 'abcDEF12345');
    await songs.setSongOffsetMarks(id, marks);
    await songs.setSongVideo(id, 'abcDEF12345');
    expect((await songs.getSong(id)).offsetMarks).toEqual(marks);
    await songs.setSongVideo(id, 'zzzDEF12345');
    expect((await songs.getSong(id)).offsetMarks).toEqual([]);

    // a video the starter list changed: the timing set for the old one goes with it, other songs keep theirs
    await songs.setSongOffset(id, 900);
    await songs.replaceSongVideos([{ lrclibId: null, from: 'zzzDEF12345', to: 'newDEF12345' }, { lrclibId: NEW_SONG.lrclibId, from: null, to: 'notDEF12345' }]);
    expect(await songs.getSong(id)).toMatchObject({ videoId: 'newDEF12345', offsetMs: null, offsetMarks: [] });
    await songs.setSongVideo(id, null);
    await songs.replaceSongVideos([{ lrclibId: NEW_SONG.lrclibId, from: null, to: 'notDEF12345' }]);
    expect((await songs.getSong(id)).videoId).toBe('notDEF12345');
    expect((await songs.getSong(second)).videoId).toBeNull();

    await songs.deleteSong(id);
    expect(await songs.getSong(id)).toBeNull();
    expect(await songs.listSongs()).toHaveLength(1);
  });

  it('keeps the best score per song, level and mode; only a higher score replaces it; deleting the song takes its bests', async () => {
    const id = await songs.addSong(NEW_SONG, at);
    const other = await songs.addSong({ ...NEW_SONG, lrclibId: 77, title: 'Second' }, at);
    expect(await songs.getBest(id, 'one', 'read')).toBeNull();
    expect((await songs.getBests()).size).toBe(0);
    expect(await songs.recordBest(id, 'one', 'read', 0, 'D', at)).toBe(false);
    expect(await songs.getBest(id, 'one', 'read')).toBeNull();

    expect(await songs.recordBest(id, 'one', 'read', 800, 'B', at)).toBe(true);
    expect(await songs.recordBest(id, 'one', 'read', 800, 'B', at)).toBe(false);
    expect(await songs.recordBest(id, 'one', 'read', 500, 'C', at)).toBe(false);
    expect(await songs.getBest(id, 'one', 'read')).toEqual({ score: 800, rank: 'B', at: at.toISOString() });
    const later = new Date(2026, 11, 22);
    expect(await songs.recordBest(id, 'one', 'read', 950, 'A', later)).toBe(true);
    expect(await songs.getBest(id, 'one', 'read')).toEqual({ score: 950, rank: 'A', at: later.toISOString() });

    // other levels and modes are separate bests; the card shows the highest
    expect(await songs.recordBest(id, 'all', 'mix', 1200, 'S', at)).toBe(true);
    expect(await songs.recordBest(id, 'one', 'listen', 300, 'D', at)).toBe(true);
    expect(await songs.recordBest(other, 'one', 'read', 40, 'D', at)).toBe(true);
    expect(await songs.getBest(id, 'one', 'read')).toMatchObject({ score: 950 });
    const all = await songs.getBests();
    expect([...all.entries()].sort()).toEqual([[id, 1200], [other, 40]].sort());
    expect([...(await songs.getBests([other, 999]))]).toEqual([[other, 40]]);
    expect((await songs.getBests([])).size).toBe(0);

    await songs.deleteSong(id);
    expect(await songs.getBest(id, 'all', 'mix')).toBeNull();
    expect([...(await songs.getBests())]).toEqual([[other, 40]]);
  });

  it('remembers the gap game choices on this device, with Wait and Sound on and Mix / One until chosen', async () => {
    const state = require('../deviceState');
    expect(await state.getGapSound()).toBe(true);
    expect(await state.getGapWait()).toBe(true);
    expect(await state.getGapMode()).toBe('mix');
    expect(await state.getGapLevel()).toBe('one');
    await state.setGapSound(false);
    await state.setGapWait(false);
    await state.setGapMode('listen');
    await state.setGapLevel('all');
    expect(await state.getGapSound()).toBe(false);
    expect(await state.getGapWait()).toBe(false);
    expect(await state.getGapMode()).toBe('listen');
    expect(await state.getGapLevel()).toBe('all');
    await mockDb.runAsync("UPDATE device_state SET value = 'nonsense' WHERE key IN ('gapMode', 'gapLevel')");
    expect(await state.getGapMode()).toBe('mix');
    expect(await state.getGapLevel()).toBe('one');
  });

  it('remembers when groups were shown, the last quiz result per word and the last keys; deleting a song clears its groups', async () => {
    const id = await songs.addSong(NEW_SONG, at);
    const other = await songs.addSong({ ...NEW_SONG, lrclibId: 77, title: 'Second' }, at);
    expect((await songs.getGroupSeen()).size).toBe(0);
    expect((await songs.getWordQuiz()).size).toBe(0);
    expect(await songs.getRecentKeys()).toEqual([]);

    await songs.markGroupsSeen([`${id}:0`, `${id}:4`, `${other}:0`, `${id}:0`], 1000);
    await songs.markGroupsSeen([`${id}:4`], 2500.4);
    expect([...(await songs.getGroupSeen())].sort()).toEqual([[`${id}:0`, 1000], [`${id}:4`, 2500], [`${other}:0`, 1000]].sort());
    await songs.markGroupsSeen([], 3000);

    await songs.recordWordQuiz(55, false, 100);
    await songs.recordWordQuiz(66, true, 200);
    await songs.recordWordQuiz(55, true, 300); // the latest result replaces the earlier one
    await songs.recordWordQuiz(77, false, 400);
    const quiz = await songs.getWordQuiz();
    expect(quiz.get(55)).toEqual({ result: 'right', at: 300 });
    expect(quiz.get(66)).toEqual({ result: 'right', at: 200 });
    expect(quiz.get(77)).toEqual({ result: 'wrong', at: 400 });
    expect(quiz.size).toBe(3);

    await songs.setRecentKeys([`${id}:0`, `${other}:0`]);
    await songs.setRecentKeys(Array.from({ length: 25 }, (_, n) => `${id}:${n}`));
    const recent = await songs.getRecentKeys();
    expect(recent).toHaveLength(20);
    expect(recent[19]).toBe(`${id}:24`);
    await mockDb.runAsync("UPDATE reel_recent SET keys_json = 'nonsense'");
    expect(await songs.getRecentKeys()).toEqual([]);
    await mockDb.runAsync("UPDATE reel_recent SET keys_json = '{\"a\":1}'");
    expect(await songs.getRecentKeys()).toEqual([]);

    // song 1's groups go with it (the prefix is "1:", not "11:"); the other song's and the word results stay
    await songs.markGroupsSeen([`${id * 10 + 1}:0`], 5);
    await songs.deleteSong(id);
    const left = await songs.getGroupSeen();
    expect([...left.keys()].sort()).toEqual([`${id * 10 + 1}:0`, `${other}:0`].sort());
    expect((await songs.getWordQuiz()).size).toBe(3);
  });

  it('keeps the song tables out of backups', async () => {
    await songs.addSong(NEW_SONG, at);
    const { TABLE_COLUMNS: USER_TABLES } = require('../userTables');
    const names = JSON.stringify(USER_TABLES);
    expect(names).not.toMatch(/song_meets|song_best|"songs"|'songs'/);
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

  it('saves to the chosen destination, and Undo takes back exactly that', async () => {
    const tsuki = await find('月');
    const umi = await find('海');
    const id = await songs.addSong(NEW_SONG, at);
    const line = { songId: id, lineText: '月の下で', startMs: 0, endMs: 1000 };

    // My words only: no list is made.
    const mine = await songs.saveSongWord({ ...line, wordId: tsuki.id, to: 'mine' }, at);
    expect(mine).toMatchObject({ listId: null, addedToMyWords: true, addedToList: false });
    expect(await mockDb.getAllAsync('SELECT * FROM custom_lists')).toEqual([]);
    await songs.undoSongWord(mine);
    expect(await myWords.isMyWord(tsuki.id)).toBe(false);

    // A list of the learner's: the word goes there, the song gets no list of its own.
    const own = await queries.createCustomList('Night words');
    await queries.addWordsToList(own, [umi.id], at);
    const listed = await songs.saveSongWord({ ...line, wordId: tsuki.id, to: own }, at);
    expect(listed).toMatchObject({ listId: own, addedToList: true });
    expect((await songs.getSong(id)).listId).toBeNull();
    await songs.undoSongWord(listed);
    expect((await queries.getWordsInList(own)).map((w) => w.id)).toEqual([umi.id]);
    expect(await myWords.isMyWord(umi.id)).toBe(true);
    expect(await tombstones()).toEqual(expect.arrayContaining(['listWord', 'myWord']));

    // The list is gone: the song's list, as without a choice.
    await queries.deleteCustomList(own);
    const after = await songs.saveSongWord({ ...line, wordId: tsuki.id, to: own }, at);
    expect(after.listId).toBe((await songs.getSong(id)).listId);
    expect(await queries.getCustomList(after.listId)).toMatchObject({ name: 'Test Band · Blue Moon Road' });
  });

  it('refuses a song or a word that does not exist, saving nothing', async () => {
    const tsuki = await find('月');
    await expect(songs.saveSongWord({ songId: 99, wordId: tsuki.id, lineText: 'x', startMs: 0, endMs: 1 }, at)).rejects.toThrow(/song/);
    const id = await songs.addSong(NEW_SONG, at);
    await expect(songs.saveSongWord({ songId: id, wordId: -5, lineText: 'x', startMs: 0, endMs: 1 }, at)).rejects.toThrow(/word/);
    expect(await mockDb.getAllAsync('SELECT * FROM custom_lists')).toEqual([]);
  });
});
