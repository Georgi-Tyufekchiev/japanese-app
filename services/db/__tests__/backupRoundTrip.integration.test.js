/**
 * Nothing may be lost in a backup: every kind of user data is filled in, exported, restored into a fresh
 * database and exported again; the two backups must be the same.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

(hasDictionary ? describe : describe.skip)('backup round trip', () => {
  const backup = require('../backup');
  const writing = require('../writing');
  const flashcards = require('../flashcards');
  const queries = require('../queries');
  // The Words tab's search (one spelling per entry), as the phone and Onigi Reader search.
  const searchWords = (text) =>
    require('../words').searchWordsInGroup(text, require('../../../types/words').NO_WORD_FILTERS, 50);
  const myWords = require('../myWords');
  const wordStates = require('../wordStates');
  const savedLines = require('../savedLines');
  const daily = require('../daily');
  const practiceLog = require('../practiceLog');
  const settings = require('../settings');
  const breakdown = require('../breakdown');
  const { mergeAndApply } = require('../syncApply');
  const { parseBackupSnapshot } = require('../backupFormat');
  const { lessonNoteKey } = require('../../../utils/lessonNotes');

  const at = (day, hour = 12) => new Date(2026, 9, day, hour);
  const id = (literal) => literal.codePointAt(0);

  async function fillEverything() {
    // Writing: reviews (one with a hint, one as practice), a box set by hand, a kanji back to New.
    await writing.recordWritingReview(id('日'), true, { now: at(1).toISOString(), hintUsed: true, durationMs: 4200 });
    await writing.recordWritingReview(id('日'), false, { now: at(3).toISOString() });
    await writing.recordWritingReview(id('月'), true, { now: at(2).toISOString(), practice: true });
    await writing.setLeitnerStatus(id('火'), 4);
    await writing.setLeitnerStatus(id('水'), 2);
    await writing.setLeitnerStatus(id('水'), null);
    // Flashcards: kanji and word cards, every rating, practice.
    await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(1) });
    await flashcards.recordFlashcardReview('kanji', id('日'), 'again', { now: at(4), durationMs: 900 });
    const [student] = await searchWords('学生');
    const [platform] = await searchWords('番線');
    const [toilet] = await searchWords('トイレ');
    await flashcards.recordFlashcardReview('word', student.id, 'easy', { now: at(2) });
    await flashcards.recordFlashcardPractice('word', student.id, true, at(5));
    // The word's English -> Japanese card, a memory of its own.
    await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(6), produce: true });
    await flashcards.recordFlashcardReview('word', student.id, 'hard', { now: at(30), produce: true });
    // My words, one taken out again.
    await myWords.addMyWords([platform.id, toilet.id], at(2));
    await flashcards.recordFlashcardReview('word', platform.id, 'hard', { now: at(3) });
    await myWords.removeMyWord(toilet.id);
    // Saved lines from videos: one for a word with its translation, one on its own, one deleted.
    const line = (wordId, text, startMs) => ({
      text,
      translation: wordId ? 'I am a student.' : '',
      card: null,
      wordId,
      sourceKind: 'youtube',
      sourceRef: 'IxcAKhB3_HI',
      sourceTitle: 'Enjoy Japanese',
      startMs,
      endMs: startMs + 2000,
    });
    await savedLines.saveLine(line(student.id, '私は学生です。', 5000), at(3));
    // The AI's English keeps its mark through export and restore.
    await savedLines.saveLine({ ...line(null, 'トイレはどこですか。', 9000), translation: 'Where is the toilet?', translationBy: 'ai:gemma4:26b' }, at(4));
    const gone = await savedLines.saveLine(line(null, '消える行。', 12000), at(4));
    await savedLines.deleteSavedLine(gone.key);
    // Daily games: a finished win, a finished loss and one still open, at different levels.
    const play = { day: '2026-10-03', level: 4, solved: true, score: 90, result: '{"answer":"明"}', finished: true };
    await daily.saveDailyResult({ ...play, game: 'wado' }, at(3));
    await daily.saveDailyResult({ ...play, game: 'nakama', solved: false, score: 4, result: '{"mistakes":4}' }, at(3));
    await daily.saveDailyResult({ ...play, game: 'hive', level: 5, score: 3, result: '{"found":["日本"]}', finished: false }, at(3));
    // A later try at a finished game changes nothing (the first try counts); an open one is replaced.
    const again = await daily.saveDailyResult({ ...play, game: 'wado', score: 10, result: '{"answer":"other"}' }, at(9));
    expect(again).toMatchObject({ score: 90, result: '{"answer":"明"}', finishedAt: at(3).toISOString() });
    const open = await daily.saveDailyResult({ ...play, game: 'hive', level: 5, score: 4, result: '{"found":["日本","本日"]}', finished: false }, at(3, 13));
    expect(open).toMatchObject({ score: 4, finishedAt: null });
    // A word answered in Reels.
    await practiceLog.recordSongAnswer(student.id, true, at(5, 8));
    // Practice answers with no card: a missed reading, a Fill the gap kanji, a compound written kanji by kanji.
    await practiceLog.recordPracticeAnswer({ format: 'reading', wordId: student.id, correct: false }, at(5, 9));
    await practiceLog.recordPracticeAnswer({ format: 'cloze', wordId: student.id, kanjiId: id('学'), correct: true }, at(5, 10));
    await practiceLog.recordPracticeAnswer({ format: 'compounds', wordId: student.id, kanjiId: id('学'), correct: true }, at(6, 9));
    await practiceLog.recordPracticeAnswer({ format: 'compounds', wordId: student.id, kanjiId: id('生'), correct: false }, new Date(2026, 9, 6, 9, 1));
    await practiceLog.recordPracticeAnswer({ format: 'grammar', wordId: null, patternId: 'ga-subject', correct: false }, at(6, 10));
    // Known words.
    await wordStates.setWordKnown(student.id, true, at(6));
    await wordStates.setWordKnown(platform.id, false, at(6));
    // Lists with kanji and words, a deleted list, a renamed one, an item removed.
    const lesson = await queries.createCustomList('Lesson 1');
    await queries.setKanjiInList(lesson, id('学'), true);
    await queries.setKanjiInList(lesson, id('生'), true);
    await queries.setWordInList(lesson, student.id, true);
    await queries.setWordInList(lesson, toilet.id, true);
    await queries.setKanjiInList(lesson, id('生'), false);
    const old = await queries.createCustomList('Old');
    await queries.deleteCustomList(old);
    const renamed = await queries.createCustomList('Draft');
    await queries.renameCustomList(renamed, 'Lesson 2');
    // Notes, a cleared note, sentences, breakdown history.
    await queries.saveKanjiNote(id('日'), 'sun');
    await queries.saveKanjiNote(id('月'), 'moon');
    await queries.saveKanjiNote(id('月'), '');
    await queries.saveWordNote(student.id, 'a student');
    const sentence = await queries.saveCustomSentence({ kanjiId: id('日'), text: '日[ひ]が出[で]る', translation: 'The sun rises' });
    await queries.saveCustomSentence({ id: sentence, kanjiId: id('日'), text: '日[ひ]が昇[のぼ]る', translation: 'The sun rises' });
    await breakdown.addToBreakdownHistory('猫が好きです。', at(1));
    await breakdown.addToBreakdownHistory('雨が降る。', at(2));
    // Settings of every area.
    await flashcards.updateFlashcardSettings({ newPerDay: 7, myWordsNewPerDay: 3, listeningCards: true });
    await writing.updateWritingSettings({ dailyNewLimit: 4 });
    await settings.updateUiSettings({ politeVerbs: false, cardFrontReading: true });
    await settings.writeSettingObject('sync', { enabled: true, code: 'KANJI-1234' });
    // Lesson notes, merged from a file holding only them (made-up notes): a word with its example, a line, one taken away.
    const note = (kind, position, text, wordId = null, example = null) => ({
      preset: 'mnn1', lesson: 3, key: lessonNoteKey(kind, text), kind, position, wordId, text, example, updatedAt: at(7).toISOString(),
    });
    const removed = note('line', 2, '消[き]える行[ぎょう]です。');
    await mergeAndApply(
      parseBackupSnapshot(
        JSON.stringify({
          format: 'kanjiapp-backup',
          version: 15,
          exportedAt: at(7).toISOString(),
          leitner: [],
          srsCards: [],
          customSentences: [],
          customLists: [],
          lessonNotes: [note('word', 1, 'がくせい [学生]', student.id, 'わたしは がくせいです。'), note('line', 1, '学生[がくせい]です。'), removed],
          tombstones: [{ entity: 'lessonNote', key: ['mnn1', 3, removed.key].join(' '), deletedAt: at(8).toISOString() }],
        }),
      ),
    );
  }

  /** The export minus when it was made, and the settings that belong to the device (a restore keeps the device's own). */
  const comparable = (s) => ({
    ...s,
    exportedAt: null,
    settings: { ...s.settings, sync: null, speech: null },
    settingsUpdatedAt: { ...s.settingsUpdatedAt, sync: null, speech: null },
  });

  it('restores every kind of data exactly', async () => {
    mockDb = createNodeDatabase();
    await fillEverything();
    const first = await backup.createUserDataSnapshot();

    // Nothing is empty: the test covers every part of a backup.
    for (const key of [
      'leitner',
      'srsCards',
      'reviewLog',
      'customSentences',
      'customLists',
      'kanjiNotes',
      'wordNotes',
      'breakdownHistory',
      'myWords',
      'wordStates',
      'minedSentences',
      'dailyResults',
      'lessonNotes',
      'practiceLog',
      'tombstones',
    ]) {
      expect([key, first[key].length > 0]).toEqual([key, true]);
    }
    expect(Object.keys(first.settingsUpdatedAt).sort()).toEqual(expect.arrayContaining(['flashcards', 'sync', 'ui', 'writing']));
    expect(first.srsCards.filter((c) => c.kind === 'wordprod')).toHaveLength(1);
    expect(first.reviewLog.filter((r) => r.mode === 'produce')).toHaveLength(2);
    expect(first.lessonNotes.map((n) => [n.kind, n.text, n.example])).toEqual([
      ['word', 'がくせい [学生]', 'わたしは がくせいです。'],
      ['line', '学生[がくせい]です。', null],
    ]);

    mockDb = createNodeDatabase();
    const result = await backup.importUserDataFromJson(JSON.stringify(first));
    expect(result.unknownLiterals).toEqual([]);
    expect(result.unknownWords).toBe(0);
    expect(result.practiceLog).toBe(6);
    const second = await backup.createUserDataSnapshot();
    expect(comparable(second)).toEqual(comparable(first));

    // And once more through the JSON text, as the file on the phone.
    mockDb = createNodeDatabase();
    await backup.importUserDataFromJson(JSON.stringify(second, null, 2));
    expect(comparable(await backup.createUserDataSnapshot())).toEqual(comparable(first));
  });

  it('keeps the schedule: due cards and kanji are the same after a restore', async () => {
    mockDb = createNodeDatabase();
    await fillEverything();
    const before = {
      cards: await flashcards.getFlashcardQueue(await flashcards.getFlashcardSettings(), at(10)),
      writing: await mockDb.getAllAsync('SELECT kanji_id, box, due_date, stability FROM writing_progress ORDER BY kanji_id'),
    };
    const snapshot = await backup.createUserDataSnapshot();
    mockDb = createNodeDatabase();
    await backup.importUserDataFromJson(JSON.stringify(snapshot));
    const cards = await flashcards.getFlashcardQueue(await flashcards.getFlashcardSettings(), at(10));
    expect(cards.due.map((c) => [c.kind, c.refId])).toEqual(before.cards.due.map((c) => [c.kind, c.refId]));
    expect(await mockDb.getAllAsync('SELECT kanji_id, box, due_date, stability FROM writing_progress ORDER BY kanji_id')).toEqual(
      before.writing,
    );
  });

  it("keeps this device's own settings, and the ui area as the file has it, with the reminder's date apart", async () => {
    const deviceState = require('../deviceState');
    mockDb = createNodeDatabase();
    await fillEverything();
    await settings.writeSettingObject('speech', { voice: 'phone-voice' });
    const file = await backup.createUserDataSnapshot();

    mockDb = createNodeDatabase();
    await settings.writeSettingObject('speech', { voice: 'ipad-voice' });
    await settings.writeSettingObject('sync', { enabled: false });
    const local = await backup.createUserDataSnapshot();
    await backup.importUserDataFromJson(JSON.stringify(file));
    const after = await backup.createUserDataSnapshot();
    expect(after.settings.speech).toEqual({ voice: 'ipad-voice' });
    expect(after.settings.sync).toEqual({ enabled: false });
    expect(after.settingsUpdatedAt.sync).toBe(local.settingsUpdatedAt.sync);
    // The reminder's date is the device's, not a change of the ui area (whose newer copy a sync would keep).
    expect(after.settings.ui).toEqual(file.settings.ui);
    expect(after.settingsUpdatedAt.ui).toBe(file.settingsUpdatedAt.ui);
    expect(await deviceState.getLastBackupAt()).toBe(file.exportedAt);
  });

  it('a restored list word joins My words, unless the learner took it out', async () => {
    mockDb = createNodeDatabase();
    const [student] = await searchWords('学生');
    const [platform] = await searchWords('番線');
    const [toilet] = await searchWords('トイレ');
    // A backup from before list words joined My words: two words only in a list, one taken out of My words on purpose.
    const file = {
      format: 'kanjiapp-backup',
      version: 16,
      exportedAt: at(5).toISOString(),
      leitner: [],
      srsCards: [],
      customSentences: [],
      customLists: [{ name: 'Lesson 1', createdAt: at(1).toISOString(), kanji: [], words: [student.id, platform.id, toilet.id], wordsAddedAt: [at(1), at(2), at(2)].map((d) => d.toISOString()) }],
      tombstones: [{ entity: 'myWord', key: String(toilet.id), deletedAt: at(3).toISOString() }],
    };
    await backup.importUserDataFromJson(JSON.stringify(file));
    const mine = (await backup.createUserDataSnapshot()).myWords;
    expect(mine).toEqual([
      { wordId: student.id, addedAt: at(1).toISOString() },
      { wordId: platform.id, addedAt: at(2).toISOString() },
    ]);
  });
});
