/**
 * Course lesson lists against the built dictionary: every entry must be exactly one dictionary word of
 * the expected kind. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('course presets', () => {
  const { COURSE_PRESETS } = require('../../../utils/coursePresets');
  const words = require('../words');
  const presets = require('../coursePresets');
  const queries = require('../queries');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it.each(COURSE_PRESETS.map((p) => [p.id, p]))('%s: every entry is a dictionary word', async (_id, preset) => {
    const entries = preset.lessons.flatMap((l) => [...l.words, ...l.expressions]);
    const found = await words.findWordsFor(entries);
    const missing = entries.filter((e) => !found.has(e.reading ? `${e.text}|${e.reading}` : e.text)).map((e) => e.text);
    expect(missing).toEqual([]);
    // Lesson words are verbs and adjectives (or nouns that take する).
    const notConjugating = preset.lessons
      .flatMap((l) => l.words)
      .filter((e) => found.get(e.reading ? `${e.text}|${e.reading}` : e.text)?.conjugation === null)
      .map((e) => e.text);
    expect(notConjugating).toEqual([]);
  });

  /** A word note for a lesson, as a merged notes file leaves it. */
  const addNote = async (lesson, wordId, position) =>
    mockDb.runAsync(
      `INSERT INTO lesson_notes (preset, lesson, key, kind, position, word_id, text, example, updated_at)
       VALUES ('mnn1', ?, ?, 'word', ?, ?, '', NULL, '2026-11-19T18:00:00.000Z')`,
      lesson,
      `w${lesson}-${wordId}`,
      position,
      wordId,
    );

  it("fills each lesson's own list with its page's words, notes included, once", async () => {
    const preset = COURSE_PRESETS[0];
    const lesson = require('../lesson');
    const [desk] = (await words.findWordsFor([{ text: '机' }])).values();
    await addNote(2, desk.id, 0);
    expect((await lesson.getCourseLessons(preset)).slice(0, 2)).toEqual([1, 2]);

    const first = await presets.addCourseLists(preset, 4);
    expect(first).toMatchObject({ lists: 4, missing: [] });
    const lists = await queries.getCustomLists();
    expect(lists.map((l) => l.name).sort()).toEqual(['MNN 1 · words', 'MNN 2 · words', 'MNN 3 · words', 'MNN 4 · words']);
    // The list holds the page's words in the page's order, and the page now links it.
    for (const n of [2, 4]) {
      const page = await lesson.getLessonPage(n, preset, { lines: false });
      expect(page.list?.name).toBe(`MNN ${n} · words`);
      const inList = await queries.getWordsInList(page.list.id);
      expect(inList.map((w) => w.id)).toEqual(page.words.map((w) => w.word.id));
    }
    const two = lists.find((l) => l.name === 'MNN 2 · words');
    expect((await queries.getWordsInList(two.id)).map((w) => w.id)).toContain(desk.id);
    // Like every list word, they are My words.
    expect(await require('../myWords').isMyWord(desk.id)).toBe(true);

    expect((await presets.addCourseLists(preset, 4)).words).toBe(0);
    // Up to lesson 1 only: no list for the lessons after it.
    mockDb = createNodeDatabase();
    expect((await presets.addCourseLists(preset, 1)).lists).toBe(1);
  });

  it('tops up the list a lesson is linked to under another name', async () => {
    const preset = COURSE_PRESETS[0];
    const grammar = require('../grammar');
    const own = await queries.createCustomList('Lesson four table');
    await grammar.updateGrammarSettings({ lessonLists: { 4: 'Lesson four table' } });
    await presets.addCourseLists(preset, 4);
    const names = (await queries.getCustomLists()).map((l) => l.name);
    expect(names).toContain('Lesson four table');
    expect(names).not.toContain('MNN 4 · words');
    expect((await queries.getWordsInList(own)).map((w) => w.reading)).toEqual(expect.arrayContaining(['おきる', 'ねる']));
  });

  it('removes the per-lesson lists earlier versions made, keeping their kanji, and nothing else', async () => {
    const preset = COURSE_PRESETS[0];
    const oldId = await queries.createCustomList('MNN 4 · verbs & adjectives');
    await queries.setKanjiInList(oldId, '休'.codePointAt(0), true);
    await queries.createCustomList('MNN 8 · expressions');
    await queries.createCustomList('My own list');
    const result = await presets.addCourseLists(preset, 12);
    expect(result).toMatchObject({ removedOldLists: 2, movedKanji: 1 });
    const lists = await queries.getCustomLists();
    expect(lists.map((l) => l.name).filter((n) => !/^MNN \d+ · words$/.test(n)).sort()).toEqual(['MNN · kanji', 'My own list']);
    const kanjiList = lists.find((l) => l.name === 'MNN · kanji');
    expect((await queries.getKanjiInList(kanjiList.id)).map((k) => k.literal)).toEqual(['休']);
  });
});

describeIfBuilt('core vocabulary lists', () => {
  const presets = require('../coursePresets');
  const queries = require('../queries');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('makes lists of 500 most common words in frequency order, once', async () => {
    expect(await presets.addCoreLists(1000)).toMatchObject({ lists: 2, words: 1000 });
    const lists = await queries.getCustomLists();
    expect(lists.map((l) => [l.name, l.wordCount])).toEqual([
      ['Core 1–500', 500],
      ['Core 501–1000', 500],
    ]);
    const first = await queries.getWordsInList(lists[0].id);
    expect(first.slice(0, 10).map((w) => w.word)).toEqual(expect.arrayContaining(['する', '私', '行く']));
    expect(first.every((w) => w.pitch !== undefined)).toBe(true);
    expect((await presets.addCoreLists(1500)).words).toBe(500); // only the new third list
  });
});
