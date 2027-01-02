/**
 * Runs the real query and backup code against the built assets/dict.db, using Node's built-in SQLite
 * behind a minimal stand-in for expo-sqlite's async API. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('@/services/db', () => ({
  ...jest.requireActual('../queries'),
  ...jest.requireActual('../settings'),
  ...jest.requireActual('../today'),
  ...jest.requireActual('../journey'),
  ...jest.requireActual('../writing'),
}));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('queries against the built dictionary', () => {
  const fsrs = require('../../srs/fsrs');
  const queries = require('../queries');
  // The Words tab's search (one spelling per entry), as the phone and Onigi Reader search.
  const searchWords = (text) =>
    require('../words').searchWordsInGroup(text, require('../../../types/words').NO_WORD_FILTERS, 50);
  const backup = require('../backup');
  const writing = require('../writing');
  const drills = require('../drills');
  const flashcards = require('../flashcards');
  const today = require('../today');
  const myWords = require('../myWords');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('searches by kanji, kana, romaji and English', async () => {
    expect((await queries.searchKanji('学校')).map((k) => k.literal)).toEqual(expect.arrayContaining(['学', '校']));
    expect((await queries.searchKanji('せい')).slice(0, 5).map((k) => k.literal)).toContain('生');
    expect((await queries.searchKanji('sei')).slice(0, 5).map((k) => k.literal)).toContain('生');
    expect((await queries.searchKanji('water')).slice(0, 5).map((k) => k.literal)).toContain('水');
    expect(await queries.searchKanji('!!!')).toEqual([]);
  });

  it('finds less common words in search only, after common ones', async () => {
    const [platform] = await searchWords('番線');
    expect(platform).toMatchObject({ word: '番線', reading: 'ばんせん', common: false, jlpt: null });
    expect((await searchWords('番')).findIndex((w) => !w.common)).toBeGreaterThan(0);
    const kanjiPage = await queries.getWordsForKanji('線'.codePointAt(0), 200);
    expect(kanjiPage.every((w) => w.common)).toBe(true);
  });

  describe('example words of a kanji', () => {
    const { pickExampleWord } = require('../../../utils/reviewPrompt');
    const { cardWords } = require('../../../utils/exampleWords');
    const { groupWordsByReading } = require('../../../utils/readingGroups');
    const wordsOf = async (literal, perReading) => queries.getWordsForKanji(literal.codePointAt(0), perReading);

    it('keeps the basic word of each reading, not only the newspaper compounds', async () => {
      const expected = { 行: ['行く', 'い.く'], 会: ['会う', 'あ.う'], 見: ['見る', 'み.る'], 書: ['書く', 'か.く'], 分: ['分かる', 'わ.かる'] };
      for (const [literal, [word, reading]] of Object.entries(expected)) {
        const words = await wordsOf(literal);
        expect(words).toEqual(expect.arrayContaining([expect.objectContaining({ word, kanjiReading: reading })]));
      }
    });

    it('binds a kanji to the reading the word needs (matchReading, docs/example-words.md 3)', async () => {
      const binding = async (word, literal) =>
        (
          await mockDb.getFirstAsync(
            'SELECT wk.kanji_reading AS r FROM word_kanji wk JOIN words w ON w.id = wk.word_id WHERE w.word = ? AND wk.kanji_id = ? ORDER BY w.common DESC, w.id',
            word,
            literal.codePointAt(0),
          )
        )?.r;
      expect(await binding('出来る', '来')).toBe('き');
      expect(await binding('分かり', '分')).toBe('わ.かる');
      expect(await binding('出かける', '出')).toBe('で.る');
      expect(await binding('下さい', '下')).toBe('くだ.さる');
      expect(await binding('場合', '合')).toBe('-あい');
    });

    it('cues and leads the card back with an everyday word', async () => {
      const cues = {};
      for (const literal of ['行', '会', '見', '書', '朝', '犬', '魚']) {
        const details = await queries.getKanjiDetails(literal);
        cues[literal] = [pickExampleWord(details.words, literal)?.word, cardWords(details.words, literal, 3).map((w) => w.word)];
      }
      expect(cues['行'][0]).toBe('行く');
      expect(cues['会'][0]).toBe('会う');
      expect(cues['見'][0]).toBe('見る');
      expect(cues['書'][0]).toBe('書く');
      expect(cues['朝'][0]).not.toBe('北朝鮮');
      expect(cues['朝'][1]).not.toContain('北朝鮮');
      for (const [cue] of Object.values(cues)) expect(cue).toBeTruthy();
    });

    it('lists one spelling per entry, usually-kana words and digit spellings last, in learn_rank order', async () => {
      for (const literal of ['天', '体', '学', '来', '月', '一']) {
        const words = await wordsOf(literal, 8);
        const entries = words.map((w) => Math.floor(w.id / 100));
        expect(new Set(entries).size).toBe(entries.length);
        const isUk = (w) => w.senses[0]?.misc.includes('uk');
        const firstUk = words.findIndex(isUk);
        if (firstUk >= 0) expect(words.slice(firstUk).some((w) => !isUk(w) && !/[0-9０-９]/.test(w.word))).toBe(false);
      }
      const day = await wordsOf('日', 8);
      const ranks = [];
      for (const w of day) ranks.push((await mockDb.getFirstAsync('SELECT learn_rank AS r FROM words WHERE id = ?', w.id)).r);
      expect(ranks).toEqual([...ranks].sort((x, y) => x - y));
    });

    it('takes at most perReading words from each reading, after ordering', async () => {
      const words = await wordsOf('生', 2);
      const perReading = new Map();
      for (const w of words) perReading.set(`${w.readingType}:${w.kanjiReading}`, (perReading.get(`${w.readingType}:${w.kanjiReading}`) ?? 0) + 1);
      expect(Math.max(...perReading.values())).toBeLessThanOrEqual(2);
      expect(words.length).toBeLessThan(60);
    });

    it("leads the cue with the learner's words but leaves the page order alone", async () => {
      const before = await queries.getKanjiDetails('朝');
      const target = before.words.find((w) => w.word === '毎朝');
      expect(target).toBeTruthy();
      await require('../wordStates').setWordKnown(target.id, true);
      const after = await queries.getKanjiDetails('朝');
      expect(after.words.map((w) => w.id)).toEqual(before.words.map((w) => w.id));
      expect(pickExampleWord(after.words, '朝')?.word).toBe('毎朝');
      expect(cardWords(after.words, '朝', 3)[0].word).toBe('毎朝');
    });

    it('folds the empty readings of 生 into one Also read line', async () => {
      const details = await queries.getKanjiDetails('生');
      const groups = groupWordsByReading(details.onyomi, details.kunyomi, details.words, 3);
      const keys = groups.map((g) => g.type + ':' + g.reading?.replace(/[.-]/g, ''));
      expect(new Set(keys).size).toBe(keys.length);
    });
  });

  it('pages kanji by JLPT level', async () => {
    const first = await queries.getKanjiByJlpt(5, 10, 0);
    const second = await queries.getKanjiByJlpt(5, 10, 10);
    expect(first).toHaveLength(10);
    expect(first.every((k) => k.jlpt === 5 && k.leitnerBox === null)).toBe(true);
    expect(first.map((k) => k.id)).not.toEqual(expect.arrayContaining(second.map((k) => k.id)));
  });

  it('loads kanji details with reading-bound words, stroke metadata and lookalikes', async () => {
    const details = await queries.getKanjiDetails('日');
    expect(details.id).toBe('日'.codePointAt(0));
    expect(details.strokePaths).toHaveLength(details.strokeCount);
    expect(details.strokeTypes).toHaveLength(details.strokeCount);
    expect(details.strokeStarts[0]).toEqual([expect.any(Number), expect.any(Number)]);
    expect(details.words).toEqual(
      expect.arrayContaining([expect.objectContaining({ word: '毎日', kanjiReading: 'ニチ', readingType: 'on' })]),
    );
    expect(details.lookalikes.map((k) => k.literal)).toContain('目');
    expect(await queries.getKanjiDetails('A')).toBeNull();
  });

  it('searches words and loads word details with furigana and sentences', async () => {
    const [school] = await searchWords('gakkou');
    expect(school.word).toBe('学校');
    expect(school.furigana).toEqual([
      { text: '学', reading: 'がっ' },
      { text: '校', reading: 'こう' },
    ]);
    expect((await searchWords('晴れ')).map((w) => w.word)).toEqual(expect.arrayContaining(['晴れ', '晴れる']));
    expect((await searchWords('school')).length).toBeGreaterThan(0);

    const details = await queries.getWordDetails(school.id);
    expect(details.kanji.map((k) => k.literal)).toEqual(['学', '校']);
    expect(details.sentences.length).toBeGreaterThan(0);
    for (const sentence of details.sentences) expect(sentence.japanese).toContain(sentence.surface);
  });

  it('tracks Leitner progress in the user database', async () => {
    const id = '日'.codePointAt(0);
    await writing.updateLeitnerBox(id, 3);
    const stats = await queries.getDashboardStats();
    expect(stats.totalKanji).toBe(stats.joyoCount + stats.jinmeiyoCount);
    expect(stats.joyoCount).toBe(2136);
    expect(stats.byLeitnerBox.find((b) => b.box === 3).count).toBe(1);
    expect(stats.newCount + stats.byLeitnerBox.reduce((sum, b) => sum + b.count, 0)).toBe(stats.totalKanji);
    expect(stats.newCount).toBe(stats.totalKanji - 1);
    // 日 is N5: the JLPT rings count it as started.
    expect(stats.byJlpt.find((l) => l.level === 5)).toMatchObject({ count: 80, started: 1 });
    expect(stats.byJlpt.find((l) => l.level === 1).started).toBe(0);
    await expect(writing.updateLeitnerBox(id, 6)).rejects.toThrow(RangeError);
    await expect(writing.updateLeitnerBox(65, 2)).rejects.toThrow(/No kanji/);
  });

  it('distinguishes New from box 1 and resets to New', async () => {
    const id = '日'.codePointAt(0);
    await writing.setLeitnerStatus(id, 1);
    expect((await queries.getKanjiDetails('日')).leitnerBox).toBe(1);
    expect((await queries.browseKanji({ jlpt: 'all', grade: 'all', box: 1 }, 10, 0)).map((k) => k.literal)).toEqual(['日']);
    await writing.setLeitnerStatus(id, null);
    expect((await queries.getKanjiDetails('日')).leitnerBox).toBeNull();
    expect(await queries.browseKanji({ jlpt: 'all', grade: 'all', box: 1 }, 10, 0)).toEqual([]);
  });

  it('combines browse and search with JLPT, grade and progress filters', async () => {
    const n5Grade1 = await queries.browseKanji({ jlpt: 5, grade: 1, box: 'all' }, 500, 0);
    expect(n5Grade1.length).toBeGreaterThan(0);
    expect(n5Grade1.every((k) => k.jlpt === 5)).toBe(true);

    const nonJlpt = await queries.browseKanji({ jlpt: 'none', grade: 9, box: 'new' }, 5, 0);
    expect(nonJlpt.every((k) => k.jlpt === null && k.leitnerBox === null)).toBe(true);

    // Unfiltered browsing starts with N5 and pages without overlap.
    const page1 = await queries.browseKanji({ jlpt: 'all', grade: 'all', box: 'all' }, 50, 0);
    const page2 = await queries.browseKanji({ jlpt: 'all', grade: 'all', box: 'all' }, 50, 50);
    expect(page1[0].jlpt).toBe(5);
    expect(new Set([...page1, ...page2].map((k) => k.id)).size).toBe(100);

    // "sei" matches many kanji; restricting to N5 keeps only N5 ones, including 生.
    const filtered = await queries.searchKanji('sei', 100, { jlpt: 5, grade: 'all', box: 'all' });
    expect(filtered.map((k) => k.literal)).toContain('生');
    expect(filtered.every((k) => k.jlpt === 5)).toBe(true);
  });

  it('includes the component tree, radical name and component kanji', async () => {
    const details = await queries.getKanjiDetails('晴');
    expect(details.radicalName).toBe('sun');
    expect(details.radicalNumber).toBe(72);
    expect(details.components).toEqual([
      expect.objectContaining({ element: '日', radical: true }),
      expect.objectContaining({ element: '青', phonetic: true }),
    ]);
    expect(details.componentKanji.map((k) => k.literal)).toEqual(expect.arrayContaining(['日', '青', '月']));
  });

  it('manages tags (custom lists) for a kanji', async () => {
    const id = '晴'.codePointAt(0);
    const listId = await queries.createCustomList(' Weather ');
    expect(await queries.createCustomList('weather')).toBe(listId); // case-insensitive reuse
    await queries.setKanjiInList(listId, id, true);
    await queries.setKanjiInList(listId, id, true); // idempotent
    expect((await queries.getListsForKanji(id)).map((l) => [l.name, l.kanjiCount])).toEqual([['Weather', 1]]);
    await queries.setKanjiInList(listId, id, false);
    expect(await queries.getListsForKanji(id)).toEqual([]);
    await expect(queries.createCustomList('  ')).rejects.toThrow(/empty/);
  });

  it('renames, lists and deletes custom lists', async () => {
    const [日, 月] = (await queries.getKanjiSummaries(['日', '月'])).map((k) => k.id);
    const listId = await queries.createCustomList('Chapter 1');
    const otherId = await queries.createCustomList('Chapter 2');
    await queries.setKanjiInList(listId, 月, true);
    await queries.setKanjiInList(listId, 日, true);
    expect((await queries.getKanjiInList(listId)).map((k) => k.literal)).toEqual(['月', '日']);

    await queries.renameCustomList(listId, ' Lesson 1 ');
    expect((await queries.getCustomList(listId))?.name).toBe('Lesson 1');
    await expect(queries.renameCustomList(listId, 'chapter 2')).rejects.toThrow(/already exists/);
    await expect(queries.renameCustomList(listId, ' ')).rejects.toThrow(/empty/);

    await queries.deleteCustomList(listId);
    expect(await queries.getCustomList(listId)).toBeNull();
    expect(await queries.getKanjiInList(listId)).toEqual([]);
    expect((await queries.getCustomLists()).map((l) => l.id)).toEqual([otherId]);
  });

  it('creates, edits and deletes custom sentences', async () => {
    const id = '生'.codePointAt(0);
    const sentenceId = await queries.saveCustomSentence({ kanjiId: id, text: ' 学生[がくせい]です ', translation: 'Student.' });
    const created = await queries.getCustomSentence(sentenceId);
    expect(created).toMatchObject({ kanjiId: id, text: '学生[がくせい]です', translation: 'Student.' });
    expect(created.updatedAt).toBe(created.createdAt);

    await queries.saveCustomSentence({ id: sentenceId, kanjiId: id, text: '先生[せんせい]です', translation: '' });
    expect((await queries.getCustomSentences(id)).map((s) => s.text)).toEqual(['先生[せんせい]です']);

    await queries.deleteCustomSentence(sentenceId);
    expect(await queries.getCustomSentences(id)).toEqual([]);
    await expect(queries.saveCustomSentence({ kanjiId: id, text: ' ', translation: '' })).rejects.toThrow(/empty/);
    await expect(queries.saveCustomSentence({ id: 999, kanjiId: id, text: 'x', translation: '' })).rejects.toThrow();
  });

  it('a delete and its tombstone land together: none of the two when the tombstone cannot be written', async () => {
    const id = '生'.codePointAt(0);
    const sentenceId = await queries.saveCustomSentence({ kanjiId: id, text: '学生[がくせい]です', translation: '' });
    const listId = await queries.createCustomList('Atomic');
    await queries.setKanjiInList(listId, id, true);
    await queries.saveKanjiNote(id, 'a note');
    const count = async (sql) => (await mockDb.getFirstAsync(sql)).n;

    // Writing a tombstone fails: the delete is rolled back with it, and a later transaction still runs.
    await mockDb.execAsync("CREATE TEMP TRIGGER no_tombstone BEFORE INSERT ON sync_tombstones BEGIN SELECT RAISE(ABORT, 'no tombstone'); END");
    await expect(queries.deleteCustomSentence(sentenceId)).rejects.toThrow(/no tombstone/);
    await expect(queries.setKanjiInList(listId, id, false)).rejects.toThrow(/no tombstone/);
    await expect(queries.saveKanjiNote(id, '')).rejects.toThrow(/no tombstone/);
    await expect(queries.renameCustomList(listId, 'Renamed')).rejects.toThrow(/no tombstone/);
    expect(await count('SELECT COUNT(*) AS n FROM custom_sentences')).toBe(1);
    expect(await count('SELECT COUNT(*) AS n FROM kanji_list_items')).toBe(1);
    expect(await count('SELECT COUNT(*) AS n FROM kanji_notes')).toBe(1);
    expect((await queries.getCustomList(listId))?.name).toBe('Atomic');
    await mockDb.execAsync('DROP TRIGGER no_tombstone');

    await queries.deleteCustomSentence(sentenceId);
    await queries.setKanjiInList(listId, id, false);
    await queries.saveKanjiNote(id, '');
    await queries.renameCustomList(listId, 'Renamed');
    expect(await count("SELECT COUNT(*) AS n FROM sync_tombstones WHERE entity IN ('sentence', 'listKanji', 'kanjiNote', 'list')")).toBe(4);
  });

  it('takes a flashcard review back: the card as it was, its log row gone', async () => {
    const id = '雨'.codePointAt(0);
    const at = (minutes) => new Date(Date.UTC(2026, 9, 1, 9, minutes));
    const card = () => mockDb.getFirstAsync("SELECT * FROM srs_cards WHERE kind = 'kanji' AND ref_id = ?", id);
    const logs = async () => (await mockDb.getAllAsync("SELECT id FROM review_log WHERE mode = 'flashcard'")).length;

    // Undoing the review that made the card removes it, with a tombstone so a sync doesn't bring it back.
    const first = await flashcards.recordFlashcardReview('kanji', id, 'good', { now: at(0) });
    expect(first.undo).toMatchObject({ kind: 'kanji', refId: id, before: null });
    await flashcards.undoFlashcardReview(first.undo);
    expect(await card()).toBeNull();
    expect(await logs()).toBe(0);
    expect(await mockDb.getFirstAsync("SELECT key FROM sync_tombstones WHERE entity = 'card'")).toEqual({ key: 'kanji:雨' });

    // Undoing a later review puts the card back exactly as it was.
    await flashcards.recordFlashcardReview('kanji', id, 'good', { now: at(1) });
    const kept = await card();
    const again = await flashcards.recordFlashcardReview('kanji', id, 'again', { now: at(2) });
    expect((await card()).lapses).toBeGreaterThanOrEqual(kept.lapses);
    await flashcards.undoFlashcardReview(again.undo);
    expect(await card()).toEqual(kept);
    expect(await logs()).toBe(1);
  });

  it("picks the example sentence with the fewest other words the learner can't read yet", async () => {
    const { getCardExample } = require('../cardExample');
    const wordStates = require('../wordStates');
    // The best line of 食べる is now a short spoken one with no other kanji word (Tatoeba, tatoeba.md 8.5), so take the
    // first common verb whose best line still has one: the rule is about lines that do.
    let taberu;
    let sentences;
    let before;
    const others = (example) =>
      example.pieces.filter((p) => p.kind === 'word' && p.match.word.id !== taberu.id && /\p{Script=Han}/u.test(p.text));
    for (const surface of ['食べる', '飲む', '読む', '買う', '作る', '使う', '待つ']) {
      taberu = (await searchWords(surface)).find((w) => w.word === surface);
      ({ sentences } = await queries.getWordDetails(taberu.id));
      before = await getCardExample(sentences, taberu.id);
      if (sentences.length > 1 && others(before).length > 0) break;
    }
    expect(sentences.length).toBeGreaterThan(1);
    expect(others(before).length).toBeGreaterThan(0);
    // Every word of the longest sentence becomes known: that one can be read now, and is chosen.
    const longest = [...sentences].sort((a, b) => b.japanese.length - a.japanese.length)[0];
    const breakdown = await require('../breakdown').breakDownText(longest.japanese);
    const ids = breakdown.pieces.flatMap((p) => (p.kind === 'word' && p.match.word.id !== taberu.id ? [p.match.word.id] : []));
    await wordStates.setWordsKnown(ids, true);
    const after = await getCardExample(sentences, taberu.id);
    // The choice ranks by unknown words first, then quality: another line with no unknown word may now tie with the
    // longest (E2, docs/example-sentences.md 5.1), so the chosen line is one with nothing left the learner can't read.
    const knowledge = await wordStates.getWordKnowledge(others(after).map((p) => p.match.word.id));
    expect(others(after).filter((p) => knowledge.get(p.match.word.id) === 'new')).toEqual([]);
    expect(await getCardExample([longest], taberu.id)).toMatchObject({ sentence: { id: longest.id } });
  });

  it('keeps lines saved from videos, and a saved word card shows its line', async () => {
    const savedLines = require('../savedLines');
    const { getCardExample } = require('../cardExample');
    const [student] = await searchWords('学生');
    const line = {
      text: '私は学生です。',
      translation: 'I am a student.',
      card: null,
      wordId: student.id,
      sourceKind: 'youtube',
      sourceRef: 'IxcAKhB3_HI',
      sourceTitle: 'Enjoy Japanese',
      startMs: 62000,
      endMs: 64000,
    };
    const first = await savedLines.saveLine(line, new Date(Date.UTC(2026, 9, 1)));
    // Saving it again updates it and keeps when it was first saved.
    const again = await savedLines.saveLine({ ...line, translation: "I'm a student." }, new Date(Date.UTC(2026, 9, 2)));
    expect(again).toMatchObject({ key: first.key, createdAt: first.createdAt, translation: "I'm a student." });
    expect(await savedLines.getSavedLines({ wordId: student.id })).toHaveLength(1);
    // The AI's English is marked; saving the line again with the video's own English clears the mark.
    await savedLines.deleteSavedLine(first.key);
    const marked = await savedLines.saveLine({ ...line, translation: 'I am a student (AI).', translationBy: 'ai:gemma4:26b' }, new Date(Date.UTC(2026, 9, 1)));
    expect(marked.translationBy).toBe('ai:gemma4:26b');
    // Another AI answer replaces an AI one.
    expect(await savedLines.saveLine({ ...line, translation: 'A student (AI).', translationBy: 'ai:other' }, new Date(Date.UTC(2026, 9, 3)))).toMatchObject({
      translation: 'A student (AI).',
      translationBy: 'ai:other',
    });
    expect(await savedLines.saveLine({ ...line, translation: "I'm a student." }, new Date(Date.UTC(2026, 9, 4)))).toMatchObject({ translationBy: null });
    // Never the other way: a person's English is not the AI's to replace.
    expect(await savedLines.saveLine({ ...line, translation: 'I am a student (AI).', translationBy: 'ai:gemma4:26b' }, new Date(Date.UTC(2026, 9, 4, 1)))).toMatchObject({
      translation: "I'm a student.",
      translationBy: null,
    });
    expect(first.created).toBe(true);
    expect(again.created).toBe(false);
    // Saved again with no English (a video with no English track): the English and who wrote it stay.
    await savedLines.deleteSavedLine(first.key);
    await savedLines.saveLine({ ...line, translation: '' }, new Date(Date.UTC(2026, 9, 1)));
    await savedLines.saveLine({ ...line, translation: 'I am a student (AI).', translationBy: 'ai:gemma4:26b' }, new Date(Date.UTC(2026, 9, 5)));
    expect(await savedLines.saveLine({ ...line, translation: '  ', translationBy: null }, new Date(Date.UTC(2026, 9, 6)))).toMatchObject({
      translation: 'I am a student (AI).',
      translationBy: 'ai:gemma4:26b',
      updatedAt: '2026-10-06T00:00:00.000Z',
      created: false,
    });
    await savedLines.saveLine({ ...line, translation: "I'm a student." }, new Date(Date.UTC(2026, 9, 7)));
    expect([...(await savedLines.getSavedLineWords()).keys()]).toEqual([student.id]);
    // A line's page reads its one word, with the same knowledge.
    expect(await savedLines.getSavedLineWord(student.id)).toEqual((await savedLines.getSavedLineWords()).get(student.id));
    expect(await savedLines.getSavedLineWord(1)).toBeNull();

    const example = await getCardExample([], student.id);
    expect(example.saved.key).toBe(first.key);
    expect(example.sentence).toMatchObject({ japanese: '私は学生です。', english: "I'm a student." });
    expect(example.pieces.some((p) => p.kind === 'word' && p.match.word.id === student.id)).toBe(true);

    await savedLines.deleteSavedLine(first.key);
    expect(await savedLines.countSavedLines()).toBe(0);
    expect(await getCardExample([], student.id)).toBeNull();
    expect(await savedLines.getSavedLine(first.key)).toBeNull();
  });

  it('keeps a line saved on its own (no word), and finds the grammar the saved lines use', async () => {
    const savedLines = require('../savedLines');
    const grammar = require('../grammar');
    const { getPattern } = require('../../../utils/grammarPatterns');
    const alone = await savedLines.saveLine({
      text: '宿題をしてから、遊びます。',
      translation: 'I’ll play after my homework.',
      card: null,
      wordId: null,
      sourceKind: 'netflix',
      sourceRef: '81651201',
      sourceTitle: 'A show · S1 E13',
      startMs: 5000,
      endMs: 7000,
    });
    expect(alone.key).toContain(':line:');
    // The keys of a video's lines mined on their own: only that video's, never a line kept with a word.
    expect(await savedLines.getMinedLineKeys('netflix', '81651201')).toEqual([alone.key]);
    expect(await savedLines.getMinedLineKeys('youtube', '81651201')).toEqual([]);
    expect(await savedLines.getSavedLine(alone.key)).toMatchObject({ wordId: null, text: '宿題をしてから、遊びます。' });
    expect(await savedLines.getSavedLines()).toHaveLength(1);
    // A line without a word is no flashcard's example.
    expect([...(await savedLines.getSavedLineWords()).keys()]).toEqual([]);

    const found = await grammar.getPatternInSavedLines(getPattern('te-kara'));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ english: 'I’ll play after my homework.' });
    expect(found[0].highlight.length).toBeGreaterThan(0);
    expect(await grammar.getPatternInSavedLines(getPattern('mae-ni'))).toEqual([]);
  });

  it('keeps the grammar list settings: the lesson the learner is at and the view', async () => {
    const grammar = require('../grammar');
    expect(await grammar.getGrammarSettings()).toEqual({ lesson: null, view: 'level', lessonLists: {} });
    await grammar.updateGrammarSettings({ lesson: 18 });
    expect(await grammar.updateGrammarSettings({ view: 'lesson' })).toEqual({ lesson: 18, view: 'lesson', lessonLists: {} });
    expect(await grammar.getGrammarSettings()).toEqual({ lesson: 18, view: 'lesson', lessonLists: {} });
  });

  it('takes a writing review back: progress as it was, the card due date back, its log row gone', async () => {
    const id = '雪'.codePointAt(0);
    const iso = (day) => new Date(Date.UTC(2026, 9, day, 9)).toISOString();
    const progress = () => mockDb.getFirstAsync('SELECT * FROM writing_progress WHERE kanji_id = ?', id);
    const logs = async () => (await mockDb.getAllAsync("SELECT id FROM review_log WHERE mode = 'writing' AND kanji_id = ?", id)).length;

    // The review that started the kanji: undone, it is New again, with a tombstone.
    const first = await writing.recordWritingReview(id, true, { now: iso(1) });
    expect(first.undo).toMatchObject({ kanjiId: id, before: null, cardDueBefore: null });
    await writing.undoWritingReview(first.undo);
    expect(await progress()).toBeNull();
    expect(await logs()).toBe(0);
    expect(await mockDb.getFirstAsync("SELECT key FROM sync_tombstones WHERE entity = 'writing' AND key = '雪'")).toEqual({ key: '雪' });

    // A failure that brought the flashcard forward: both come back as they were.
    await writing.recordWritingReview(id, true, { now: iso(1) });
    await flashcards.recordFlashcardReview('kanji', id, 'easy', { now: new Date(iso(1)) });
    const kept = await progress();
    const cardDue = (await mockDb.getFirstAsync("SELECT due_date FROM srs_cards WHERE kind = 'kanji' AND ref_id = ?", id)).due_date;
    const failed = await writing.recordWritingReview(id, false, { now: iso(2) });
    expect(failed.undo.cardDueBefore).toBe(cardDue);
    await writing.undoWritingReview(failed.undo);
    expect(await progress()).toEqual(kept);
    expect((await mockDb.getFirstAsync("SELECT due_date FROM srs_cards WHERE kind = 'kanji' AND ref_id = ?", id)).due_date).toBe(cardDue);
    expect(await logs()).toBe(1);
  });

  it('round-trips user data through a backup', async () => {
    const id = '晴'.codePointAt(0);
    await writing.updateLeitnerBox(id, 4);
    await flashcards.recordFlashcardReview('kanji', id, 'good');
    const wordId = (await queries.getWordsForKanji(id, 1))[0].id;
    await flashcards.recordFlashcardReview('word', wordId, 'again');
    await flashcards.updateFlashcardSettings({ newPerDay: 7 });
    await mockDb.runAsync(
      "INSERT INTO review_log (kanji_id, mode, grade, reviewed_at) VALUES (?, 'writing', 1, '2026-01-01T00:00:00.000Z')",
      id,
    );
    await mockDb.runAsync("INSERT INTO custom_lists (name, created_at) VALUES ('Weather', '2026-01-01')");
    await queries.saveCustomSentence({ kanjiId: id, text: '晴[は]れ', translation: 'Fine weather' });
    await mockDb.runAsync("INSERT INTO kanji_list_items (list_id, kanji_id, added_at) VALUES (1, ?, '2026-01-01')", id);
    const snapshot = await backup.createUserDataSnapshot();

    mockDb = createNodeDatabase();
    const result = await backup.importUserDataFromJson(
      JSON.stringify({
        ...snapshot,
        customSentences: [...snapshot.customSentences, { literal: '俠', sentenceJa: 'x', sentenceEn: 'y' }],
        srsCards: [...snapshot.srsCards, { ...snapshot.srsCards[1], wordId: 1 }],
      }),
    );
    expect(result).toMatchObject({
      leitner: 1,
      srsCards: 2,
      reviewLog: 3,
      customSentences: 1,
      customLists: 1,
      unknownLiterals: ['俠'],
      unknownWords: 1,
    });
    expect(snapshot.srsCards.map((c) => [c.kind, c.literal, c.wordId])).toEqual([
      ['kanji', '晴', null],
      ['word', null, wordId],
    ]);
    expect((await backup.createUserDataSnapshot()).customSentences).toEqual(snapshot.customSentences);
    expect((await queries.getKanjiDetails('晴')).leitnerBox).toBe(4);
    // The backup reminder counts from the restored backup's date.
    expect(await require('../deviceState').getLastBackupAt()).toBe(snapshot.exportedAt);
    const restored = await backup.createUserDataSnapshot();
    expect(restored.customLists).toEqual([
      { name: 'Weather', createdAt: '2026-01-01', namedAt: '2026-01-01', kanji: ['晴'], words: [], kanjiAddedAt: ['2026-01-01'], wordsAddedAt: [] },
    ]);
    expect(restored.reviewLog).toEqual(snapshot.reviewLog);
    expect(restored.srsCards).toEqual(snapshot.srsCards);
    expect((await flashcards.getFlashcardSettings()).newPerDay).toBe(7);
  });

  it('migrates Stage 1 progress (sequential ids) into the user database, idempotently', async () => {
    const { copyLegacyProgressAsync } = require('../legacyImport');
    await mockDb.execAsync(`
      ATTACH DATABASE ':memory:' AS legacy;
      CREATE TABLE legacy.kanji (id INTEGER PRIMARY KEY, literal TEXT, leitner_box INTEGER);
      CREATE TABLE legacy.srs_items (id INTEGER PRIMARY KEY, kanji_id INTEGER, interval INTEGER,
        repetition INTEGER, ease_factor REAL, due_date TEXT);
      CREATE TABLE legacy.custom_sentences (id INTEGER PRIMARY KEY, kanji_id INTEGER, sentence_ja TEXT, sentence_en TEXT);
      CREATE TABLE legacy.custom_lists (id INTEGER PRIMARY KEY, name TEXT, created_at TEXT);
      CREATE TABLE legacy.kanji_list_items (list_id INTEGER, kanji_id INTEGER);
      INSERT INTO legacy.kanji VALUES (1, '日', 3), (2, '晴', 1);
      INSERT INTO legacy.srs_items VALUES (1, 2, 6, 2, 2.6, '2026-01-01T00:00:00.000Z');
      INSERT INTO legacy.custom_sentences VALUES (1, 1, '日が昇る。', 'The sun rises.');
      INSERT INTO legacy.custom_lists VALUES (7, 'Weather', '2026-01-01');
      INSERT INTO legacy.kanji_list_items VALUES (7, 2);
    `);
    await copyLegacyProgressAsync(mockDb);
    await copyLegacyProgressAsync(mockDb); // re-run after a crash before deletion must not duplicate

    const snapshot = await backup.createUserDataSnapshot();
    expect(snapshot.leitner.map((l) => [l.literal, l.box])).toEqual([['日', 3]]);
    expect(snapshot.srsCards.map((s) => [s.kind, s.literal, s.dueDate.length])).toEqual([['kanji', '晴', 10]]);
    expect(snapshot.customSentences.map((s) => s.literal)).toEqual(['日']);
    expect(snapshot.customLists).toEqual([
      { name: 'Weather', createdAt: '2026-01-01', namedAt: '2026-01-01', kanji: ['晴'], words: [], kanjiAddedAt: [expect.any(String)], wordsAddedAt: [] },
    ]);
  });

  it('leaves data untouched when a restore fails part-way', async () => {
    await writing.updateLeitnerBox('日'.codePointAt(0), 5);
    const bad = JSON.stringify({
      format: 'kanjiapp-backup',
      version: 2,
      exportedAt: '2026-01-01',
      leitner: [],
      srsItems: [],
      reviewLog: [{ literal: '日', mode: 'writing', grade: 1, reviewedAt: '2026-01-01', durationMs: null }],
      customSentences: [],
      customLists: [],
    });
    mockDb.execAsync('CREATE TRIGGER fail BEFORE INSERT ON review_log BEGIN SELECT RAISE(ABORT, "boom"); END;');
    await expect(backup.importUserDataFromJson(bad)).rejects.toThrow(/boom/);
    expect((await queries.getKanjiDetails('日')).leitnerBox).toBe(5);
  });

  describe('writing reviews', () => {
    // Noon UTC keeps every date on the same local day in any time zone from UTC-11 to UTC+11.
    const day = (n) => `2026-10-${String(n).padStart(2, '0')}T12:00:00.000Z`;
    const id = (literal) => literal.codePointAt(0);

    it('schedules writing with FSRS, moves kanji between boxes and logs each review', async () => {
      // A first pass: Familiar (stability about 2 days), back in about 3 days.
      expect(await writing.recordWritingReview(id('日'), true, { now: day(1), durationMs: 4000 })).toMatchObject({
        from: null,
        to: 2,
        interval: 3,
      });
      const hinted = await writing.recordWritingReview(id('日'), true, { now: day(4), hintUsed: true });
      expect(hinted.from).toBe(2);
      expect(hinted.to).toBeGreaterThanOrEqual(2);
      expect(hinted.interval).toBeGreaterThan(3);
      // A fail drops it back and brings it back tomorrow.
      expect(await writing.recordWritingReview(id('日'), false, { now: day(11) })).toMatchObject({
        from: hinted.to,
        to: 1,
        interval: 1,
      });
      const row = await mockDb.getFirstAsync('SELECT box, due_date, reps, lapses FROM writing_progress');
      expect(row).toMatchObject({ box: 1, due_date: '2026-10-12', reps: 3, lapses: 1 });
      const log = await mockDb.getAllAsync('SELECT grade, duration_ms, hint_used FROM review_log ORDER BY id');
      expect(log).toEqual([
        { grade: 1, duration_ms: 4000, hint_used: 0 },
        { grade: 1, duration_ms: null, hint_used: 1 },
        { grade: 0, duration_ms: null, hint_used: 0 },
      ]);
      await expect(writing.recordWritingReview(65, true)).rejects.toThrow(/No kanji/);
    });

    it('logs a pass with a slip as grade 2 and schedules it as Hard, like a hint, also when replayed', async () => {
      await writing.recordWritingReview(id('月'), true, { now: day(1) });
      await writing.recordWritingReview(id('火'), true, { now: day(1) });
      await writing.recordWritingReview(id('月'), true, { now: day(4), slip: true });
      await writing.recordWritingReview(id('火'), true, { now: day(4), hintUsed: true });
      const log = await mockDb.getAllAsync('SELECT kanji_id, grade, hint_used FROM review_log ORDER BY id');
      expect(log.slice(2)).toEqual([
        { kanji_id: id('月'), grade: 2, hint_used: 0 },
        { kanji_id: id('火'), grade: 1, hint_used: 1 },
      ]);
      const stabilities = () =>
        mockDb.getAllAsync('SELECT kanji_id, stability, difficulty FROM writing_progress ORDER BY kanji_id');
      const [slipped, hinted] = await stabilities();
      expect(slipped.stability).toBeCloseTo(hinted.stability, 6);
      expect(slipped.difficulty).toBeCloseTo(hinted.difficulty, 6);
      const before = await stabilities();
      await writing.rebuildWritingMemory({ recompute: true });
      expect(await stabilities()).toEqual(before);
    });

    it('queues due kanji weakest first, then new kanji within the daily allowance', async () => {
      await writing.recordWritingReview(id('月'), true, { now: day(1) }); // box 2, due day 4
      await writing.recordWritingReview(id('日'), false, { now: day(3) }); // box 1, due day 4
      await writing.recordWritingReview(id('火'), true, { now: day(3) }); // box 2, due day 6

      const queue = await writing.getWritingQueue({ kind: 'jlpt', level: 5 }, 5, day(4));
      expect(queue.due.map((k) => k.literal)).toEqual(['日', '月']);
      expect(queue.newToday).toBe(0);
      expect(queue.fresh).toHaveLength(5);
      expect(queue.fresh.every((k) => k.jlpt === 5 && k.leitnerBox === null)).toBe(true);

      // Two kanji introduced on day 4 use up part of that day's allowance.
      await writing.recordWritingReview(queue.fresh[0].id, true, { now: day(4) });
      await writing.recordWritingReview(queue.fresh[1].id, false, { now: day(4) });
      const later = await writing.getWritingQueue({ kind: 'jlpt', level: 5 }, 5, day(4));
      expect(later.newToday).toBe(2);
      expect(later.fresh).toHaveLength(3);
      expect(later.due.map((k) => k.literal)).toEqual(['日', '月']);
    });

    it('rebuilds kanji from before FSRS from their writing history, keeping later demotions', async () => {
      await writing.recordWritingReview(id('日'), true, { now: day(1) });
      const live = await writing.recordWritingReview(id('日'), true, { now: day(4) });
      await writing.recordWritingReview(id('月'), true, { now: day(1) });
      await writing.recordWritingReview(id('月'), true, { now: day(4) });
      const liveRow = await mockDb.getFirstAsync('SELECT stability, box, due_date FROM writing_progress WHERE kanji_id = ?', id('日'));
      // As before FSRS: no memory; 月 was then sent to Box 1 by a drill miss (not logged).
      await mockDb.runAsync(
        `UPDATE writing_progress SET stability = NULL, difficulty = NULL, state = NULL, due_date = NULL,
                box = CASE kanji_id WHEN ? THEN 1 ELSE box END, updated_at = ?`,
        id('月'),
        day(5),
      );
      expect(await writing.rebuildWritingMemory()).toBe(2);
      const rebuilt = await mockDb.getFirstAsync('SELECT stability, box FROM writing_progress WHERE kanji_id = ?', id('日'));
      expect(rebuilt).toEqual({ stability: liveRow.stability, box: live.to });
      expect(await mockDb.getFirstAsync('SELECT box, due_date FROM writing_progress WHERE kanji_id = ?', id('月'))).toEqual({
        box: 1,
        due_date: '2026-10-06',
      });
      expect(await writing.rebuildWritingMemory()).toBe(0);
    });

    it('loads optimized parameters from a file and recomputes memories with them, keeping due dates', async () => {
      const params = { ...require('../fsrsParameters'), ...require('../fsrsParameterLoading') };
      await writing.recordWritingReview(id('日'), true, { now: day(1) });
      await writing.recordWritingReview(id('日'), true, { now: day(4) });
      const before = await mockDb.getFirstAsync('SELECT stability, due_date FROM writing_progress');
      expect(await params.reviewsSinceOptimized('writing')).toBe(2);

      const optimized = [...fsrs.DEFAULT_PARAMETERS];
      optimized[2] *= 3; // Good on a new item: three times the initial stability
      const file = { format: 'kanjiapp-fsrs-parameters', version: 1, writing: { parameters: optimized, optimizedAt: day(5), reviews: 2 } };
      expect(await params.loadFsrsParametersFromJson(JSON.stringify(file))).toEqual(['writing']);
      expect((await params.getFsrsParameters()).writing).toMatchObject({ parameters: optimized, reviews: 2 });
      expect((await params.getFsrsParameters()).flashcards).toBeNull();
      const after = await mockDb.getFirstAsync('SELECT stability, due_date FROM writing_progress');
      expect(after.stability).not.toBe(before.stability);
      expect(after.due_date).toBe(before.due_date);
      expect(await params.reviewsSinceOptimized('writing')).toBe(0);

      await expect(params.loadFsrsParametersFromJson('{"format":"other"}')).rejects.toThrow(/not a parameters file/);
      await expect(
        params.loadFsrsParametersFromJson(JSON.stringify({ format: 'kanjiapp-fsrs-parameters', writing: { parameters: [1, 2] } })),
      ).rejects.toThrow(/no parameters/);
      await params.resetFsrsParameters('writing');
      expect((await params.getFsrsParameters()).writing).toBeNull();
      expect((await mockDb.getFirstAsync('SELECT stability FROM writing_progress')).stability).toBeCloseTo(before.stability);
    });

    it('limits a list session to the list, in list order', async () => {
      const listId = await queries.createCustomList('Chapter');
      for (const literal of ['雨', '学', '日']) await queries.setKanjiInList(listId, id(literal), true);
      await writing.recordWritingReview(id('日'), false, { now: day(1) });
      await writing.recordWritingReview(id('月'), false, { now: day(1) }); // due, but not in the list

      const queue = await writing.getWritingQueue({ kind: 'list', listId }, 10, day(2));
      expect(queue.due.map((k) => k.literal)).toEqual(['日']);
      expect(queue.fresh.map((k) => k.literal)).toEqual(['雨', '学']);
      expect((await writing.getWritingQueue({ kind: 'all' }, 0, day(2))).fresh).toEqual([]);
    });

    it('practises kanji that are not due, weakest first, as reviews logged as practice', async () => {
      await writing.recordWritingReview(id('月'), true, { now: day(1) }); // box 2, due day 4
      await writing.recordWritingReview(id('日'), false, { now: day(2) }); // box 1, due day 3
      await writing.recordWritingReview(id('火'), true, { now: day(2) }); // box 2, due day 5
      const source = { kind: 'jlpt', level: 5 };

      // 日 and 火 were written today: left out until tomorrow.
      expect((await writing.getWritingPracticeQueue(source, [], 20, day(2))).map((k) => k.literal)).toEqual(['月']);
      // The next day 日 is due, and belongs to the review.
      expect((await writing.getWritingPracticeQueue(source, [], 20, day(3))).map((k) => k.literal)).toEqual(['月', '火']);
      // Practised ones are skipped in the next round.
      expect((await writing.getWritingPracticeQueue(source, [id('火')], 20, day(3))).map((k) => k.literal)).toEqual(['月']);
      expect((await writing.getWritingPracticeQueue(source, [], 20, day(4))).map((k) => k.literal)).toEqual(['火']);

      // Practice is a real review, logged as practice: an early pass is credited only a little.
      const early = await writing.recordWritingPractice(id('火'), true, day(2));
      expect(early.from).toBe(2);
      expect(early.to).toBeLessThanOrEqual(3);
      expect(await writing.recordWritingPractice(id('火'), false, day(2))).toMatchObject({ to: 1, interval: 1 });
      // A New kanji is started by practice, like a first review, without using the daily allowance.
      expect(await writing.recordWritingPractice(id('水'), false, day(2))).toMatchObject({ from: null, to: 1, interval: 1 });
      expect((await writing.getWritingQueue({ kind: 'all' }, 0, day(3))).due.map((k) => k.literal)).toContain('水');
      // 日 and 火 had their first graded review on day 2; 水, started in practice, doesn't count.
      expect((await writing.getWritingQueue({ kind: 'all' }, 5, day(2))).newToday).toBe(2);
      expect(await mockDb.getFirstAsync('SELECT COUNT(*) AS n FROM review_log WHERE practice = 1')).toEqual({ n: 3 });
    });

    it('practises a whole list, kanji not started included, and offers new kanji beyond the limit', async () => {
      const listId = await queries.createCustomList('Chapter');
      for (const literal of ['雨', '学', '日']) await queries.setKanjiInList(listId, id(literal), true);
      await writing.recordWritingReview(id('日'), true, { now: day(1) });
      const list = { kind: 'list', listId };

      expect((await writing.getWritingPracticeQueue(list, [], 20, day(2))).map((k) => k.literal)).toEqual([
        '日',
        '雨',
        '学',
      ]);
      expect((await writing.getNewKanji(list, 1)).map((k) => k.literal)).toEqual(['雨']);
      // Outside a list, practice only covers started kanji.
      expect((await writing.getWritingPracticeQueue({ kind: 'all' }, [], 20, day(2))).map((k) => k.literal)).toEqual([
        '日',
      ]);
    });

    it('keeps to a daily review limit for writing', async () => {
      for (const literal of ['日', '月', '火']) await writing.recordWritingReview(id(literal), true, { now: day(1) });
      await writing.updateWritingSettings({ maxReviewsPerDay: 2 });
      const later = day(30);
      const queue = await writing.getWritingQueue({ kind: 'all' }, 0, later);
      expect(queue.due).toHaveLength(2);
      expect(queue.waiting).toBe(1);
      await writing.recordWritingReview(queue.due[0].id, true, { now: later });
      expect((await writing.getWritingQueue({ kind: 'all' }, 0, later)).due).toHaveLength(1);
    });

    it('stores settings with defaults for anything missing or invalid', async () => {
      expect(await writing.getWritingSettings()).toEqual({
        dailyNewLimit: 5,
        autoAdvance: false,
        source: { kind: 'all' },
        strokeFeedback: true,
        retention: 0.9,
        maxReviewsPerDay: 0,
        relearnPerDay: 8,
        newWhenBacklog: true,
      });
      await writing.updateWritingSettings({ dailyNewLimit: 12, source: { kind: 'jlpt', level: 4 } });
      expect(await writing.getWritingSettings()).toMatchObject({ dailyNewLimit: 12, source: { kind: 'jlpt', level: 4 } });
      await mockDb.runAsync(
        `UPDATE settings SET value = '{"dailyNewLimit": -3, "autoAdvance": true, "source": {"kind": "x"}}'`,
      );
      expect(await writing.getWritingSettings()).toEqual({
        dailyNewLimit: 5,
        autoAdvance: true,
        source: { kind: 'all' },
        strokeFeedback: true,
        retention: 0.9,
        maxReviewsPerDay: 0,
        relearnPerDay: 8,
        newWhenBacklog: true,
      });
    });
  });

  describe('list tools', () => {
    it('adds many kanji at once and from pasted text', async () => {
      const listId = await queries.createCustomList('Lesson 3');
      const [日, 月] = (await queries.getKanjiSummaries(['日', '月'])).map((k) => k.id);
      expect(await queries.addKanjiToList(listId, [日, 月, 日, 65])).toBe(2);

      const result = await queries.addKanjiFromText(listId, '第3課：日曜日に学校へ行きます。𠮷');
      expect(result).toEqual({ added: 6, alreadyInList: 1, unknown: ['𠮷'] });
      expect((await queries.getKanjiInList(listId)).map((k) => k.literal)).toEqual([
        '日',
        '月',
        '第',
        '課',
        '曜',
        '学',
        '校',
        '行',
      ]);
      await expect(queries.addKanjiToList(9999, [日])).rejects.toThrow(/no longer exists/);
    });

    it('filters the browser by list', async () => {
      const listId = await queries.createCustomList('Weather');
      await queries.addKanjiFromText(listId, '雨雪');
      const rows = await queries.browseKanji({ jlpt: 'all', grade: 'all', box: 'all', list: listId }, 10, 0);
      expect(rows.map((k) => k.literal).sort()).toEqual(['雨', '雪'].sort());
    });
  });

  describe('drills', () => {
    const start = async (literals) => {
      for (const k of await queries.getKanjiSummaries(literals)) await writing.setLeitnerStatus(k.id, 2);
    };
    const ask = (count) => ({ count, source: { kind: 'started' } });

    it('builds no drills before any kanji is started', async () => {
      expect(await drills.getCompoundDrill(ask(5))).toEqual([]);
      expect(await drills.getClozeDrill(ask(5))).toEqual([]);
    });

    it('uses only words whose kanji have all been started', async () => {
      await start(['電', '車', '学', '生', '先', '校', '日', '本']);
      const items = await drills.getCompoundDrill(ask(5));
      expect(items.length).toBeGreaterThan(0);
      for (const { word, kanji, level } of items) {
        expect(level).toBe('easy'); // every kanji is Familiar
        const written = Array.from(word.word).filter((ch) => /[一-鿿]/.test(ch));
        expect(written.length).toBeGreaterThanOrEqual(2);
        for (const ch of written) {
          const k = kanji.find((x) => x.literal === ch);
          expect(k).toBeDefined();
          expect(k.leitnerBox).toBe(2);
          expect(k.strokePaths.length).toBe(k.strokeCount);
        }
      }
    });

    it('asks about started kanji with lookalike choices', async () => {
      await start(['日', '目', '電', '車', '学', '生']);
      const items = await drills.getClozeDrill(ask(4));
      expect(items.length).toBeGreaterThan(0);
      expect(new Set(items.map((i) => i.target.id)).size).toBe(items.length);
      for (const item of items) {
        expect(item.target.leitnerBox).toBe(2);
        expect(item.word.word).toContain(item.target.literal);
        expect(item.choices).toHaveLength(4);
        expect(item.choices.filter((c) => c === item.target.literal)).toHaveLength(1);
        if (item.sentence) {
          expect(item.sentence.masked).toContain('〇');
          expect(item.sentence.english.length).toBeGreaterThan(0);
        }
      }
    });

    it('keeps drills to short words, and easy items to simple sentences and different-looking choices', async () => {
      const literals = ['日', '目', '本', '人', '大', '学', '生', '先', '年', '中', '山', '川', '月', '火', '水'];
      await start(literals);
      for (const { word } of await drills.getCompoundDrill(ask(8))) {
        expect(Array.from(word.word).length).toBeLessThanOrEqual(6);
      }
      const items = await drills.getClozeDrill(ask(8));
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        expect(item.level).toBe('easy');
        const lookalikes = new Set(item.target.lookalikeIds);
        for (const choice of item.choices) {
          if (choice !== item.target.literal) expect(lookalikes.has(choice.codePointAt(0))).toBe(false);
        }
        if (item.sentence) {
          for (const ch of item.sentence.masked.replace(/〇/g, '')) {
            if (/[一-鿿]/.test(ch)) expect(literals).toContain(ch);
          }
        }
      }
    });

    it('asks for readings with plausible wrong ones on hard', async () => {
      const literals = ['学', '生', '先', '日', '本', '人', '大', '中', '年', '月'];
      for (const k of await queries.getKanjiSummaries(literals)) await writing.setLeitnerStatus(k.id, 5);
      const items = await drills.getReadingDrill(ask(6));
      expect(items.every((item) => item.level === 'hard')).toBe(true);
      expect(items.length).toBeGreaterThan(0);
      for (const { word, choices } of items) {
        expect(choices).toHaveLength(4);
        expect(choices.filter((c) => c === word.reading)).toHaveLength(1);
        expect(new Set(choices).size).toBe(4);
        for (const c of choices) expect(c).toMatch(/^[ぁ-ゖー]+$/);
      }
      await start(literals);
      const easy = await drills.getReadingDrill(ask(6));
      expect(easy.every((item) => item.level === 'easy')).toBe(true);
      expect(easy.every((item) => item.choices.length === 4)).toBe(true);
    });

    it('builds listening questions without homophones among the choices', async () => {
      await start(['学', '生', '先', '日', '本', '人', '大', '中', '年', '月']);
      for (const box of [1, 5]) {
        for (const k of await queries.getKanjiSummaries(['学', '生', '先', '日', '本', '人', '大', '中', '年', '月'])) {
          await writing.setLeitnerStatus(k.id, box);
        }
        const items = await drills.getListeningDrill(ask(6));
        expect(items.length).toBeGreaterThan(0);
        for (const { word, choices } of items) {
          expect(choices).toHaveLength(4);
          expect(choices.filter((c) => c.id === word.id)).toHaveLength(1);
          expect(choices.filter((c) => c.reading === word.reading)).toHaveLength(1);
          expect(new Set(choices.map((c) => c.word)).size).toBe(4); // no two options look the same
        }
      }
    });

    it('stores the Practice choices, the started kanji and twenty of every format by default', async () => {
      expect(await drills.getDrillSettings()).toEqual({
        source: { kind: 'started' },
        formats: ['flashcards', 'produce', 'reading', 'listening', 'cloze', 'compounds'],
        count: 20,
      });
      await drills.updateDrillSettings({ source: { kind: 'mine' }, formats: ['compounds'], count: 5 });
      expect(await drills.getDrillSettings()).toEqual({ source: { kind: 'mine' }, formats: ['compounds'], count: 5 });
    });
  });

  describe('flashcards', () => {
    const at = (day) => new Date(2026, 9, day, 12);
    const date = (day) => `2026-10-${String(day).padStart(2, '0')}`;
    const id = (literal) => literal.codePointAt(0);
    // Intervals FSRS gives a new card (default parameters, 90% retention).
    const firstGood = fsrs.previewIntervals(null).good;
    const firstEasy = fsrs.previewIntervals(null).easy;
    const settings = { newPerDay: 10 };

    it('offers started kanji as new Kanji cards, and never a word', async () => {
      expect(await flashcards.getFlashcardQueue(settings, at(1))).toEqual({ due: [], fresh: [], newToday: 0, waiting: 0 });
      for (const literal of ['学', '生', '先']) await writing.setLeitnerStatus(id(literal), 2);
      const queue = await flashcards.getFlashcardQueue(settings, at(1));
      // In the order they were started (here all in the same millisecond); 学生 and 先生 are not brought in.
      expect(queue.fresh.map((c) => c.kind)).toEqual(['kanji', 'kanji', 'kanji']);
      expect(queue.fresh.map((c) => c.label).sort()).toEqual(['先', '学', '生'].sort());
      // A stored `includeWords` from before is ignored.
      await flashcards.updateFlashcardSettings({ includeWords: true });
      const stored = await flashcards.getFlashcardSettings();
      expect(stored).not.toHaveProperty('includeWords');
      expect((await flashcards.getFlashcardQueue({ ...stored, includeWords: true }, at(1))).fresh).toHaveLength(3);
    });

    it('introduces no word cards in the Kanji queue, with every N5 kanji started', async () => {
      const n5 = await mockDb.getAllAsync('SELECT id FROM kanji WHERE jlpt = 5');
      for (const k of n5) await writing.setLeitnerStatus(k.id, 2);
      const queue = await flashcards.getFlashcardQueue({ newPerDay: 2000 }, at(1));
      expect(queue.fresh).toHaveLength(n5.length);
      expect(queue.fresh.every((c) => c.kind === 'kanji')).toBe(true);
      expect((await flashcards.getExtraNewFlashcards({ newPerDay: 0 }, 20, at(1))).every((c) => c.kind === 'kanji')).toBe(true);
    });

    it('never schedules a word card outside My words, and resumes it with its memory once the word is added', async () => {
      const [student] = await searchWords('学生');
      // A word card the app made by itself before (as the 16 Nov backup has them), with a memory.
      await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(1) });
      const studied = await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(5) });
      await mockDb.runAsync("UPDATE srs_cards SET lapses = 9 WHERE kind = 'word'"); // keeps slipping, too
      const s = { ...(await flashcards.getFlashcardSettings()), newPerDay: 50, myWordsNewPerDay: 50 };
      const late = at(60);
      const keys = (cards) => cards.map((c) => `${c.kind}:${c.refId}`);
      // Not due, not new, not practised, not counted, in neither queue.
      for (const deck of ['main', 'mine']) {
        const queue = await flashcards.getFlashcardQueue(s, late, deck);
        expect(keys([...queue.due, ...queue.fresh])).toEqual([]);
        expect(queue.waiting).toBe(0);
        expect(await flashcards.getFlashcardPracticeQueue([], 20, late, deck)).toEqual([]);
      }
      expect(await flashcards.getFlashcardDueCount(late)).toBe(0);
      expect((await flashcards.getFlashcardForecast(60, at(5))).every((d) => d.count === 0)).toBe(true);
      expect((await require('../stats').getCardForecast(60, at(5))).every((d) => d.count === 0)).toBe(true);
      expect(await flashcards.countSlippingCards()).toBe(0);
      expect(await flashcards.getSlippingCards(late)).toEqual([]);
      const plan = await require('../today').getTodayPlan(late);
      expect(plan.flashcards).toEqual({ due: 0, fresh: 0 });
      expect(plan.myWords).toEqual({ due: 0, fresh: 0 });
      // Its memory and log stay.
      expect(await mockDb.getFirstAsync("SELECT repetition, stability FROM srs_cards WHERE kind = 'word'")).toEqual({
        repetition: 2,
        stability: studied.memory.stability,
      });

      // In My words, it comes back due, with that memory (not as a new card).
      await myWords.addMyWords([student.id], at(59));
      const mine = await flashcards.getFlashcardQueue(s, late, 'mine');
      expect(keys(mine.due)).toEqual([`word:${student.id}`]);
      expect(mine.fresh).toEqual([]);
      expect(mine.due[0].memory).toMatchObject({ reps: 2, stability: studied.memory.stability });
      expect(await flashcards.getFlashcardDueCount(late)).toBe(1);
      expect(await flashcards.countSlippingCards()).toBe(1);
      expect((await require('../today').getTodayPlan(late)).myWords).toEqual({ due: 1, fresh: 0 });
      expect((await flashcards.getFlashcardQueue(s, late, 'main')).due).toEqual([]);
    });

    it('keeps My words in a deck of their own, with its own new-card limit', async () => {
      const decks = { ...settings, newPerDay: 1, myWordsNewPerDay: 2 };
      for (const literal of ['学', '生']) await writing.setLeitnerStatus(id(literal), 2);
      const [student] = await searchWords('学生');
      const [platform] = await searchWords('番線'); // a less common word, never picked automatically
      const [toilet] = await searchWords('トイレ');
      expect(await myWords.addMyWords([platform.id, student.id, toilet.id, platform.id, 1], at(1))).toBe(3);
      expect(await myWords.isMyWord(platform.id)).toBe(true);

      const mine = await flashcards.getFlashcardQueue(decks, at(1), 'mine');
      expect(mine.fresh.map((c) => c.label)).toEqual(['番線', '学生']); // added order, own limit of 2
      const main = await flashcards.getFlashcardQueue({ ...decks, newPerDay: 50 }, at(1));
      expect(main.fresh.map((c) => c.label)).not.toContain('学生'); // My words never come in the main deck

      // A new My word doesn't use the main deck's allowance, and the other way round.
      await flashcards.recordFlashcardReview('word', platform.id, 'good', { now: at(1) });
      expect((await flashcards.getFlashcardQueue(decks, at(1))).fresh).toHaveLength(1);
      expect((await flashcards.getFlashcardQueue(decks, at(1), 'mine')).fresh.map((c) => c.label)).toEqual(['学生']);
      expect((await flashcards.getExtraNewFlashcards(decks, 5, at(1), 'mine')).map((c) => c.label)).toEqual([
        '学生',
        'トイレ',
      ]);
      // Practice from the next day (a card rated today is not practised again today).
      expect((await flashcards.getFlashcardPracticeQueue([], 20, at(2), 'mine')).map((c) => c.label)).toEqual(['番線']);
      expect(await flashcards.getFlashcardPracticeQueue([], 20, at(2))).toEqual([]);
      expect(await flashcards.getFlashcardPracticeQueue([], 20, at(1), 'mine')).toEqual([]);

      // Removing a word forgets its card; backups keep My words.
      const snapshot = await backup.createUserDataSnapshot();
      expect(snapshot.myWords.map((w) => w.wordId)).toEqual([platform.id, student.id, toilet.id]);
      await myWords.removeMyWord(platform.id);
      expect(await myWords.isMyWord(platform.id)).toBe(false);
      expect(await mockDb.getFirstAsync('SELECT COUNT(*) AS n FROM srs_cards')).toEqual({ n: 0 });
      expect((await backup.importUserDataFromJson(JSON.stringify(snapshot))).myWords).toBe(3);
      expect(await myWords.countMyWords()).toBe(3);
    });

    it('starts a word card afresh after it was taken out of My words, also when memories are recomputed', async () => {
      const [platform] = await searchWords('番線');
      await myWords.addMyWords([platform.id], at(1));
      await flashcards.recordFlashcardReview('word', platform.id, 'good', { now: at(1) });
      await flashcards.recordFlashcardReview('word', platform.id, 'good', { now: at(5) });
      await myWords.removeMyWord(platform.id);
      await myWords.addMyWords([platform.id], at(10));
      const fresh = await flashcards.recordFlashcardReview('word', platform.id, 'good', { now: at(10) });
      expect(fresh.memory.reps).toBe(1);
      await flashcards.rebuildFlashcardMemory({ recompute: true });
      const card = await mockDb.getFirstAsync("SELECT repetition, stability FROM srs_cards WHERE kind = 'word'");
      expect(card).toEqual({ repetition: 1, stability: fresh.memory.stability });
    });

    it('keeps a card a word had before it was put in My words, when it is taken out again (unscheduled, lists kept)', async () => {
      const [student] = await searchWords('学生');
      await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(1) });
      const studied = await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(5) });
      // Put in a list, it joins My words: its card moves to that deck; taken out of My words, it waits.
      const listId = await queries.createCustomList('Kept');
      await queries.addWordsToList(listId, [student.id]);
      expect(await myWords.isMyWord(student.id)).toBe(true);
      expect((await flashcards.getFlashcardPracticeQueue([], 20, at(6), 'mine')).map((c) => c.refId)).toEqual([student.id]);
      await myWords.removeMyWord(student.id);
      const card = await mockDb.getFirstAsync("SELECT repetition, stability FROM srs_cards WHERE kind = 'word' AND ref_id = ?", student.id);
      expect(card).toEqual({ repetition: 2, stability: studied.memory.stability });
      expect(await flashcards.getFlashcardPracticeQueue([], 20, at(6))).toEqual([]);
      expect(await flashcards.getFlashcardPracticeQueue([], 20, at(6), 'mine')).toEqual([]);
      // Taking it out of My words leaves its list alone.
      expect((await queries.getWordsInList(listId)).map((w) => w.id)).toEqual([student.id]);
    });

    it('tracks known words: held flashcards and the learner\'s own marks', async () => {
      const wordStates = require('../wordStates');
      const [student] = await searchWords('学生');
      const [teacher] = await searchWords('先生');
      const [school] = await searchWords('学校');
      const states = async () =>
        Object.fromEntries(await wordStates.getWordKnowledge([student.id, teacher.id, school.id]));
      expect(await states()).toEqual({ [student.id]: 'new', [teacher.id]: 'new', [school.id]: 'new' });

      await myWords.addMyWords([student.id], at(1));
      await flashcards.recordFlashcardReview('word', teacher.id, 'good', { now: at(1) });
      expect(await states()).toMatchObject({ [student.id]: 'learning', [teacher.id]: 'learning' });

      // Held for weeks: known. A mark wins over the flashcard, both ways.
      await mockDb.runAsync("UPDATE srs_cards SET stability = 30 WHERE kind = 'word'");
      expect((await states())[teacher.id]).toBe('known');
      expect(await wordStates.setWordKnown(teacher.id, false)).toBe('learning');
      expect(await wordStates.setWordKnown(school.id, true)).toBe('known');
      expect(await wordStates.countKnownWords()).toBe(1);

      // Word lists and the Words tab carry it; backups keep the marks.
      const listId = await queries.createCustomList('Known test');
      await queries.setWordInList(listId, school.id, true);
      expect((await queries.getWordsInList(listId))[0].knowledge).toBe('known');
      const words = require('../words');
      const filters = { group: 'all', jlpt: 'all', kanji: 'all', list: listId, known: 'known' };
      expect((await words.browseWords(filters, 10, 0)).map((w) => w.word)).toEqual(['学校']);
      const snapshot = await backup.createUserDataSnapshot();
      expect(snapshot.wordStates.map((s) => s.state).sort()).toEqual(['known', 'unknown']);
      expect((await backup.importUserDataFromJson(JSON.stringify(snapshot))).wordStates).toBe(2);
    });

    it('picks the example the learner can read best for a word card, with furigana', async () => {
      const { getCardExample } = require('../cardExample');
      const [eat] = await searchWords('食べる');
      const details = await queries.getWordDetails(eat.id);
      expect(details.sentences.length).toBeGreaterThan(1);
      const example = await getCardExample(details.sentences);
      expect(example.pieces.map((p) => p.text).join('')).toBe(example.sentence.japanese);
      // With every kanji of one sentence started, that one wins.
      const target = details.sentences[details.sentences.length - 1];
      for (const ch of new Set(target.japanese.match(/\p{Script=Han}/gu))) {
        await writing.setLeitnerStatus(ch.codePointAt(0), 2);
      }
      const unreadable = (s) => [...s.japanese].filter((ch) => /\p{Script=Han}/u.test(ch) && !target.japanese.includes(ch)).length;
      const best = await getCardExample(details.sentences);
      expect(unreadable(best.sentence)).toBe(0);
      expect(await getCardExample([])).toBeNull();
    });

    it('changes many kanji and words at once (Select mode)', async () => {
      await writing.setLeitnerStatusMany([id('学'), id('生'), id('学')], 5);
      const rows = await mockDb.getAllAsync('SELECT kanji_id, box FROM writing_progress ORDER BY kanji_id');
      expect(rows.map((r) => r.box)).toEqual([5, 5]);
      await writing.setLeitnerStatusMany([id('学')], null);
      expect(await mockDb.getAllAsync('SELECT kanji_id FROM writing_progress')).toEqual([{ kanji_id: id('生') }]);

      const words = [(await searchWords('学生'))[0].id, (await searchWords('先生'))[0].id];
      const wordStates = require('../wordStates');
      await wordStates.setWordsKnown(words, true);
      expect([...(await wordStates.getWordKnowledge(words)).values()]).toEqual(['known', 'known']);
      const listId = await queries.createCustomList('Bulk');
      expect(await queries.addWordsToList(listId, [...words, words[0]])).toBe(2);
      expect(await queries.addWordsToList(listId, words)).toBe(0);
      expect((await queries.getWordsInList(listId)).map((w) => w.id)).toEqual(words);
    });

    it('imports a Shirabe Jisho export into a list and My words', async () => {
      const fs = require('node:fs');
      const path = require('node:path');
      const { parseWordExport } = require('../../../utils/wordImport');
      const wordImport = require('../wordImport');
      const text = fs.readFileSync(path.join(__dirname, 'fixtures', 'shirabe-agora1-1.tsv'), 'utf8');
      const rows = parseWordExport(text);
      expect(rows).toHaveLength(103);

      const matches = await wordImport.matchImportRows(rows);
      expect(matches.filter((m) => !m.word).map((m) => m.row.spelling)).toEqual([]);
      const shown = (spelling) => matches.find((m) => m.row.spelling === spelling);
      expect(shown('彼処')).toMatchObject({ word: { word: 'あそこ', common: true }, check: true });
      expect(shown('番線')).toMatchObject({ word: { word: '番線', common: false }, check: false });
      expect(shown('教室')).toMatchObject({ word: { word: '教室', reading: 'きょうしつ' }, check: false });
      expect(shown('方').word.reading).toBe('かた'); // the reading picks the entry (not ほう)
      expect(matches.find((m) => m.row.readings[0] === 'トイレ').word.word).toBe('トイレ');

      const items = matches.map((m) => ({ wordId: m.word.id, kind: m.kind }));
      const unique = new Set(items.map((i) => i.wordId)).size;
      const whole = await wordImport.importWords('agora1-1', items, { myWords: true, split: false }, at(1));
      expect(whole.lists).toEqual([{ listId: expect.any(Number), name: 'agora1-1', added: unique }]);
      expect(whole.addedToMyWords).toBe(unique);
      const listed = await queries.getWordsInList(whole.lists[0].listId);
      expect(listed.slice(0, 3).map((w) => w.word)).toEqual(['教室', '部屋', 'トイレ']); // the export's order
      // Importing again only tops up.
      const again = await wordImport.importWords('Agora1-1', items, { myWords: true, split: false }, at(2));
      expect(again).toEqual({ lists: [{ listId: whole.lists[0].listId, name: 'agora1-1', added: 0 }], addedToMyWords: 0 });

      // Split by kind: one list each, every word in exactly one of them.
      const split = await wordImport.importWords('Agora', items, { myWords: false, split: true }, at(3));
      expect(split.lists.map((l) => l.name)).toEqual([
        'Agora · verbs',
        'Agora · adjectives',
        'Agora · adverbs',
        'Agora · nouns',
        'Agora · expressions',
      ]);
      expect(split.lists.reduce((n, l) => n + l.added, 0)).toBe(unique);
      const verbs = await queries.getWordsInList(split.lists[0].listId);
      expect(verbs.every((w) => w.conjugation.startsWith('v'))).toBe(true);
      expect(verbs.map((w) => w.word)).toContain('働く');
      expect((await queries.getWordsInList(split.lists[1].listId)).map((w) => w.word)).toEqual(['失礼', '普通']);
    });

    it('imports the lesson vocabulary files completely, with the kinds of their fourth column', async () => {
      const fs = require('node:fs');
      const path = require('node:path');
      const { parseWordExport } = require('../../../utils/wordImport');
      const wordImport = require('../wordImport');
      const text = fs.readFileSync(path.join(__dirname, '../../../docs/vocabulary/MNN 1-8.tsv'), 'utf8');
      const matches = await wordImport.matchImportRows(parseWordExport(text));
      expect(matches.filter((m) => !m.word)).toEqual([]);
      expect(matches.every((m) => m.row.kind)).toBe(true);
      const kindOf = (word) => matches.find((m) => m.word.word === word).kind;
      expect([kindOf('見せる'), kindOf('食べる'), kindOf('静か'), kindOf('とても')]).toEqual([
        'expressions',
        'verbs',
        'adjectives',
        'adverbs',
      ]);
    });

    it('matches a row in kana only to the word usually written that way, not to a kanji that shares the reading', async () => {
      const wordImport = require('../wordImport');
      const kana = (...readings) => ({ line: 1, spelling: '', readings, meaning: '' });
      const picked = async (...readings) => {
        const [m] = await wordImport.matchImportRows([kana(...readings)]);
        return m.word && `${m.word.word}【${m.word.reading}】`;
      };
      expect(await picked('よく')).toBe('良く【よく】'); // usually kana, not 翼 (also read よく) or 欲
      expect(await picked('だけ')).toBe('丈【だけ】'); // not 岳
      expect(await picked('かける')).toBe('掛ける【かける】'); // the common entry, over a less common kana-only one
      expect(await picked('かかる')).toBe('掛かる【かかる】'); // both usually kana and common: the more used
      expect(await picked('すき')).toBe('好き【すき】'); // a common word over a less common kana-only entry
      expect(await picked('くらい', 'ぐらい')).toBe('くらい【くらい】'); // the entry with both readings, not 暗い
      expect(await picked('あそこ')).toBe('あそこ【あそこ】');
      // A row with a spelling is matched as before.
      const [spelled] = await wordImport.matchImportRows([{ line: 1, spelling: '暗い', readings: ['くらい'], meaning: '' }]);
      expect(spelled.word.word).toBe('暗い');
    });

    it('practises cards not due yet as reviews logged as practice, and offers new cards beyond the limit', async () => {
      for (const literal of ['日', '月', '火']) await writing.setLeitnerStatus(id(literal), 2);
      await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(1) });
      await flashcards.recordFlashcardReview('kanji', id('月'), 'easy', { now: at(1) }); // due later than 日

      // Not on the day they were rated: only the day's first rating moves a memory.
      expect(await flashcards.getFlashcardPracticeQueue([], 20, at(1))).toEqual([]);
      const practice = await flashcards.getFlashcardPracticeQueue([], 20, at(2));
      expect(practice.map((c) => c.label)).toEqual(['日', '月']);
      expect((await flashcards.getFlashcardPracticeQueue(['kanji:' + id('日')], 20, at(2))).map((c) => c.label)).toEqual([
        '月',
      ]);

      // Practice is a real review, logged as practice: knowing one changes it a little, a miss is a lapse.
      const knew = await flashcards.recordFlashcardPractice('kanji', id('日'), true, at(2));
      expect(knew.interval).toBeGreaterThanOrEqual(1);
      expect(await flashcards.recordFlashcardPractice('kanji', id('月'), false, at(2))).toMatchObject({
        interval: 0,
        dueDate: date(2),
        lapsed: true,
      });
      expect(
        await mockDb.getAllAsync("SELECT practice FROM review_log WHERE mode = 'flashcard' ORDER BY id"),
      ).toEqual([{ practice: 0 }, { practice: 0 }, { practice: 1 }, { practice: 1 }]);

      const limitReached = { newPerDay: 2, includeWords: false };
      expect((await flashcards.getFlashcardQueue(limitReached, at(1))).fresh).toEqual([]);
      expect((await flashcards.getExtraNewFlashcards(limitReached, 10, at(1))).map((c) => c.label)).toEqual(['火']);
    });

    it('schedules with FSRS and honours the daily new-card limit', async () => {
      for (const literal of ['日', '月', '火']) await writing.setLeitnerStatus(id(literal), 2);
      const limited = { newPerDay: 2, includeWords: false, retention: 0.9 };

      const first = await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(1) });
      expect(first).toMatchObject({ interval: firstGood, dueDate: date(1 + firstGood), lapsed: false });
      expect(first.memory).toMatchObject({ reps: 1, lapses: 0 });
      let queue = await flashcards.getFlashcardQueue(limited, at(1));
      expect(queue.newToday).toBe(1);
      expect(queue.fresh.map((c) => c.label)).toEqual(['月']);
      expect(queue.due).toEqual([]);

      const day2 = 1 + firstGood;
      expect((await flashcards.getFlashcardQueue(limited, at(day2 - 1))).due).toEqual([]);
      queue = await flashcards.getFlashcardQueue(limited, at(day2));
      expect(queue.due.map((c) => [c.label, c.memory.reps])).toEqual([['日', 1]]);
      const seed = flashcards.flashcardSeed('kanji', id('日'));
      const expected = fsrs.previewIntervals(queue.due[0].memory, at(day2), { seed }).good;
      const second = await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(day2) });
      expect(second).toMatchObject({ interval: expected, dueDate: date(day2 + expected) });
      expect(second.interval).toBeGreaterThan(firstGood);
      expect(await flashcards.getFlashcardDueCount(at(day2 + expected - 1))).toBe(0);
      expect(await flashcards.getFlashcardDueCount(at(day2 + expected))).toBe(1);

      const lapse = await flashcards.recordFlashcardReview('kanji', id('日'), 'again', { now: at(day2 + expected) });
      expect(lapse).toMatchObject({ interval: 0, dueDate: date(day2 + expected), lapsed: true });
      expect(lapse.memory.stability).toBeLessThan(second.memory.stability);
      const log = await mockDb.getAllAsync("SELECT grade FROM review_log WHERE mode = 'flashcard' ORDER BY id");
      expect(log.map((r) => r.grade)).toEqual([4, 4, 1]);
      await expect(flashcards.recordFlashcardReview('word', 1, 'good')).rejects.toThrow(/No word/);
    });

    it('rebuilds the memory of cards from before FSRS from their review log', async () => {
      await writing.setLeitnerStatus(id('日'), 2);
      await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(1) });
      const live = await flashcards.recordFlashcardReview('kanji', id('日'), 'hard', { now: at(5) });
      // As a pre-FSRS card: no memory, and brought forward to today by a failed writing review.
      await mockDb.runAsync('UPDATE srs_cards SET stability = NULL, difficulty = NULL, state = NULL, due_date = ?', date(6));
      expect(await flashcards.rebuildFlashcardMemory()).toBe(1);
      const row = await mockDb.getFirstAsync('SELECT stability, difficulty, state, due_date FROM srs_cards');
      expect(row).toEqual({
        stability: live.memory.stability,
        difficulty: live.memory.difficulty,
        state: live.memory.state,
        due_date: date(6),
      });
      expect(await flashcards.rebuildFlashcardMemory()).toBe(0);
    });

    it('says which word cards have a saved line, for context cards', async () => {
      const [student] = await searchWords('学生');
      const [teacher] = await searchWords('先生');
      await myWords.addMyWords([student.id, teacher.id], at(1));
      for (const w of [student, teacher]) await flashcards.recordFlashcardReview('word', w.id, 'good', { now: at(1) });
      await require('../savedLines').saveLine(
        { text: '私は学生です。', translation: 'I am a student.', card: null, wordId: student.id, sourceKind: 'youtube', sourceRef: 'IxcAKhB3_HI', sourceTitle: 'A', startMs: 0, endMs: 1000 },
        at(1),
      );
      const cards = await flashcards.getFlashcardPracticeQueue([], 20, at(2), 'mine');
      expect(cards.find((c) => c.refId === student.id)).toMatchObject({ hasSavedLine: true });
      expect(cards.find((c) => c.refId === teacher.id).hasSavedLine).toBeUndefined();
      const due = await flashcards.getFlashcardQueue(await flashcards.getFlashcardSettings(), at(30), 'mine');
      expect(due.due.find((c) => c.refId === student.id)).toMatchObject({ hasSavedLine: true });
    });

    it('counts misses repeated in one sitting as one lapse, live and when the log is replayed', async () => {
      const [student] = await searchWords('学生');
      for (const day of [1, 4, 12]) await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(day) });
      const first = await flashcards.recordFlashcardReview('word', student.id, 'again', { now: at(30, 9) });
      await flashcards.recordFlashcardReview('word', student.id, 'again', { now: at(30, 10) });
      const last = await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(30, 11) });
      expect(last.memory).toEqual(first.memory);
      expect(last.memory.lapses).toBe(1);
      const card = "SELECT stability, difficulty, lapses, repetition, last_reviewed_at, due_date FROM srs_cards WHERE kind = 'word'";
      const live = await mockDb.getAllAsync(card);
      await flashcards.rebuildFlashcardMemory({ recompute: true });
      await flashcards.replayFlashcardsAfterSync();
      expect(await mockDb.getAllAsync(card)).toEqual(live);
    });

    it('replays memories made under the old rule once per device, and keeps that out of backups', async () => {
      const memoryRule = require('../memoryRule');
      const backup = require('../backup');
      const [student] = await searchWords('学生');
      for (const day of [1, 4, 12]) await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(day) });
      const once = await flashcards.recordFlashcardReview('word', student.id, 'again', { now: at(30, 9) });
      await flashcards.recordFlashcardReview('word', student.id, 'again', { now: at(30, 10) });
      // As the old rule left it: the second miss was a second lapse.
      await mockDb.runAsync("UPDATE srs_cards SET stability = 0.5, difficulty = 9.5, lapses = 2 WHERE kind = 'word'");

      expect(await memoryRule.applyMemoryRuleOnce()).toBe(true);
      const card = () => mockDb.getFirstAsync("SELECT stability, difficulty, lapses FROM srs_cards WHERE kind = 'word'");
      expect(await card()).toEqual({
        stability: once.memory.stability,
        difficulty: once.memory.difficulty,
        lapses: 1,
      });
      // Done once: a later launch leaves a card alone.
      await mockDb.runAsync("UPDATE srs_cards SET lapses = 7 WHERE kind = 'word'");
      expect(await memoryRule.applyMemoryRuleOnce()).toBe(false);
      expect((await card()).lapses).toBe(7);
      // Not the learner's data: no backup (or sync) carries it.
      expect(JSON.stringify(await backup.createUserDataSnapshot())).not.toContain('memoryRule');

      // A replay that fails is not tried again at every launch.
      await mockDb.runAsync("DELETE FROM device_state WHERE key = 'memoryRule'");
      const replay = jest.spyOn(flashcards, 'replayFlashcardsAfterSync').mockRejectedValueOnce(new Error('bad row'));
      await expect(memoryRule.applyMemoryRuleOnce()).rejects.toThrow('bad row');
      expect(await memoryRule.applyMemoryRuleOnce()).toBe(false);
      expect(replay).toHaveBeenCalledTimes(1);
      replay.mockRestore();
    });

    it('finds the cards that keep slipping, and what they may be mixed up with', async () => {
      const [student] = await searchWords('学生');
      await myWords.addMyWords([student.id], at(1));
      await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(1) });
      for (let day = 2; day <= 7; day += 1) {
        // The pass the day before the miss: a second rating the same day would not move the memory.
        await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(day * 3 - 1) });
        expect(await flashcards.countSlippingCards()).toBe(0);
        await flashcards.recordFlashcardReview('word', student.id, 'again', { now: at(day * 3) });
      }
      expect(await flashcards.countSlippingCards()).toBe(1);
      const [slipping] = await flashcards.getSlippingCards(at(21));
      expect(slipping).toMatchObject({ refId: student.id, memory: { lapses: 6 } });
      expect(slipping.practice).toBeUndefined();
      expect((await flashcards.getSlippingCards(at(19)))[0].practice).toBe(true);

      const kousei = (await searchWords('構成')).find((w) => w.word === '構成');
      const same = await require('../words').getWordsSharingReading(kousei.id);
      expect(same.length).toBeGreaterThan(0);
      expect(same.every((w) => w.reading === kousei.reading && Math.floor(w.id / 100) !== Math.floor(kousei.id / 100))).toBe(true);
    });

    it('keeps to a daily review limit for both decks together, and holds new cards back under a backlog', async () => {
      const kanji = Array.from('一二三四五六七八九十百千');
      for (const literal of kanji) await flashcards.recordFlashcardReview('kanji', id(literal), 'good', { now: at(1) });
      const [student] = await searchWords('学生');
      await myWords.addMyWords([student.id], at(1));
      await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(1) });
      const later = at(1 + firstGood);
      const base = { ...(await flashcards.getFlashcardSettings()), newPerDay: 1, myWordsNewPerDay: 0 };

      expect((await flashcards.getFlashcardQueue(base, later)).due).toHaveLength(12);
      const capped = { ...base, maxReviewsPerDay: 5 };
      let main = await flashcards.getFlashcardQueue(capped, later);
      expect(main).toMatchObject({ waiting: 7 });
      expect(main.due).toHaveLength(5);
      // My words gets what the main deck leaves: nothing.
      expect(await flashcards.getFlashcardQueue(capped, later, 'mine')).toMatchObject({ due: [], waiting: 1 });
      // A review done today counts.
      await flashcards.recordFlashcardReview('kanji', main.due[0].refId, 'good', { now: later });
      main = await flashcards.getFlashcardQueue(capped, later);
      expect(main.due).toHaveLength(4);

      // 11 due with 1 new a day is a backlog (more than 10 per new card): the new one waits, unless asked for.
      await writing.setLeitnerStatus(id('学'), 2);
      expect((await flashcards.getFlashcardQueue(base, later)).fresh).toEqual([]);
      expect((await flashcards.getFlashcardQueue({ ...base, newWhenBacklog: false }, later)).fresh).toHaveLength(1);
      expect(await flashcards.getExtraNewFlashcards(base, 1, later)).toHaveLength(1);
    });

    it('measures retention per kind: later-day graded reviews only', async () => {
      const { getMeasuredRetention } = require('../fsrsParameters');
      const now = at(30);
      // 日: first review (not counted), Again then Good the same day (the repeat not counted), a later Good.
      await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(1) });
      await flashcards.recordFlashcardReview('kanji', id('日'), 'again', { now: at(5) });
      await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: new Date(at(5).getTime() + 60_000) });
      await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(9) });
      // Practice doesn't count either.
      await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(10), practice: true });
      expect(await getMeasuredRetention('kanji', 90, now)).toEqual({ counted: 2, rate: 0.5 });
      expect(await getMeasuredRetention('word', 90, now)).toEqual({ counted: 0, rate: null });
      await writing.recordWritingReview(id('月'), true, { now: at(1).toISOString() });
      await writing.recordWritingReview(id('月'), true, { now: at(6).toISOString() });
      expect(await getMeasuredRetention('writing', 90, now)).toEqual({ counted: 1, rate: 1 });
      // English -> Japanese reviews are measured on their own, and not as word cards.
      const [student] = await searchWords('学生');
      await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(2), produce: true });
      await flashcards.recordFlashcardReview('word', student.id, 'again', { now: at(8), produce: true });
      expect(await getMeasuredRetention('production', 90, now)).toEqual({ counted: 1, rate: 0 });
      expect(await getMeasuredRetention('word', 90, now)).toEqual({ counted: 0, rate: null });
    });

    it('calibrates the schedule against the same reviews measured retention counts', async () => {
      const { getMeasuredRetention } = require('../fsrsParameters');
      const stats = require('../stats');
      const now = at(60);
      const [student] = await searchWords('学生');
      for (const [i, day] of [1, 5, 12, 30].entries()) {
        await flashcards.recordFlashcardReview('kanji', id('日'), i === 2 ? 'again' : 'good', { now: at(day) });
        await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(day), produce: true });
        await writing.recordWritingReview(id('月'), i !== 2, { now: at(day).toISOString(), hintUsed: i === 3 });
      }
      await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(31), practice: true });
      for (const kind of ['kanji', 'writing', 'production']) {
        const measured = await getMeasuredRetention(kind, 90, now);
        const calibration = await stats.getCalibration(kind, 90, now);
        expect(measured.counted).toBe(3);
        expect(calibration.counted).toBe(measured.counted);
        expect(calibration.actual).toBeCloseTo(measured.rate, 10);
        expect(calibration.predicted).toBeGreaterThan(0);
        expect(calibration.predicted).toBeLessThan(1);
        expect(calibration.logLoss).toBeGreaterThan(0);
      }
      expect((await stats.getCalibration('word', 90, now)).counted).toBe(0);
    });

    it('profiles where reviews go well: by memory age, after the outline, by JLPT level and strokes', async () => {
      const stats = require('../stats');
      const now = at(60);
      // 日 (N5, 4 strokes) is always remembered; 憂 (N1, 15 strokes) fails every third time. The outline on every second review.
      for (let day = 1; day <= 26; day += 1) {
        await writing.recordWritingReview(id('日'), true, { now: at(day).toISOString(), hintUsed: day % 2 === 0 });
        await writing.recordWritingReview(id('憂'), day % 3 !== 0, { now: at(day).toISOString(), hintUsed: day % 2 === 0 });
      }
      const profile = await stats.getLearningProfile('writing', 90, now);
      expect(profile.counted).toBe(50);
      expect(profile.overall).toBeGreaterThan(0.7);
      expect(profile.overall).toBeLessThan(1);
      expect(profile.maturity.reduce((total, band) => total + band.count, 0)).toBe(50);
      expect(profile.hint.after.count + profile.hint.without.count).toBe(50);
      const jlpt = profile.groups.find((g) => g.title === 'By JLPT level');
      expect(jlpt.groups.map((g) => [g.label, g.count])).toEqual([['N5', 25], ['N1', 25]]);
      expect(jlpt.groups.find((g) => g.label === 'N5').rate).toBe(1);
      expect(jlpt.weakest.map((g) => g.label)).toEqual(['N1']);
      expect(profile.groups.find((g) => g.title === 'By stroke count').weakest.map((g) => g.label)).toEqual(['14 or more']);
      // Nothing recorded for a kind: nothing to say.
      expect(await stats.getLearningProfile('word', 90, now)).toMatchObject({ counted: 0, overall: null, groups: [], hint: null });
    });

    it('logs the style a card was asked in, compares styles, and keeps them through a backup', async () => {
      const stats = require('../stats');
      const now = at(60);
      // 日 asked by reading is always remembered; 憂 asked by ear fails every third time. Some reviews have no style.
      for (let day = 1; day <= 26; day += 1) {
        await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(day), style: 'read' });
        await flashcards.recordFlashcardReview('kanji', id('憂'), day % 3 ? 'good' : 'again', { now: at(day), style: 'listen' });
      }
      await flashcards.recordFlashcardReview('kanji', id('学'), 'good', { now: at(1) });
      await flashcards.recordFlashcardReview('kanji', id('学'), 'again', { now: at(5) });
      const profile = await stats.getLearningProfile('kanji', 90, now);
      const styles = profile.groups.find((g) => g.title === 'By card style');
      expect(styles.groups.map((g) => [g.label, g.count])).toEqual([['Read the word', 25], ['Listen', 25]]);
      expect(styles.groups[0].rate).toBe(1);
      expect(styles.weakest.map((g) => g.label)).toEqual(['Listen']);
      const exported = await backup.createUserDataSnapshot();
      expect(exported.reviewLog.filter((r) => r.style === 'listen')).toHaveLength(26);
      expect(exported.reviewLog.find((r) => r.literal === '学').style).toBeNull();
      mockDb = createNodeDatabase();
      await backup.importUserDataFromJson(JSON.stringify(exported));
      const again = await backup.createUserDataSnapshot();
      expect(again.reviewLog).toEqual(exported.reviewLog);
    });

    it('reports how long reviews take (within the cap) and what is already scheduled', async () => {
      const stats = require('../stats');
      const now = at(30);
      for (let i = 0; i < 25; i += 1) {
        await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(i % 20), durationMs: 4000 + i * 100 });
      }
      await flashcards.recordFlashcardReview('kanji', id('月'), 'good', { now: at(2), durationMs: 600_000 });
      await flashcards.recordFlashcardReview('kanji', id('月'), 'good', { now: at(3), durationMs: 100 });
      const time = await stats.getReviewTime('kanji', 14, now);
      expect(time.counted).toBe(25);
      expect(time.medianSeconds).toBeCloseTo(5.2, 5);
      expect(time.minutesPerDay).toHaveLength(14);
      expect(await stats.getReviewTime('word', 14, now)).toMatchObject({ counted: 0, medianSeconds: null });
      await writing.recordWritingReview(id('学'), true, { now: at(29).toISOString() });
      const forecast = await stats.getWritingForecast(30, now);
      expect(forecast).toHaveLength(30);
      expect(forecast.reduce((total, day) => total + day.count, 0)).toBe(1);
      await flashcards.recordFlashcardReview('kanji', id('生'), 'good', { now: at(29) });
      const cards = await stats.getCardForecast(60, now);
      expect(cards.reduce((total, day) => total + day.count, 0)).toBeGreaterThan(0);
    });

    it('never brings in a word the learner marked known as a new card', async () => {
      for (const literal of ['学', '生']) await writing.setLeitnerStatus(id(literal), 2);
      const settings = { ...(await flashcards.getFlashcardSettings()), newPerDay: 50 };
      const [student] = await searchWords('学生');
      await require('../wordStates').setWordKnown(student.id, true);
      // Not from My words; marked not known again, it is back in line.
      await myWords.addMyWords([student.id], at(1));
      const mine = async () => (await flashcards.getFlashcardQueue(settings, at(1), 'mine')).fresh.map((c) => c.refId);
      expect(await mine()).not.toContain(student.id);
      await require('../wordStates').setWordKnown(student.id, false);
      expect(await mine()).toContain(student.id);
    });

    it('builds a mixed review: due first, then new, then not-due cards as practice; words from a list', async () => {
      for (const literal of ['日', '月', '火']) await writing.setLeitnerStatus(id(literal), 2);
      await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: at(1) }); // due on 1 + firstGood
      await flashcards.recordFlashcardReview('kanji', id('月'), 'easy', { now: at(1) }); // due later
      const verbList = await queries.createCustomList('Verbs');
      const adjectiveList = await queries.createCustomList('Adjectives');
      const wordId = async (word) => (await searchWords(word)).find((w) => w.word === word).id;
      for (const word of ['食べる', '学生']) await queries.setWordInList(verbList, await wordId(word), true);
      for (const word of ['大きい', '静か', '飲む']) await queries.setWordInList(adjectiveList, await wordId(word), true);

      const lists = { verbListId: verbList, adjectiveListId: adjectiveList, extraLists: [] };
      const mix = await flashcards.getMixedFlashcards({ kanji: 3, verbs: 5, adjectives: 5, ...lists }, at(1 + firstGood));
      expect(mix.kanji.map((c) => [c.label, c.isNew, c.practice])).toEqual([
        ['日', false, false],
        ['火', true, false],
        ['月', false, true],
      ]);
      expect(mix.verbs.map((c) => c.label)).toEqual(['食べる']);
      expect(mix.adjectives.map((c) => c.label).sort()).toEqual(['大きい', '静か'].sort());
      expect(mix.verbs[0]).toMatchObject({ kind: 'word', isNew: true, practice: false, memory: null });

      // A kanji whose writing was reviewed today waits for tomorrow, as in the main queue.
      await writing.recordWritingReview(id('火'), true, { now: at(1 + firstGood).toISOString() });
      const buried = await flashcards.getMixedFlashcards({ kanji: 3, verbs: 0, adjectives: 0, ...lists }, at(1 + firstGood));
      expect(buried.kanji.map((c) => c.label)).toEqual(['日', '月']);

      const noLists = { kanji: 1, verbs: 5, adjectives: 5, verbListId: null, adjectiveListId: null, extraLists: [] };
      expect(await flashcards.getMixedFlashcards(noLists, at(2))).toMatchObject({ verbs: [], adjectives: [] });

      const defaults = { kanji: 10, verbs: 5, adjectives: 5, verbListId: null, adjectiveListId: null, extraLists: [] };
      expect(await flashcards.getMixSettings()).toEqual(defaults);
      await flashcards.updateMixSettings({ verbs: 12, verbListId: verbList });
      expect(await flashcards.getMixSettings()).toEqual({ ...defaults, verbs: 12, verbListId: verbList });
      // The first version kept one list for both.
      await mockDb.runAsync("UPDATE settings SET value = ? WHERE key = 'mix'", JSON.stringify({ listId: verbList }));
      expect(await flashcards.getMixSettings()).toMatchObject({ verbListId: verbList, adjectiveListId: verbList });

      // More lists, each with its own count and every word of it; a word already taken by a kind isn't asked twice.
      const extra = (listId, count) => ({ listId, count });
      const withExtras = await flashcards.getMixedFlashcards(
        { kanji: 0, verbs: 1, adjectives: 0, ...lists, extraLists: [extra(verbList, 5), extra(adjectiveList, 2)] },
        at(2),
      );
      expect(withExtras.verbs.map((c) => c.label)).toEqual(['食べる']);
      expect(withExtras.extras[0].map((c) => c.label)).toEqual(['学生']);
      expect(withExtras.extras[1]).toHaveLength(2);
      await flashcards.updateMixSettings({ extraLists: [extra(adjectiveList, 3), extra(adjectiveList, 9), extra(0, 1), { listId: verbList, count: 500 }] });
      expect((await flashcards.getMixSettings()).extraLists).toEqual([extra(adjectiveList, 3), extra(verbList, 5)]);
    });

    it('counts a word known only with its English -> Japanese card too, when the learner asks', async () => {
      const wordStates = require('../wordStates');
      const [student] = await searchWords('学生');
      await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(1) });
      await mockDb.runAsync("UPDATE srs_cards SET stability = 30 WHERE kind = 'word'");
      expect((await wordStates.getWordKnowledge([student.id])).get(student.id)).toBe('known');

      await flashcards.updateFlashcardSettings({ knownNeedsProduction: true });
      expect((await wordStates.getWordKnowledge([student.id])).get(student.id)).toBe('learning');
      expect(await wordStates.countKnownWords()).toBe(0);

      await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(2), produce: true });
      await mockDb.runAsync("UPDATE srs_cards SET stability = 30 WHERE kind = 'wordprod'");
      expect((await wordStates.getWordKnowledge([student.id])).get(student.id)).toBe('known');
      expect(await wordStates.countKnownWords()).toBe(1);
      // The learner's own mark still wins.
      await wordStates.setWordKnown(student.id, false);
      expect((await wordStates.getWordKnowledge([student.id])).get(student.id)).toBe('learning');
    });

    it('counts only the held word cards as known words, with the setting off or on', async () => {
      const wordStates = require('../wordStates');
      const [student] = await searchWords('学生');
      const [teacher] = await searchWords('先生');
      await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(1) });
      await flashcards.recordFlashcardReview('word', teacher.id, 'good', { now: at(1) });
      await mockDb.runAsync('UPDATE srs_cards SET stability = 30 WHERE ref_id = ?', student.id);
      await mockDb.runAsync('UPDATE srs_cards SET stability = 2 WHERE ref_id = ?', teacher.id);
      expect(await wordStates.countKnownWords()).toBe(1);
      await flashcards.updateFlashcardSettings({ knownNeedsProduction: true });
      expect(await wordStates.countKnownWords()).toBe(0);
      await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(2), produce: true });
      await mockDb.runAsync("UPDATE srs_cards SET stability = 30 WHERE kind = 'wordprod'");
      expect(await wordStates.countKnownWords()).toBe(1);
    });

    it('keeps the English -> Japanese card of a word apart from its reading card, through rebuild and sync replay', async () => {
      const [student] = await searchWords('学生');
      const memoryOf = async (kind) =>
        mockDb.getFirstAsync('SELECT stability, difficulty, repetition, lapses, due_date FROM srs_cards WHERE kind = ? AND ref_id = ?', kind, student.id);
      await flashcards.recordFlashcardReview('word', student.id, 'easy', { now: at(1) });
      await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(9) });
      await flashcards.recordFlashcardReview('word', student.id, 'easy', { now: at(10), produce: true });
      await flashcards.recordFlashcardReview('word', student.id, 'again', { now: at(60), produce: true });
      const reading = await memoryOf('word');
      const production = await memoryOf('wordprod');
      expect(reading.repetition).toBe(2);
      expect(production).toMatchObject({ repetition: 2, lapses: 1 });
      expect(reading.lapses).toBe(0);
      expect(production.stability).not.toBe(reading.stability);

      // Either replay gives each card back exactly its own memory, from its own reviews.
      await flashcards.replayFlashcardsAfterSync();
      expect(await memoryOf('word')).toEqual(reading);
      expect(await memoryOf('wordprod')).toEqual(production);
      await flashcards.rebuildFlashcardMemory({ recompute: true });
      expect(await memoryOf('word')).toEqual(reading);
      expect(await memoryOf('wordprod')).toEqual(production);

      // The reading queues don't see the production card, and taking the word out of My words drops both.
      expect(await flashcards.countSlippingCards()).toBe(0);
      const modes = await mockDb.getAllAsync('SELECT mode FROM review_log WHERE word_id = ? ORDER BY id', student.id);
      expect(modes.map((m) => m.mode)).toEqual(['flashcard', 'flashcard', 'produce', 'produce']);
    });

    describe('English -> Japanese cards', () => {
      const words = ['学生', '先生', '学校', '会社', '電話', '時間', '言葉'];
      const settingsWith = async (changes) => ({ ...(await flashcards.getFlashcardSettings()), ...changes });
      const stableWords = async () => {
        const found = [];
        for (const word of words) {
          const [w] = await searchWords(word);
          await myWords.addMyWords([w.id], at(1));
          await flashcards.recordFlashcardReview('word', w.id, 'easy', { now: at(1) });
          found.push(w);
        }
        return found;
      };
      const production = (queue) => [...queue.due, ...queue.fresh].filter((c) => c.produce);

      it('gives a word an English -> Japanese card once its reading card is stable, never the day the reading card was reviewed', async () => {
        const [student] = await searchWords('学生');
        await myWords.addMyWords([student.id], at(1));
        await flashcards.recordFlashcardReview('word', student.id, 'again', { now: at(1) }); // not stable yet
        const settings = await settingsWith({});
        expect(production(await flashcards.getFlashcardQueue(settings, at(2), 'mine'))).toEqual([]);

        await flashcards.recordFlashcardReview('word', student.id, 'easy', { now: at(3) });
        await flashcards.recordFlashcardReview('word', student.id, 'easy', { now: at(10) });
        // Reviewed today: its other direction waits for another day.
        expect(production(await flashcards.getFlashcardQueue(settings, at(10), 'mine'))).toEqual([]);
        const next = production(await flashcards.getFlashcardQueue(settings, at(11), 'mine'));
        expect(next).toHaveLength(1);
        expect(next[0]).toMatchObject({ kind: 'word', refId: student.id, produce: true, memory: null, isNew: false });
        expect(require('../../../types/review').cardStyle(next[0], { listeningCards: false })).toBe('produce');

        // Reviewed in that direction, it comes back on its own schedule; today the reading card waits instead.
        await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(11), produce: true });
        const after = await flashcards.getFlashcardQueue(settings, at(11), 'mine');
        expect(after.due.filter((c) => c.refId === student.id)).toEqual([]);
        // Off in the settings, or for a word marked known, there is none.
        expect(production(await flashcards.getFlashcardQueue(await settingsWith({ productionCards: false }), at(30), 'mine'))).toEqual([]);
      });

      it('gives English -> Japanese cards only to My words: none made or scheduled for a word outside it', async () => {
        const [student] = await searchWords('学生');
        await flashcards.recordFlashcardReview('word', student.id, 'easy', { now: at(1) });
        await flashcards.recordFlashcardReview('word', student.id, 'easy', { now: at(3) });
        const settings = await settingsWith({});
        const both = async (day) => [
          ...production(await flashcards.getFlashcardQueue(settings, at(day))),
          ...production(await flashcards.getFlashcardQueue(settings, at(day), 'mine')),
        ];
        // Stable, but not in My words: no new production card.
        expect(await both(11)).toEqual([]);
        // One it already has (made before) is not scheduled either, nor practised.
        await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(11), produce: true });
        await mockDb.runAsync("UPDATE srs_cards SET due_date = '2026-12-01' WHERE kind = 'word'");
        expect(await both(25)).toEqual([]);
        expect(await flashcards.getProductionPracticeQueue([], 10, at(25))).toEqual([]);
        // In My words, it is due again with its own memory.
        await myWords.addMyWords([student.id], at(25));
        const back = production(await flashcards.getFlashcardQueue(settings, at(25), 'mine'));
        expect(back.map((c) => [c.refId, c.memory?.reps])).toEqual([[student.id, 1]]);
      });

      it('never asks both directions of a word in one session: a reading card due today holds its other direction back', async () => {
        const [student] = await searchWords('学生');
        await myWords.addMyWords([student.id], at(1));
        await flashcards.recordFlashcardReview('word', student.id, 'easy', { now: at(1) });
        const settings = await settingsWith({});
        await mockDb.runAsync("UPDATE srs_cards SET due_date = ? WHERE kind = 'word'", '2026-10-05');
        const queue = await flashcards.getFlashcardQueue(settings, at(5), 'mine');
        expect(queue.due.map((c) => [c.refId, Boolean(c.produce)])).toEqual([[student.id, false]]);
        // Once the reading card is not due that day, the English -> Japanese card can come.
        await mockDb.runAsync("UPDATE srs_cards SET due_date = ? WHERE kind = 'word'", '2026-10-20');
        expect(production(await flashcards.getFlashcardQueue(settings, at(5), 'mine'))).toHaveLength(1);
        await flashcards.recordFlashcardReview('word', student.id, 'good', { now: at(5), produce: true });
        await mockDb.runAsync("UPDATE srs_cards SET due_date = ? WHERE kind = 'wordprod'", '2026-10-20');
        await mockDb.runAsync("UPDATE srs_cards SET due_date = ? WHERE kind = 'word'", '2026-10-20');
        const same = await flashcards.getFlashcardQueue(settings, at(25), 'mine');
        expect(same.due.map((c) => [c.refId, Boolean(c.produce)])).toEqual([[student.id, false]]);
      });

      it('shares the day: at most the share of the reading reviews (at least five), the rest of the learner\'s limit counting them too', async () => {
        const found = await stableWords();
        const capped = await flashcards.getFlashcardQueue(await settingsWith({ productionShare: 1, newPerDay: 0 }), at(3), 'mine');
        expect(production(capped)).toHaveLength(5);
        const free = await flashcards.getFlashcardQueue(await settingsWith({ productionShare: 0, newPerDay: 0 }), at(3), 'mine');
        expect(production(free)).toHaveLength(found.length);
        // The daily review limit counts them.
        const limited = await flashcards.getFlashcardQueue(
          await settingsWith({ productionShare: 0, newPerDay: 0, maxReviewsPerDay: 3 }),
          at(3),
          'mine',
        );
        expect(limited.due.length).toBe(3);
      });
    });

    describe('English -> Japanese practice', () => {
      const find = async (word) => (await searchWords(word))[0];
      const ids = (cards) => cards.map((c) => c.refId);
      /** Words with a reading card (not due for months) and an English -> Japanese card due in `prodDue`. */
      const withProduction = async (list, ratings, prodDue = '2026-11-01') => {
        const found = [];
        for (const [i, word] of list.entries()) {
          const w = await find(word);
          await myWords.addMyWords([w.id], at(1));
          await flashcards.recordFlashcardReview('word', w.id, 'easy', { now: at(1) });
          await flashcards.recordFlashcardReview('word', w.id, ratings[i % ratings.length], { now: at(2), produce: true });
          found.push(w);
        }
        await mockDb.runAsync("UPDATE srs_cards SET due_date = '2026-12-01' WHERE kind = 'word'");
        await mockDb.runAsync("UPDATE srs_cards SET due_date = ? WHERE kind = 'wordprod'", prodDue);
        return found;
      };

      it('lists only existing production cards, the weakest first, with a meaning and produce set', async () => {
        const [a, b, c] = await withProduction(['学生', '先生', '学校'], ['again', 'good', 'easy']);
        const queue = await flashcards.getProductionPracticeQueue([], 10, at(5));
        expect(ids(queue)).toEqual([a.id, b.id, c.id]);
        expect(queue.every((card) => card.produce === true && card.kind === 'word' && !card.isNew && card.meaning)).toBe(true);
        expect(ids(await flashcards.getProductionPracticeQueue([], 2, at(5)))).toEqual([a.id, b.id]);
        // A word with a reading card only has no production card to practise.
        const other = await find('会社');
        await flashcards.recordFlashcardReview('word', other.id, 'easy', { now: at(1) });
        expect(ids(await flashcards.getProductionPracticeQueue([], 10, at(5)))).not.toContain(other.id);
        // Off in the settings: none.
        await flashcards.updateFlashcardSettings({ productionCards: false });
        expect(await flashcards.getProductionPracticeQueue([], 10, at(5))).toEqual([]);
      });

      it('skips cards practised this session ("word:id:produce"), and the ones in today\'s real queue', async () => {
        const [a, b, c] = await withProduction(['学生', '先生', '学校'], ['again', 'good', 'easy']);
        expect(ids(await flashcards.getProductionPracticeQueue([`word:${a.id}:produce`], 10, at(5)))).toEqual([b.id, c.id]);
        await mockDb.runAsync("UPDATE srs_cards SET due_date = '2026-10-05' WHERE kind = 'wordprod' AND ref_id = ?", b.id);
        expect(ids(await flashcards.getProductionPracticeQueue([], 10, at(5)))).toEqual([a.id, c.id]);
        const real = await flashcards.getFlashcardQueue(await flashcards.getFlashcardSettings(), at(5), 'mine');
        expect(ids(real.due.filter((card) => card.produce))).toEqual([b.id]);
      });

      it('offers a card the share cap is holding back, and none of those the cap lets in', async () => {
        const list = ['学生', '先生', '学校', '会社', '電話', '時間', '言葉'];
        const found = await withProduction(list, ['good'], '2026-10-04');
        await flashcards.updateFlashcardSettings({ productionShare: 1, newPerDay: 0 });
        const settings = await flashcards.getFlashcardSettings();
        const real = (await flashcards.getFlashcardQueue(settings, at(5), 'mine')).due.filter((card) => card.produce);
        expect(real).toHaveLength(5);
        const practice = await flashcards.getProductionPracticeQueue([], 20, at(5));
        expect(practice).toHaveLength(2);
        expect(new Set([...ids(real), ...ids(practice)])).toEqual(new Set(found.map((w) => w.id)));
      });

      it('leaves out a word whose reading card was reviewed or is due today, so the two directions never meet', async () => {
        const [a, b, c] = await withProduction(['学生', '先生', '学校'], ['again', 'good', 'easy']);
        await mockDb.runAsync("UPDATE srs_cards SET due_date = '2026-10-05' WHERE kind = 'word' AND ref_id = ?", a.id);
        await flashcards.recordFlashcardReview('word', c.id, 'good', { now: at(5) });
        await mockDb.runAsync("UPDATE srs_cards SET due_date = '2026-12-01' WHERE kind = 'word' AND ref_id = ?", c.id);
        expect(ids(await flashcards.getProductionPracticeQueue([], 10, at(5)))).toEqual([b.id]);
      });

      it('follows My words: a word outside it is not practised, and the Kanji queue has none', async () => {
        const [a, b] = await withProduction(['学生', '先生'], ['again', 'good']);
        // Out of My words by hand (as a card the app made before would be): its production card waits.
        await mockDb.runAsync('DELETE FROM my_words WHERE word_id = ?', a.id);
        expect(ids(await flashcards.getProductionPracticeQueue([], 10, at(5), 'main'))).toEqual([]);
        expect(ids(await flashcards.getProductionPracticeQueue([], 10, at(5), 'mine'))).toEqual([b.id]);
        expect(ids(await flashcards.getProductionPracticeQueue([], 10, at(5), 'all'))).toEqual([b.id]);
      });

      it('a practice review is logged as practice, moves only the production memory and uses none of the day', async () => {
        const [a] = await withProduction(['学生'], ['again']);
        const readingBefore = await mockDb.getFirstAsync("SELECT * FROM srs_cards WHERE kind = 'word' AND ref_id = ?", a.id);
        const prodBefore = await mockDb.getFirstAsync("SELECT * FROM srs_cards WHERE kind = 'wordprod' AND ref_id = ?", a.id);
        await flashcards.recordFlashcardPractice('word', a.id, true, at(5), true);
        const log = await mockDb.getFirstAsync('SELECT mode, practice FROM review_log WHERE word_id = ? ORDER BY id DESC LIMIT 1', a.id);
        expect(log).toMatchObject({ mode: 'produce', practice: 1 });
        expect(await mockDb.getFirstAsync("SELECT * FROM srs_cards WHERE kind = 'word' AND ref_id = ?", a.id)).toEqual(readingBefore);
        const prodAfter = await mockDb.getFirstAsync("SELECT * FROM srs_cards WHERE kind = 'wordprod' AND ref_id = ?", a.id);
        expect(prodAfter.stability).toBeGreaterThan(prodBefore.stability);
      });
    });

    it('brings a kanji card forward when its writing review fails', async () => {
      await writing.setLeitnerStatus(id('雨'), 2);
      await flashcards.recordFlashcardReview('kanji', id('雨'), 'easy', { now: at(1) });
      await flashcards.recordFlashcardReview('kanji', id('雨'), 'easy', { now: at(2) });
      expect(await flashcards.getFlashcardDueCount(at(3))).toBe(0);
      await writing.recordWritingReview(id('雨'), false, { now: at(3).toISOString() });
      // Due tomorrow, not today: the writing review has just shown its readings (and buries it today).
      expect(await flashcards.getFlashcardDueCount(at(3))).toBe(0);
      expect(await flashcards.getFlashcardDueCount(at(4))).toBe(1);
    });

    it("buries a kanji's flashcard on a day its writing was reviewed", async () => {
      await writing.setLeitnerStatus(id('雨'), 2);
      await flashcards.recordFlashcardReview('kanji', id('雨'), 'good', { now: at(1) });
      const due = 1 + firstGood;
      expect((await flashcards.getFlashcardQueue(settings, at(due))).due.map((c) => c.label)).toEqual(['雨']);
      await writing.recordWritingReview(id('雨'), true, { now: at(due).toISOString() });
      expect((await flashcards.getFlashcardQueue(settings, at(due))).due).toEqual([]);
      expect(await flashcards.getFlashcardDueCount(at(due))).toBe(0);
      expect((await flashcards.getFlashcardQueue(settings, at(due + 1))).due.map((c) => c.label)).toEqual(['雨']);
    });
  });

  describe('synonyms and antonyms', () => {
    const wordId = async (text) =>
      (await mockDb.getFirstAsync('SELECT id FROM words WHERE word = ? ORDER BY rank, id LIMIT 1', text)).id;

    it('groups related words by meaning, most relevant first', async () => {
      const cheap = await queries.getWordDetails(await wordId('安い'));
      expect(cheap.meanings.length).toBeGreaterThan(0);
      expect(cheap.meanings[0].gloss).toMatch(/price/);
      expect(cheap.meanings[0].synonyms.map((w) => w.word)).toContain('安価');
      expect(cheap.meanings[0].antonyms.map((w) => w.word)).toContain('高価');
      for (const related of cheap.meanings.flatMap((m) => [...m.synonyms, ...m.antonyms])) {
        expect(related.word).not.toBe('安い');
        expect(related.reading.length).toBeGreaterThan(0);
      }

      const win = await queries.getWordDetails(await wordId('勝つ'));
      expect(win.meanings.flatMap((m) => m.antonyms.map((w) => w.word))).toContain('負ける');
    });

    it('finds words WordNet files under another spelling, with mutual opposites', async () => {
      const fast = await queries.getWordDetails(await wordId('早い')); // WordNet lemma: 捷い
      expect(fast.meanings.flatMap((m) => m.antonyms.map((w) => w.word))).toContain('遅い');
    });

    it('lists a kanji’s words that have relations on its page', async () => {
      const details = await queries.getKanjiDetails('早');
      const fast = details.wordRelations.find((entry) => entry.word.word === '早い');
      expect(fast.antonyms.map((w) => w.word)).toContain('遅い');
      expect(new Set(fast.synonyms.map((w) => w.id)).size).toBe(fast.synonyms.length);
      expect(details.words.find((w) => w.word === '早い').hasRelations).toBe(true);
      expect((await queries.getKanjiDetails('校')).wordRelations).toEqual([]);
    });

    it('has no relations for nouns', async () => {
      expect((await queries.getWordDetails(await wordId('学校'))).meanings).toEqual([]);
    });
  });

  describe('today', () => {
    const at = (day, hour = 12) => new Date(2026, 9, day, hour);
    const id = (literal) => literal.codePointAt(0);

    it('sums what is left and done today, with the streak', async () => {
      let plan = await today.getTodayPlan(at(5));
      expect(plan).toMatchObject({
        writingSource: 'all',
        writing: { due: 0, fresh: 5 },
        flashcards: { due: 0, fresh: 0 },
        done: { writing: 0, flashcards: 0, practice: 0 },
        streak: { days: 0, activeToday: false },
      });
      expect(plan.minutes).toBeGreaterThan(0);

      await writing.recordWritingReview(id('日'), true, { now: at(4).toISOString() });
      await writing.recordWritingReview(id('月'), true, { now: at(5).toISOString() });
      await flashcards.recordFlashcardReview('kanji', id('月'), 'good', { now: at(5) });
      plan = await today.getTodayPlan(at(5));
      expect(plan.done).toEqual({ writing: 1, flashcards: 1, practice: 0 });
      expect(plan.streak).toEqual({ days: 2, activeToday: true });
      expect(plan.writing.fresh).toBe(4); // 月 used one of today's five new kanji (日 was yesterday's)
      expect(plan.flashcards.fresh).toBeGreaterThan(0); // 日 has no card yet

      // Practice: a card practised and a Readings answer count as practised, not as the day's reviews.
      await writing.recordWritingReview(id('日'), true, { now: at(5, 13).toISOString(), practice: true });
      await require('../practiceLog').recordPracticeAnswer({ format: 'reading', wordId: 1, correct: false }, at(5, 14));
      await require('../practiceLog').recordPracticeAnswer({ format: 'reading', wordId: 1, correct: true }, at(6, 9));
      plan = await today.getTodayPlan(at(5, 20));
      expect(plan.done).toEqual({ writing: 1, flashcards: 1, practice: 2 });
    });

    it('picks the same kanji of the day all day, from the chosen source', async () => {
      const source = { kind: 'jlpt', level: 5 };
      const morning = await today.getKanjiOfTheDay(source, at(6, 7));
      const evening = await today.getKanjiOfTheDay(source, at(6, 22));
      expect(morning.literal).toBe(evening.literal);
      expect(morning.jlpt).toBe(5);
      const week = await Promise.all([6, 7, 8, 9, 10].map((d) => today.getKanjiOfTheDay(source, at(d))));
      expect(new Set(week.map((k) => k.literal)).size).toBeGreaterThan(1);
      const listId = await queries.createCustomList('One');
      await queries.addKanjiFromText(listId, '雨');
      expect((await today.getKanjiOfTheDay({ kind: 'list', listId }, at(6))).literal).toBe('雨');
    });

    it('builds the widget snapshot for today and the next days', async () => {
      const { buildWidgetSnapshot } = require('../../widget');
      const settings = require('../settings');
      await writing.recordWritingReview(id('日'), true, { now: at(5).toISOString() });
      const snapshot = await buildWidgetSnapshot(at(5, 9));
      expect(snapshot.days.map((d) => d.date)).toEqual(['2026-10-05', '2026-10-06', '2026-10-07']);
      expect(snapshot.days.map((d) => d.streak)).toEqual([1, 1, 0]);
      expect(snapshot.days[0]).toMatchObject({ studied: true, done: 1, writing: 4 });
      expect(snapshot.days[1].studied).toBe(false);
      // No source picked yet: JLPT N5, as on the Today tab.
      const dashboard = await today.getKanjiOfTheDay({ kind: 'jlpt', level: 5 }, at(6));
      expect(snapshot.days[1].kanji.literal).toBe(dashboard.literal);
      // Tama packs today, is back with 品川's postcard tomorrow, and naps the day after.
      expect(snapshot.days.map((d) => d.tama.pose)).toEqual(['waiting', 'back', 'asleep']);
      expect(snapshot.days[1].tama.link).toBe('/journey/postcard/1?road=tokaido&from=today');
      expect(snapshot.days[2].tama.link).toBe('/journey');

      // Opening tomorrow's postcard (leg 1) sends Tama back to napping; only a newer leg counts.
      const journey = require('../journey');
      expect(await journey.markPostcardSeen(1)).toBe(true);
      expect(await journey.markPostcardSeen(1)).toBe(false);
      expect((await buildWidgetSnapshot(at(6, 9))).days[0].tama.pose).toBe('asleep');

      // A deleted list falls back to all kanji, as on the Today tab.
      await settings.updateUiSettings({ kanjiOfTheDaySource: { kind: 'list', listId: 999 } });
      const all = await today.getKanjiOfTheDay({ kind: 'all' }, at(6));
      expect((await buildWidgetSnapshot(at(5, 9))).days[1].kanji.literal).toBe(all.literal);
    });
  });

  describe('notes and trouble kanji', () => {
    const id = (literal) => literal.codePointAt(0);
    const day = (n) => `2026-10-${String(n).padStart(2, '0')}T12:00:00.000Z`;

    it('saves, shows and deletes a note', async () => {
      await queries.saveKanjiNote(id('休'), '  person leaning on a tree  ');
      expect((await queries.getKanjiDetails('休')).note).toBe('person leaning on a tree');
      await queries.saveKanjiNote(id('休'), '   ');
      expect((await queries.getKanjiDetails('休')).note).toBeNull();
      await expect(queries.saveKanjiNote(65, 'x')).rejects.toThrow(/No kanji/);
    });

    it('flags kanji missed often while still in an early box', async () => {
      for (let d = 1; d <= 3; d += 1) await writing.recordWritingReview(id('曜'), false, { now: day(d) });
      expect((await queries.getKanjiDetails('曜')).isTrouble).toBe(false);
      await flashcards.recordFlashcardReview('kanji', id('曜'), 'again');
      const details = await queries.getKanjiDetails('曜');
      expect(details).toMatchObject({ misses: 4, isTrouble: true });
      expect((await queries.getTroubleKanji()).map((k) => [k.literal, k.misses])).toEqual([['曜', 4]]);

      // Once it climbs past box 2 it is no longer trouble, even with the old misses.
      await writing.setLeitnerStatus(id('曜'), 3);
      expect((await queries.getKanjiDetails('曜')).isTrouble).toBe(false);
      expect(await queries.getTroubleKanji()).toEqual([]);
    });

    it('backs up notes', async () => {
      await queries.saveKanjiNote(id('森'), 'three trees');
      const snapshot = await backup.createUserDataSnapshot();
      expect(snapshot.kanjiNotes).toEqual([{ literal: '森', note: 'three trees', updatedAt: expect.any(String) }]);
      mockDb = createNodeDatabase();
      expect((await backup.importUserDataFromJson(JSON.stringify(snapshot))).kanjiNotes).toBe(1);
      expect((await queries.getKanjiDetails('森')).note).toBe('three trees');
    });
  });

  describe('verbs and adjectives (Words tab)', () => {
    const words = require('../words');
    const ALL = { group: 'all', jlpt: 'all', kanji: 'all', list: 'all' };
    const findWord = async (text) => (await searchWords(text)).find((w) => w.word === text);

    it('lists verbs, adjectives and adverbs, N5 first, one spelling per entry', async () => {
      const page = await words.browseWords(ALL, 200, 0);
      expect(page).toHaveLength(200);
      const adverb = (w) => ['adv', 'adv-to'].includes(w.senses[0].pos[0]);
      expect(page.every((w) => (w.conjugation !== null && w.conjugation !== 'vs') || adverb(w))).toBe(true);
      expect(page.slice(0, 20).every((w) => w.vocabJlpt === 5)).toBe(true);
      const entries = page.map((w) => Math.floor(w.id / 100));
      expect(new Set(entries).size).toBe(entries.length);
      const next = await words.browseWords(ALL, 200, 200);
      expect(page.map((w) => w.id)).not.toEqual(expect.arrayContaining(next.map((w) => w.id)));
    });

    it('filters by word group and JLPT level', async () => {
      const verbs = await words.browseWords({ ...ALL, group: 'ru-verb', jlpt: 5 }, 50, 0);
      expect(verbs.length).toBeGreaterThan(5);
      expect(verbs.every((w) => /^(v1|vz)/.test(w.conjugation) && w.vocabJlpt === 5)).toBe(true);
      const na = await words.browseWords({ ...ALL, group: 'na-adjective' }, 50, 0);
      expect(na.every((w) => w.conjugation === 'adj-na')).toBe(true);
      const suru = await words.browseWords({ ...ALL, group: 'suru-noun' }, 2000, 0);
      expect(suru.map((w) => w.word)).toContain('勉強');
      expect((await words.browseWords({ ...ALL, group: 'irregular' }, 50, 0)).map((w) => w.word)).toContain('来る');
    });

    it('searches every word with "all" (nouns and less common words too), but browses verbs, adjectives and adverbs', async () => {
      expect((await words.searchWordsInGroup('番線', ALL, 10))[0]).toMatchObject({ word: '番線', common: false });
      expect((await words.searchWordsInGroup('classroom', ALL, 10)).map((w) => w.word)).toContain('教室');
      expect(await words.searchWordsInGroup('番線', { ...ALL, group: 'verb' }, 10)).toEqual([]);
      expect((await words.browseWords(ALL, 500, 0)).map((w) => w.word)).not.toContain('教室');
    });

    it('browses every kind of word the learner has met, by state', async () => {
      const wordStates = require('../wordStates');
      const kyoushitsu = await findWord('教室');
      const ban = (await searchWords('番線'))[0];
      const taberu = await findWord('食べる');
      const listId = await queries.createCustomList('Lesson 1');
      await queries.addWordsToList(listId, [kyoushitsu.id, taberu.id]);
      await myWords.addMyWords([ban.id]);
      // Put in a list, a word joins My words; taken out of My words again, it stays in its list.
      await myWords.removeMyWord(kyoushitsu.id);
      await wordStates.setWordKnown(taberu.id, true);

      const met = await words.browseAllWords({ ...ALL, known: 'met' }, 100, 0);
      expect(met.map((w) => w.word).sort()).toEqual(['教室', '番線', '食べる'].sort());
      expect(met.find((w) => w.word === '食べる').knowledge).toBe('known');
      const learning = await words.browseAllWords({ ...ALL, known: 'learning' }, 100, 0);
      // 教室 is only in a list: met, but nothing schedules it, so it isn't learning.
      expect(learning.map((w) => w.word)).toEqual(['番線']);
      expect((await words.browseAllWords({ ...ALL, known: 'new' }, 5, 0)).every((w) => w.knowledge === 'new')).toBe(true);
      expect((await queries.getWordListIds()).get(kyoushitsu.id)).toEqual([listId]);
      // My words as a list: any kind of word in it, less common ones too.
      expect((await words.browseAllWords({ ...ALL, list: 'mine' }, 100, 0)).map((w) => w.word).sort()).toEqual(['番線', '食べる'].sort());
      expect((await words.searchWordsInGroup('番線', { ...ALL, list: 'mine' }, 10)).map((w) => w.word)).toEqual(['番線']);
    });

    it('searches nouns as a kind of their own', async () => {
      const nouns = (await words.searchWordsInGroup('教室', { ...ALL, group: 'noun' }, 10)).map((w) => w.word);
      expect(nouns).toContain('教室');
      expect(await words.searchWordsInGroup('食べる', { ...ALL, group: 'noun' }, 10)).toEqual([]);
      expect(await words.searchWordsInGroup('教室', { ...ALL, group: 'verb' }, 10)).toEqual([]);
    });

    it('lists adverbs as a kind of their own, not nouns used as adverbs', async () => {
      const adverbs = await words.browseWords({ ...ALL, group: 'adverb' }, 1000, 0);
      const spelled = adverbs.map((w) => w.word);
      expect(spelled).toEqual(expect.arrayContaining(['全然', 'とても', 'きっと', 'ゆっくり']));
      expect(spelled).not.toContain('今日');
      expect(adverbs.every((w) => w.conjugation === null || w.conjugation === 'vs')).toBe(true);
    });

    it('includes common kana-only verbs and adjectives', async () => {
      const kana = await words.searchWordsInGroup('する', ALL, 10);
      expect(kana[0]).toMatchObject({ word: 'する', reading: 'する', conjugation: 'vs-i' });
      expect((await words.searchWordsInGroup('いい', ALL, 10))[0]).toMatchObject({ word: 'いい', conjugation: 'adj-ix' });
    });

    it('limits to words whose kanji are all started, kana-only words included', async () => {
      const started = { ...ALL, kanji: 'started' };
      expect((await words.browseWords(started, 500, 0)).every((w) => w.id % 100 === 99)).toBe(true);
      await writing.setLeitnerStatus('食'.codePointAt(0), 1);
      const ids = (await words.browseWords(started, 500, 0)).map((w) => w.word);
      expect(ids).toEqual(expect.arrayContaining(['食べる', 'する']));
    });

    it('searches within the group by kanji, kana, romaji and English', async () => {
      expect((await words.searchWordsInGroup('食べる', ALL, 10))[0].word).toBe('食べる');
      expect((await words.searchWordsInGroup('たべる', ALL, 10))[0].word).toBe('食べる');
      expect((await words.searchWordsInGroup('taberu', ALL, 10))[0].word).toBe('食べる');
      const open = await words.searchWordsInGroup('open', { ...ALL, group: 'verb' }, 30);
      expect(open.map((w) => w.word)).toEqual(expect.arrayContaining(['開く', '開ける']));
      expect(open.every((w) => w.conjugation.startsWith('v'))).toBe(true);
      // Nouns show up in an "all" search, not within a verb or adjective group.
      expect((await words.searchWordsInGroup('学校', ALL, 10))[0].word).toBe('学校');
      expect((await words.searchWordsInGroup('学校', { ...ALL, group: 'adjective' }, 10)).length).toBe(0);
    });

    it('loads a verb with its transitive partner, other spellings and conjugation class', async () => {
      const aku = (await searchWords('あく')).find((w) => w.word === '開く' && w.reading === 'あく');
      const details = await queries.getWordDetails(aku.id);
      expect(details.conjugation).toBe('v5k');
      expect(details.transitive.map((w) => w.word)).toContain('開ける');
      expect(details.intransitive).toEqual([]);
      const akeru = await queries.getWordDetails(details.transitive.find((w) => w.word === '開ける').id);
      expect(akeru.intransitive.map((w) => w.word)).toContain('開く');

      const wakaru = await queries.getWordDetails((await findWord('分かる')).id);
      expect(wakaru.spellings).toEqual(expect.arrayContaining(['解る', '判る']));
    });

    it('saves, shows, deletes and backs up a word note', async () => {
      const taberu = await findWord('食べる');
      await queries.saveWordNote(taberu.id, '  ru-verb  ');
      expect((await queries.getWordDetails(taberu.id)).note).toBe('ru-verb');
      await queries.saveWordNote(taberu.id, ' ');
      expect((await queries.getWordDetails(taberu.id)).note).toBeNull();
      await expect(queries.saveWordNote(1, 'x')).rejects.toThrow(/Unknown word/);

      await queries.saveWordNote(taberu.id, 'eat');
      const snapshot = await backup.createUserDataSnapshot();
      expect(snapshot.wordNotes).toEqual([{ wordId: taberu.id, note: 'eat', updatedAt: expect.any(String) }]);
      mockDb = createNodeDatabase();
      expect((await backup.importUserDataFromJson(JSON.stringify(snapshot))).wordNotes).toBe(1);
      expect((await queries.getWordDetails(taberu.id)).note).toBe('eat');
    });

    it('has pitch accent from Kanjium', async () => {
      expect((await findWord('箸')).pitch[0]).toBe(1); // はし: high-low
      expect((await findWord('橋')).pitch[0]).toBe(2); // はし: low-high, drops after
      expect((await findWord('食べる')).pitch.length).toBeGreaterThan(0);
    });

    it('keeps words in lists, alongside kanji, and backs them up', async () => {
      const taberu = await findWord('食べる');
      const otona = await findWord('大人');
      const listId = await queries.createCustomList('Lesson 5');
      await queries.setKanjiInList(listId, '食'.codePointAt(0), true);
      await queries.setWordInList(listId, taberu.id, true);
      await queries.setWordInList(listId, otona.id, true);
      await queries.setWordInList(listId, taberu.id, true); // twice: still once
      expect(await queries.getCustomList(listId)).toMatchObject({ kanjiCount: 1, wordCount: 2 });
      expect((await queries.getWordsInList(listId)).map((w) => w.word)).toEqual(['食べる', '大人']);
      expect((await queries.getWordDetails(taberu.id)).lists.map((l) => l.name)).toEqual(['Lesson 5']);
      await expect(queries.setWordInList(listId, 1, true)).rejects.toThrow(/Unknown word/);

      // The Words tab filter: with a list, "all" means every word in it, nouns too.
      const inList = await words.browseWords({ ...ALL, list: listId }, 50, 0);
      expect(inList.map((w) => w.word).sort()).toEqual(['大人', '食べる'].sort());
      expect((await words.browseWords({ ...ALL, list: listId, group: 'verb' }, 50, 0)).map((w) => w.word)).toEqual(['食べる']);

      const snapshot = await backup.createUserDataSnapshot();
      expect(snapshot.customLists[0]).toMatchObject({ name: 'Lesson 5', kanji: ['食'], words: [taberu.id, otona.id] });
      mockDb = createNodeDatabase();
      await backup.importUserDataFromJson(JSON.stringify(snapshot));
      const restored = (await queries.getCustomLists())[0];
      expect(restored).toMatchObject({ name: 'Lesson 5', kanjiCount: 1, wordCount: 2 });

      await queries.setWordInList(restored.id, otona.id, false);
      expect((await queries.getWordsInList(restored.id)).map((w) => w.word)).toEqual(['食べる']);
      await queries.deleteCustomList(restored.id);
      expect((await queries.getWordDetails(taberu.id)).lists).toEqual([]);
    });

    it('keeps words, kana-only ones included, out of the Kanji queue', async () => {
      await writing.setLeitnerStatus('食'.codePointAt(0), 1);
      const queue = await flashcards.getFlashcardQueue({ newPerDay: 500 });
      expect(queue.fresh.map((c) => c.kind)).toEqual(['kanji']);
    });
  });
});
