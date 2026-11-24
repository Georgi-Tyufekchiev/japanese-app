/**
 * Two devices (phone and iPad) as two databases: each changes its own data, they sync, and both must end
 * up the same, with every review counted and nothing deleted coming back.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('sync between two devices', () => {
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
  const today = require('../today');
  const settings = require('../settings');
  // Every sync below is stored both ways, only what changed and the full rewrite, and must end the same either way
  // (__testSupport__/syncPaths.js); the result is the diff's.
  const { checkedMergeAndApply } = require('../__testSupport__/syncPaths');
  const mergeAndApply = (remote, options) =>
    checkedMergeAndApply(
      () => mockDb,
      (db) => {
        mockDb = db;
      },
      remote,
      options,
    );
  const { mergeSnapshots } = require('../syncMerge');
  const { parseBackupSnapshot } = require('../backupFormat');
  const { lessonNoteKey } = require('../../../utils/lessonNotes');

  const at = (day, hour = 12) => new Date(2026, 9, day, hour);
  const id = (literal) => literal.codePointAt(0);
  /** Everything both devices must agree on (exportedAt and device-local settings aside). */
  const shared = (s) => ({
    ...s,
    exportedAt: null,
    settings: { ...s.settings, speech: null },
    settingsUpdatedAt: { ...s.settingsUpdatedAt, speech: null },
  });

  let phone;
  let ipad;
  const on = async (device, work) => {
    mockDb = device;
    return work();
  };

  beforeEach(async () => {
    phone = createNodeDatabase();
    ipad = createNodeDatabase();
    // A shared start, as after a first sync.
    const start = await on(phone, async () => {
      await writing.recordWritingReview(id('日'), true, { now: at(1).toISOString() });
      await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(1) });
      const [platform] = await searchWords('番線');
      await myWords.addMyWords([platform.id], at(1));
      await flashcards.recordFlashcardReview('word', platform.id, 'good', { now: at(1) });
      const list = await queries.createCustomList('Lesson 1');
      await queries.setKanjiInList(list, id('学'), true);
      await queries.createCustomList('Old list');
      await settings.writeSettingObject('speech', { voice: 'phone-voice' });
      return backup.createUserDataSnapshot();
    });
    await on(ipad, async () => {
      await backup.importUserDataFromJson(JSON.stringify(start));
      await settings.writeSettingObject('speech', { voice: 'ipad-voice' });
    });
  });

  it('converges: both devices end up with the same data, whichever merges first', async () => {
    // Apart: each device does its own thing.
    await on(phone, async () => {
      await writing.recordWritingReview(id('日'), true, { now: at(4).toISOString() });
      const [platform] = await searchWords('番線');
      await myWords.removeMyWord(platform.id);
      const lists = await queries.getCustomLists();
      await queries.deleteCustomList(lists.find((l) => l.name === 'Old list').id);
      await queries.saveKanjiNote(id('日'), 'sun / day');
      await savedLines.saveLine(
        { text: '日が昇る。', translation: 'The sun rises.', card: null, wordId: null, sourceKind: 'youtube', sourceRef: 'IxcAKhB3_HI', sourceTitle: 'A', startMs: 1000, endMs: 2000 },
        at(4),
      );
    });
    await on(ipad, async () => {
      await writing.recordWritingReview(id('日'), false, { now: at(3).toISOString() });
      await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(2) });
      const lists = await queries.getCustomLists();
      await queries.setKanjiInList(lists.find((l) => l.name === 'Lesson 1').id, id('生'), true);
      const [student] = await searchWords('学生');
      await wordStates.setWordKnown(student.id, true);
      await writing.setLeitnerStatus(id('月'), 5); // "I know this kanji"
    });

    // Sync: the phone sends its snapshot, the iPad merges and sends the result back.
    const phoneSnapshot = await on(phone, () => backup.createUserDataSnapshot());
    const merged = await on(ipad, () => mergeAndApply(phoneSnapshot));
    await on(phone, () => mergeAndApply(merged));

    const phoneAfter = await on(phone, () => backup.createUserDataSnapshot());
    const ipadAfter = await on(ipad, () => backup.createUserDataSnapshot());
    expect(shared(phoneAfter)).toEqual(shared(ipadAfter));

    // Every review of both devices, once each.
    const writingReviews = phoneAfter.reviewLog.filter((r) => r.mode === 'writing' && r.literal === '日');
    expect(writingReviews.map((r) => r.reviewedAt)).toEqual([at(1), at(3), at(4)].map((d) => d.toISOString()));
    // 日's writing memory comes from all three reviews; 月's box was set by hand and stays.
    const sun = phoneAfter.leitner.find((r) => r.literal === '日');
    expect(sun.memory.reps).toBe(3);
    expect(phoneAfter.leitner.find((r) => r.literal === '月').box).toBe(5);
    // The kanji card has both devices' reviews, and the writing failure on day 3 came after its last
    // review (day 2): due again by day 4 at the latest.
    const sunCard = phoneAfter.srsCards.find((c) => c.literal === '日');
    expect(sunCard.repetition).toBe(2);
    expect(sunCard.dueDate <= '2026-10-04').toBe(true);

    // Deletions stay deleted; additions from both sides are kept.
    expect(phoneAfter.myWords).toEqual([]);
    expect(phoneAfter.srsCards.some((c) => c.kind === 'word')).toBe(false);
    expect(phoneAfter.customLists.map((l) => l.name)).toEqual(['Lesson 1']);
    expect(phoneAfter.customLists[0].kanji).toEqual(['学', '生']);
    expect(phoneAfter.kanjiNotes.map((n) => n.note)).toEqual(['sun / day']);
    expect(phoneAfter.wordStates.map((s) => s.state)).toEqual(['known']);
    expect(ipadAfter.minedSentences.map((l) => l.text)).toEqual(['日が昇る。']);
    // The voice belongs to each device.
    expect(phoneAfter.settings.speech).toEqual({ voice: 'phone-voice' });
    expect(ipadAfter.settings.speech).toEqual({ voice: 'ipad-voice' });
  });

  it('keeps daily game results from both devices: a finished game wins over an open one, the first finish wins', async () => {
    const play = { day: '2026-10-03', level: 4, solved: true, score: 20, result: '{"found":20}', finished: true };
    await on(phone, async () => {
      await daily.saveDailyResult({ ...play, game: 'hive', solved: false, score: 3, result: '{"found":3}', finished: false }, at(3, 8));
      await daily.saveDailyResult({ ...play, game: 'wado', result: '{"answer":"phone"}' }, at(3, 9));
    });
    await on(ipad, async () => {
      await daily.saveDailyResult({ ...play, game: 'hive' }, at(3, 10));
      await daily.saveDailyResult({ ...play, game: 'wado', result: '{"answer":"ipad"}' }, at(3, 11));
      await daily.saveDailyResult({ ...play, game: 'chinto', level: 5 }, at(4, 10));
    });

    const phoneSnapshot = await on(phone, () => backup.createUserDataSnapshot());
    const merged = await on(ipad, () => mergeAndApply(phoneSnapshot));
    await on(phone, () => mergeAndApply(merged));

    const phoneAfter = await on(phone, () => backup.createUserDataSnapshot());
    const ipadAfter = await on(ipad, () => backup.createUserDataSnapshot());
    expect(shared(phoneAfter)).toEqual(shared(ipadAfter));
    const rows = phoneAfter.dailyResults.map((r) => [r.game, r.level, r.solved, r.result]);
    expect(rows).toEqual([
      ['chinto', 5, true, '{"found":20}'],
      ['hive', 4, true, '{"found":20}'],
      ['wado', 4, true, '{"answer":"phone"}'],
    ]);
  });

  it('merges practice answers from both devices: every answer once, and a practice-only day counts on both', async () => {
    const [student] = await on(phone, () => searchWords('学生'));
    const reading = { format: 'reading', wordId: student.id, correct: false };
    await on(phone, async () => {
      await practiceLog.recordPracticeAnswer(reading, at(4, 9));
      await practiceLog.recordPracticeAnswer({ format: 'compounds', wordId: student.id, kanjiId: id('学'), correct: true }, at(4, 10));
    });
    // The iPad practised on a day with no review anywhere.
    await on(ipad, () => practiceLog.recordPracticeAnswer({ ...reading, format: 'listening', correct: true }, at(5, 9)));

    const phoneSnapshot = await on(phone, () => backup.createUserDataSnapshot());
    const merged = await on(ipad, () => mergeAndApply(phoneSnapshot));
    await on(phone, () => mergeAndApply(merged));

    const phoneAfter = await on(phone, () => backup.createUserDataSnapshot());
    const ipadAfter = await on(ipad, () => backup.createUserDataSnapshot());
    expect(shared(phoneAfter)).toEqual(shared(ipadAfter));
    expect(phoneAfter.practiceLog.map((p) => [p.format, p.literal, p.correct])).toEqual([
      ['reading', null, false],
      ['compounds', '学', true],
      ['listening', null, true],
    ]);
    for (const device of [phone, ipad]) {
      expect(await on(device, () => today.getStudyDays())).toEqual(['2026-10-05', '2026-10-04', '2026-10-01']);
    }
    // A second sync adds nothing.
    expect(mergeSnapshots(phoneAfter, ipadAfter).practiceLog).toEqual(phoneAfter.practiceLog);
  });

  it('merges the English -> Japanese reviews from both devices without touching its reading card', async () => {
    const [student] = await on(phone, () => searchWords('学生'));
    await on(phone, async () => {
      await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(2) });
      await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(3), produce: true });
    });
    await on(ipad, () => flashcards.recordFlashcardReview('word', student.id, 'easy', { now: at(5), produce: true }));

    const phoneSnapshot = await on(phone, () => backup.createUserDataSnapshot());
    const merged = await on(ipad, () => mergeAndApply(phoneSnapshot));
    await on(phone, () => mergeAndApply(merged));

    for (const device of [phone, ipad]) {
      const after = await on(device, () => backup.createUserDataSnapshot());
      const mine = after.srsCards.filter((c) => c.wordId === student.id);
      expect(mine.map((c) => [c.kind, c.repetition])).toEqual([
        ['word', 1],
        ['wordprod', 2],
      ]);
      expect(after.reviewLog.filter((r) => r.wordId === student.id).map((r) => r.mode)).toEqual(['flashcard', 'produce', 'produce']);
    }
  });

  it('merges lesson notes from both devices: the newer of each note, a note taken away stays away', async () => {
    const note = (kind, position, text, day, extra = {}) => ({
      preset: 'mnn1', lesson: 2, key: lessonNoteKey(kind, text), kind, position, wordId: null, text, example: null, updatedAt: at(day).toISOString(), ...extra,
    });
    const [platform] = await on(phone, () => searchWords('番線'));
    const file = (lessonNotes, tombstones = []) =>
      parseBackupSnapshot(
        JSON.stringify({ format: 'kanjiapp-backup', version: 15, exportedAt: at(9).toISOString(), leitner: [], srsCards: [], customSentences: [], customLists: [], lessonNotes, tombstones }),
      );
    const word = note('word', 1, 'ばんせん [番線]', 3, { wordId: platform.id, example: 'いちばんせんです。' });
    const kept = note('line', 1, '一番線[いちばんせん]です。', 3);
    const dropped = note('line', 2, '二番線[にばんせん]です。', 3);
    await on(phone, () => mergeAndApply(file([word, kept, dropped])));
    // The iPad gets a newer copy of the word's note, and a file that takes a line away.
    await on(ipad, () =>
      mergeAndApply(
        file([{ ...word, example: 'ここは いちばんせんです。', updatedAt: at(5).toISOString() }], [
          { entity: 'lessonNote', key: ['mnn1', 2, dropped.key].join(' '), deletedAt: at(4).toISOString() },
        ]),
      ),
    );

    const phoneSnapshot = await on(phone, () => backup.createUserDataSnapshot());
    const merged = await on(ipad, () => mergeAndApply(phoneSnapshot));
    await on(phone, () => mergeAndApply(merged));
    const phoneAfter = await on(phone, () => backup.createUserDataSnapshot());
    const ipadAfter = await on(ipad, () => backup.createUserDataSnapshot());
    expect(shared(phoneAfter)).toEqual(shared(ipadAfter));
    expect(phoneAfter.lessonNotes.map((n) => [n.kind, n.text, n.example])).toEqual([
      ['word', 'ばんせん [番線]', 'ここは いちばんせんです。'],
      ['line', '一番線[いちばんせん]です。', null],
    ]);
    // Either order gives the same, and merging the same again changes nothing.
    expect(mergeSnapshots(phoneSnapshot, ipadAfter).lessonNotes).toEqual(mergeSnapshots(ipadAfter, phoneSnapshot).lessonNotes);
    expect(mergeSnapshots(phoneAfter, phoneAfter).lessonNotes).toEqual(mergeSnapshots(phoneAfter, ipadAfter).lessonNotes);
    // Notes are not saved lines.
    expect(phoneAfter.minedSentences).toEqual([]);
  });

  it('gives the same result in either direction, and a second sync changes nothing', async () => {
    await on(phone, () => writing.recordWritingReview(id('火'), true, { now: at(5).toISOString() }));
    await on(ipad, () => writing.recordWritingReview(id('水'), true, { now: at(6).toISOString() }));
    const a = await on(phone, () => backup.createUserDataSnapshot());
    const b = await on(ipad, () => backup.createUserDataSnapshot());
    expect(shared(mergeSnapshots(a, b))).toEqual(shared({ ...mergeSnapshots(b, a), settings: mergeSnapshots(a, b).settings }));

    const merged = await on(ipad, () => mergeAndApply(a));
    await on(phone, () => mergeAndApply(merged));
    const once = await on(phone, () => backup.createUserDataSnapshot());
    await on(phone, () => mergeAndApply(merged));
    const twice = await on(phone, () => backup.createUserDataSnapshot());
    expect(shared(twice)).toEqual(shared(once));
    expect(once.leitner.map((r) => r.literal).sort()).toEqual(['日', '水', '火'].sort());
  });

  it('a sync that brings nothing new writes nothing and saves no safety copy', async () => {
    await on(ipad, () => writing.recordWritingReview(id('水'), true, { now: at(6).toISOString() }));
    const a = await on(phone, () => backup.createUserDataSnapshot());
    let copies = 0;
    const beforeApply = async () => {
      copies += 1;
    };
    // The phone has nothing the iPad lacks: the iPad writes nothing, and replies with the merge.
    const merged = await on(ipad, () => mergeAndApply(a, { beforeApply }));
    expect(copies).toBe(0);
    // The phone lacks the iPad's review: it saves a copy and applies.
    await on(phone, () => mergeAndApply(merged, { beforeApply }));
    expect(copies).toBe(1);
    const phoneNow = await on(phone, () => backup.createUserDataSnapshot());
    let writes = 0;
    mockDb = { ...ipad, runAsync: (...args) => ((writes += 1), ipad.runAsync(...args)), execAsync: (...args) => ((writes += 1), ipad.execAsync(...args)) };
    const reply = await mergeAndApply(phoneNow, { beforeApply });
    mockDb = ipad;
    expect(writes).toBe(0);
    expect(copies).toBe(1);
    expect(phoneNow.reviewLog.some((r) => r.literal === '水')).toBe(true);
    // The reply is still the merged data, for the side that asked.
    expect(shared(reply)).toEqual(shared(mergeSnapshots(phoneNow, phoneNow)));
  });

  it('a saved line deleted on one device stays deleted on both', async () => {
    const line = { text: '月が出た。', translation: '', card: null, wordId: null, sourceKind: 'youtube', sourceRef: 'IxcAKhB3_HI', sourceTitle: '', startMs: 0, endMs: 900 };
    const saved = await on(phone, () => savedLines.saveLine(line, at(2)));
    const withLine = await on(phone, () => backup.createUserDataSnapshot());
    await on(ipad, () => mergeAndApply(withLine));
    await on(ipad, () => savedLines.deleteSavedLine(saved.key));
    const phoneSnapshot = await on(phone, () => backup.createUserDataSnapshot());
    const merged = await on(ipad, () => mergeAndApply(phoneSnapshot));
    await on(phone, () => mergeAndApply(merged));
    expect(await on(phone, () => savedLines.getSavedLines())).toEqual([]);
    expect(await on(ipad, () => savedLines.getSavedLines())).toEqual([]);
  });

  it('keeps a saved line on a word only the other dictionary has, with its word, both ways', async () => {
    const line = { text: '星が見えた。', translation: '', card: null, wordId: null, sourceKind: 'youtube', sourceRef: 'IxcAKhB3_HI', sourceTitle: '', startMs: 0, endMs: 900 };
    await on(phone, () => savedLines.saveLine(line, at(2)));
    const fromNewerDictionary = await on(phone, () => backup.createUserDataSnapshot());
    // A word id this dictionary doesn't have (a newer build on the other side).
    fromNewerDictionary.minedSentences[0].wordId = 9999999901;
    const merged = await on(ipad, () => mergeAndApply(fromNewerDictionary));
    expect(merged.minedSentences[0].wordId).toBe(9999999901);
    const back = await on(phone, () => mergeSnapshots(fromNewerDictionary, merged));
    expect(back.minedSentences[0].wordId).toBe(9999999901);
  });

  it('keeps a change made on this device while a sync is being applied', async () => {
    // Something new from the phone, so the iPad applies (a sync bringing nothing new writes nothing).
    await on(phone, () => writing.recordWritingReview(id('火'), true, { now: at(5).toISOString() }));
    const phoneSnapshot = await on(phone, () => backup.createUserDataSnapshot());
    // The note is written while the import reads the dictionary's word ids, before its transaction begins.
    let written = false;
    mockDb = {
      ...ipad,
      getAllAsync: async (sql, ...params) => {
        if (!written && sql.includes('id FROM words')) {
          written = true;
          await queries.saveKanjiNote(id('月'), 'moon');
        }
        return ipad.getAllAsync(sql, ...params);
      },
    };
    // Not both ways: the change comes from the hook above, which only this database has (syncDiff.integration.test.js
    // runs this case both ways).
    await require('../syncApply').mergeAndApply(phoneSnapshot);
    expect(written).toBe(true);
    mockDb = ipad;
    const after = await backup.createUserDataSnapshot();
    expect(after.kanjiNotes.map((n) => n.note)).toContain('moon');
  });

  it('keeps a list deleted on one device if the other added to it afterwards, with only what came after', async () => {
    const lessonOn = async () => (await queries.getCustomLists()).find((l) => l.name === 'Lesson 1').id;
    await on(phone, async () => queries.deleteCustomList(await lessonOn()));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await on(ipad, async () => queries.setKanjiInList(await lessonOn(), id('生'), true));
    const phoneSnapshot = await on(phone, () => backup.createUserDataSnapshot());
    const merged = await on(ipad, () => mergeAndApply(phoneSnapshot));
    // 学 was in the list the phone deleted: only what the iPad added since stays.
    expect(merged.customLists.find((l) => l.name === 'Lesson 1').kanji).toEqual(['生']);
  });

  it('keeps the memory of a card or kanji whose review history is incomplete', async () => {
    // As after restoring an old backup without its review log: the card has had more reviews than are logged.
    await on(ipad, () => mockDb.runAsync("UPDATE srs_cards SET repetition = 9, stability = 80, due_date = '2027-01-01' WHERE kind = 'kanji'"));
    await on(ipad, () => mockDb.runAsync('UPDATE writing_progress SET reps = 9, stability = 70 WHERE kanji_id = ?', id('日')));
    const phoneSnapshot = await on(phone, () => backup.createUserDataSnapshot());
    await on(ipad, () => mergeAndApply(phoneSnapshot));
    const card = await on(ipad, () => mockDb.getFirstAsync("SELECT stability, due_date FROM srs_cards WHERE kind = 'kanji'"));
    expect(card).toEqual({ stability: 80, due_date: '2027-01-01' });
  });

  it('adds back what was deleted and then added again on the other device', async () => {
    const [platform] = await on(phone, () => searchWords('番線'));
    await on(phone, () => myWords.removeMyWord(platform.id));
    // Later, the iPad adds it again (after the phone's deletion).
    await new Promise((resolve) => setTimeout(resolve, 5));
    await on(ipad, async () => {
      await myWords.removeMyWord(platform.id);
      await myWords.addMyWords([platform.id], new Date());
    });
    const phoneSnapshot = await on(phone, () => backup.createUserDataSnapshot());
    const merged = await on(ipad, () => mergeAndApply(phoneSnapshot));
    expect(merged.myWords.map((w) => w.wordId)).toEqual([platform.id]);
  });

  /** A full round: the phone sends, the iPad merges and sends back; both must agree. Returns the phone's data. */
  const syncRound = async () => {
    const phoneSnapshot = await on(phone, () => backup.createUserDataSnapshot());
    const merged = await on(ipad, () => mergeAndApply(phoneSnapshot));
    await on(phone, () => mergeAndApply(merged));
    const phoneAfter = await on(phone, () => backup.createUserDataSnapshot());
    const ipadAfter = await on(ipad, () => backup.createUserDataSnapshot());
    // In the merge's order: a side that got nothing new keeps its rows as they were (reviews at the same moment).
    const sorted = (x) => shared(mergeSnapshots(x, x));
    expect(sorted(ipadAfter)).toEqual(sorted(phoneAfter));
    return phoneAfter;
  };
  // By name, as the Lists page shows them: each device keeps its own list ids, so a snapshot's rows (by id) differ.
  const listsOf = (s) =>
    [...s.customLists].sort((a, b) => a.name.localeCompare(b.name)).map((l) => [l.name, l.kanji]);
  const pause = () => new Promise((resolve) => setTimeout(resolve, 5));
  const listId = async (name) => (await queries.getCustomLists()).find((l) => l.name === name).id;

  it('keeps a list renamed only in case, or renamed away and back, on both devices', async () => {
    await on(phone, async () => queries.renameCustomList(await listId('Lesson 1'), 'LESSON 1'));
    expect(listsOf(await syncRound())).toEqual([['LESSON 1', ['学']], ['Old list', []]]);
    await pause();
    await on(phone, async () => queries.renameCustomList(await listId('LESSON 1'), 'Unit 1'));
    await pause();
    await on(phone, async () => queries.renameCustomList(await listId('Unit 1'), 'Lesson 1'));
    expect(listsOf(await syncRound())).toEqual([['Lesson 1', ['学']], ['Old list', []]]);
    // A second round changes nothing.
    expect(listsOf(await syncRound())).toEqual([['Lesson 1', ['学']], ['Old list', []]]);
  });

  it('keeps a list renamed to a name deleted before, and a renamed list the other device still has by its old name', async () => {
    await on(phone, async () => {
      await queries.deleteCustomList(await listId('Old list'));
      await pause();
      await queries.renameCustomList(await listId('Lesson 1'), 'Old list');
    });
    expect(listsOf(await syncRound())).toEqual([['Old list', ['学']]]);
  });

  it('a list made again under a deleted name does not bring back the old one\'s items', async () => {
    await on(phone, async () => {
      await queries.deleteCustomList(await listId('Lesson 1'));
      await pause();
      await queries.setKanjiInList(await queries.createCustomList('Lesson 1'), id('火'), true);
    });
    expect(listsOf(await syncRound())).toEqual([['Lesson 1', ['火']], ['Old list', []]]);
  });

  it('list words from a merged file join My words, except one the learner took out', async () => {
    const [student] = await on(phone, () => searchWords('学生'));
    const [platform] = await on(phone, () => searchWords('番線'));
    await on(phone, () => myWords.removeMyWord(platform.id));
    const file = parseBackupSnapshot(
      JSON.stringify({
        format: 'kanjiapp-backup',
        version: 16,
        exportedAt: at(9).toISOString(),
        leitner: [],
        srsCards: [],
        customSentences: [],
        customLists: [{ name: 'From the PC', createdAt: at(5).toISOString(), kanji: [], words: [student.id, platform.id], wordsAddedAt: [at(5).toISOString(), at(5).toISOString()] }],
      }),
    );
    const merged = await on(phone, () => mergeAndApply(file));
    expect(merged.myWords.map((w) => w.wordId)).toEqual([student.id]);
    expect(merged.myWords[0].addedAt).toBe(at(5).toISOString());
  });

  it("a backup's date stays on its device and never makes the ui settings newer", async () => {
    const deviceState = require('../deviceState');
    await on(ipad, () => settings.updateUiSettings({ politeVerbs: false }));
    // The iPad's own date: the restore it started from.
    const ipadBackupAt = await on(ipad, () => deviceState.getLastBackupAt());
    await pause();
    const now = new Date().toISOString();
    await on(phone, () => deviceState.setLastBackupAt(now));
    const after = await syncRound();
    expect(after.settings.ui.politeVerbs).toBe(false);
    expect(after.settings.ui).not.toHaveProperty('lastBackupAt');
    expect(await on(phone, () => deviceState.getLastBackupAt())).toBe(now);
    expect(await on(ipad, () => deviceState.getLastBackupAt())).toBe(ipadBackupAt);
  });

  it("reads an older install's backup date from the ui settings once", async () => {
    const deviceState = require('../deviceState');
    await on(phone, async () => {
      await settings.writeSettingObject('ui', { lastBackupAt: '2026-10-02T09:00:00.000Z', politeVerbs: false });
      expect(await deviceState.getLastBackupAt()).toBe('2026-10-02T09:00:00.000Z');
      // The ui area written again drops it; the device keeps its date.
      await settings.updateUiSettings({ politeVerbs: true });
      expect(await settings.readSettingObject('ui')).not.toHaveProperty('lastBackupAt');
      expect(await deviceState.getLastBackupAt()).toBe('2026-10-02T09:00:00.000Z');
    });
  });

  describe('writing changes made by hand', () => {
    const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString();
    const progress = (literal) =>
      mockDb.getFirstAsync(
        'SELECT box, stability, difficulty, reps, lapses, due_date FROM writing_progress WHERE kanji_id = ?',
        id(literal),
      );
    /** Both directions, as services/sync.ts does: the phone merges the iPad's data, the iPad applies the result. */
    const sync = async () => {
      const remote = await on(ipad, () => backup.createUserDataSnapshot());
      const merged = await on(phone, () => mergeAndApply(remote));
      await on(ipad, () => mergeAndApply(merged));
    };

    it('a box given by hand, then a review, is the same after a sync', async () => {
      const before = await on(phone, async () => {
        await writing.setLeitnerStatus(id('学'), 5); // "I know this kanji"
        await writing.recordWritingReview(id('学'), true, { now: inDays(90) });
        return progress('学');
      });
      expect(before.box).toBe(5);
      await sync();
      expect(await on(phone, () => progress('学'))).toEqual(before);
      expect(await on(ipad, () => progress('学'))).toEqual(before);
    });

    it('replays a review on the other device from the box given by hand', async () => {
      await on(phone, () => writing.setLeitnerStatus(id('学'), 5));
      await on(ipad, () => writing.recordWritingReview(id('学'), true, { now: inDays(90) }));
      await sync();
      const after = await on(phone, () => progress('学'));
      expect(after.box).toBe(5);
      expect(after.reps).toBe(1);
      expect(after.stability).toBeGreaterThan(90);
      expect(await on(ipad, () => progress('学'))).toEqual(after);
    });

    it('a kanji sent back to New starts again, also after a sync', async () => {
      const before = await on(phone, async () => {
        for (const day of [-40, -30, -20, -10]) await writing.recordWritingReview(id('日'), false, { now: inDays(day) });
        expect((await queries.getTroubleKanji()).map((k) => k.literal)).toContain('日');
        await writing.setLeitnerStatus(id('日'), null);
        await writing.recordWritingReview(id('日'), true, { now: inDays(1) });
        return progress('日');
      });
      expect(before.reps).toBe(1);
      await sync();
      expect(await on(phone, () => progress('日'))).toEqual(before);
      expect(await on(ipad, () => progress('日'))).toEqual(before);
      // Its misses from before the reset don't make it tricky.
      expect((await on(ipad, () => queries.getTroubleKanji())).map((k) => k.literal)).not.toContain('日');
    });

    it('a kanji sent back to New and started again today is one of today\'s new kanji', async () => {
      await on(phone, async () => {
        await writing.recordWritingReview(id('日'), false, { now: inDays(-10) });
        await writing.setLeitnerStatus(id('日'), null);
        await writing.recordWritingReview(id('日'), true, { now: new Date(Date.now() + 1000).toISOString() });
        expect((await writing.getWritingQueue({ kind: 'all' }, 10)).newToday).toBe(1);
      });
    });

    it('recomputing with new parameters keeps the box given by hand', async () => {
      await on(phone, async () => {
        await writing.setLeitnerStatus(id('学'), 5);
        await writing.recordWritingReview(id('学'), true, { now: inDays(90) });
        const before = await progress('学');
        await writing.rebuildWritingMemory({ recompute: true });
        expect(await progress('学')).toEqual(before);
      });
    });
  });
});
