/**
 * The one connection is shared, so every write waits its turn in the transaction queue (`runInTransactionAsync`):
 * - a write made while a sync or a restore is open must not be lost with its rollback;
 * - a queued function called from inside a transaction waits for itself for ever, so each one runs here under a time
 *   limit, and so does everything that uses their `...In` forms.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;
/** A deadlock never ends; the first test to hit the limit names the function (the ones after it wait behind it). */
const LIMIT = 10_000;

describeIfBuilt('every write takes its turn', () => {
  const backup = require('../backup');
  const queries = require('../queries');
  const settings = require('../settings');
  const songs = require('../songs');
  const translations = require('../songTranslations');
  const hints = require('../songHints');
  const requests = require('../songRequests');
  const device = require('../deviceState');
  const wordStates = require('../wordStates');
  const { runInTransactionAsync } = require('../transaction');
  const { writeHintFile, readHintFile } = require('../../../utils/songHints');
  const { rawSongLines } = require('../../../utils/songLines');

  const kid = (c) => c.codePointAt(0);
  const LRC = '[00:01.00]月が出た';
  const SONG = { lrclibId: 4242, artist: 'Test Band (25)', title: 'Blue Moon Road', synced: true, lrc: LRC };
  const PROFILE = { digest: 'a'.repeat(64), model: 'invented-model:26b', template: 'b'.repeat(64), ollama: '0.1', prompt: 'c'.repeat(64), schema: 'd'.repeat(64), options: { temperature: 0 } };
  const hintFile = () => readHintFile(writeHintFile('lrclib:4242', rawSongLines(LRC).texts, PROFILE, [{ index: 0, english: 'PC moon' }]));
  const TRANSLATION = { source: 'paste', lines: { 0: 'The moon came out' }, matched: 1, total: 1 };
  const one = async (sql, ...params) => Object.values((await mockDb.getFirstAsync(sql, ...params)) ?? {})[0];

  let song;
  beforeEach(async () => {
    mockDb = createNodeDatabase();
    song = await songs.addSong(SONG);
    // The tables made on demand, and a row for each write that changes or deletes one.
    await translations.setSongTranslation({ ...TRANSLATION, songId: song });
    await translations.deleteSongTranslation(song);
    await hints.importSongHints(song, hintFile());
    await requests.askSong(song);
    await device.getSidebarOpen();
    await songs.getMeets([]);
  }, LIMIT);

  /** Runs `save` while a transaction is open that then fails. */
  async function duringRollback(save) {
    let saving;
    await expect(
      runInTransactionAsync(mockDb, async () => {
        saving = save();
        // Long enough for an unqueued write to have joined this transaction.
        await new Promise((resolve) => setTimeout(resolve, 20));
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await saving;
  }

  const column = (name) => () => one(`SELECT ${name} FROM songs WHERE id = ?`, song);
  const state = (key) => () => one('SELECT value FROM device_state WHERE key = ?', key);
  const count = (table) => () => one(`SELECT COUNT(*) FROM ${table}`);

  /** [what, the write, what to read, what it reads once the write is kept, a row to set up first] */
  const writes = [
    ['a word marked known', () => wordStates.setWordKnown(1000, true), count('word_states'), 1],
    ['a new song', () => songs.addSong({ ...SONG, lrclibId: 7 }), count('songs'), 2],
    ['a song’s names', () => songs.setSongNames(song, 'A', 'T'), column('title'), 'T'],
    ['the starter list’s names', () => songs.correctSongNames(new Map([[4242, { artist: 'B', title: 'U' }]])), column('title'), 'U'],
    ['a song’s video', () => songs.setSongVideo(song, 'abcDEF12345'), column('video_id'), 'abcDEF12345'],
    ['replaced videos', () => songs.replaceSongVideos([{ lrclibId: 4242, from: null, to: 'zzzDEF12345' }]), column('video_id'), 'zzzDEF12345'],
    ['an offset', () => songs.setSongOffset(song, 250), column('offset_ms'), 250],
    ['offset marks', () => songs.setSongOffsetMarks(song, [{ fromMs: 1, offsetMs: 2 }]), column('offset_marks IS NOT NULL'), 1],
    ['lyrics timed', () => songs.setSongTimed(song, '[00:02.00]月'), column('lrc'), '[00:02.00]月'],
    ['a song’s lines', () => songs.setSongLines(song, '[]', 'v9'), column('dict_version'), 'v9'],
    ['a quiz result', () => songs.recordWordQuiz(1, true, 5), count('reel_word_quiz'), 1],
    ['the recent keys', () => songs.setRecentKeys(['1:0']), count('reel_recent'), 1],
    ['a best', () => songs.recordBest(song, 'one', 80), count('song_best'), 1],
    ['a meeting with a word', () => songs.bumpMeet(1), count('song_meets'), 1],
    ['line groups seen', () => songs.markGroupsSeen(['1:0'], 5), count('reel_group_seen'), 1],
    ['a translation', () => translations.setSongTranslation({ ...TRANSLATION, songId: song }), count('song_translations'), 1],
    ['a removed translation', () => translations.deleteSongTranslation(song), count('song_translations'), 0, () => translations.setSongTranslation({ ...TRANSLATION, songId: song })],
    ['imported PC English', () => hints.importSongHints(song, hintFile()), count('song_hints'), 1, () => hints.deleteSongHints(song)],
    ['removed PC English', () => hints.deleteSongHints(song), count('song_hints'), 0],
    ['a song asked for', () => requests.askSong(song), count('song_requests'), 1, () => requests.deleteSongRequest(song)],
    ['a request taken back', () => requests.deleteSongRequest(song), count('song_requests'), 0],
    ['a failed request', () => requests.failSongRequest('lrclib:4242', require('../../../utils/songHints').songKey('lrclib:4242', rawSongLines(LRC).texts), 'failed'), () => one('SELECT problem FROM song_requests'), 'failed'],
    ['the side panel', () => device.setSidebarOpen(false), state('sidebarOpen'), '0'],
    ['the backup date', () => device.setLastBackupAt('2026-01-02T00:00:00.000Z'), state('lastBackupAt'), '2026-01-02T00:00:00.000Z'],
    ['reels furigana', () => device.setReelsFurigana(false), state('reelsFurigana'), '0'],
    ['reels translation', () => device.setReelsTranslation(false), state('reelsTranslation'), '0'],
    ['the song order', () => device.setReelsSongOrder('easier'), state('reelsSongOrder'), 'easier'],
    ['the videos fixed', () => device.setSongVideosFixed(3), state('songVideosFixed'), '3'],
    ['where words are saved', () => device.setSongSaveTo('mine'), state('songSaveTo'), 'mine'],
    ['a gap game choice', () => device.setGapSound(false), state('gapSound'), '0'],
  ];
  // Every row has five entries: jest-each would give a shorter one `done` in place of `before`.
  it.each(writes.map((w) => (w.length === 4 ? [...w, null] : w)))(
    'keeps %s made while a transaction rolls back',
    async (_name, save, read, kept, before) => {
      if (before) await before();
      await duringRollback(save);
      expect(await read()).toBe(kept);
    },
    LIMIT,
  );

  describe('no queued write waits for itself', () => {
    const line = { text: '火だ', translation: '', translationBy: null, card: null, wordId: null, sourceKind: 'text', sourceRef: 'x', sourceTitle: 'x', startMs: null, endMs: null };
    const word = () => one("SELECT id FROM words WHERE word = '月'");
    const list = () => queries.createCustomList('Old');

    it.each([
      ['createCustomList', () => list()],
      ['a kanji note', () => queries.saveKanjiNote(kid('火'), 'typed')],
      ['a word note', async () => queries.saveWordNote(await word(), 'typed')],
      ['setKanjiInList', async () => queries.setKanjiInList(await list(), kid('火'), true)],
      ['a custom sentence', () => queries.saveCustomSentence({ kanjiId: kid('火'), text: '火', translation: '' })],
      ['deleteCustomList', async () => queries.deleteCustomList(await list())],
      ['a setting', () => settings.writeSettingObject('flashcards', { knownNeedsProduction: true })],
      ['saveLine', () => require('../savedLines').saveLine(line)],
      ['a game result', () => require('../daily').saveDailyResult({ game: 'wado', day: '2026-01-01', level: 5, solved: true, score: 1, result: '{}', finished: true })],
      ['breakdown history', () => require('../breakdown').addToBreakdownHistory('火だ')],
      ['setLeitnerStatus', () => require('../writing').setLeitnerStatus(kid('火'), 4)],
      [
        'a Compounds miss',
        () => require('../practice').savePracticeAnswer({ format: 'compounds', item: { word: { id: 1 }, kanji: [{ id: kid('日'), leitnerBox: 4 }] } }, { correct: false, kanjiId: kid('日') }),
      ],
      [
        'a restore, which stamps the backup date in its own transaction',
        async () => backup.importUserDataSnapshot(await backup.createUserDataSnapshot()),
      ],
      ['photo words into a new list, with a line', async () => require('../photoWords').addPhotoWords({ kind: 'newList', name: 'Photo' }, [{ wordId: await word(), example: { text: '月が出た', translation: '' } }])],
      ['a word saved from a song, its list new', async () => songs.saveSongWord({ songId: song, wordId: await word(), lineText: '月が出た', startMs: 1000, endMs: 2000 })],
      ['a course preset', () => require('../coursePresets').addCourseLists(require('../../../utils/coursePresets').COURSE_PRESETS[0], 2)],
      ['a word import', async () => require('../wordImport').importWords('Import', [{ wordId: await word(), kind: 'noun' }], { split: false })],
      [
        'a list rename that changes the writing and flashcards settings',
        async () => {
          const id = await list();
          await settings.writeSettingObject('writing', { source: { kind: 'list', list: 'Old' } });
          await settings.writeSettingObject('flashcards', { priorityLists: ['Old'] });
          await queries.renameCustomList(id, 'New');
          expect((await settings.readSettingObject('writing')).source).toEqual({ kind: 'list', list: 'New' });
          expect((await settings.readSettingObject('flashcards')).priorityLists).toEqual(['New']);
        },
      ],
    ])(
      '%s',
      async (_name, run) => {
        await run();
      },
      LIMIT,
    );
  });
});
