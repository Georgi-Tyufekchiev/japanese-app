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
  const { COURSE_PRESETS, courseListNames } = require('../../../utils/coursePresets');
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

  it('creates three lists in lesson order, and running it again adds nothing twice', async () => {
    const preset = COURSE_PRESETS[0];
    const names = courseListNames(preset);
    const first = await presets.addCourseLists(preset, 8);
    expect(first).toMatchObject({ lists: 3, missing: [] });
    const lists = await queries.getCustomLists();
    expect(lists.map((l) => l.name).sort()).toEqual([names.adjectives, names.expressions, names.verbs].sort());
    const byName = (name) => lists.find((l) => l.name === name);
    const verbs = await queries.getWordsInList(byName(names.verbs).id);
    expect(verbs.slice(0, 3).map((w) => w.reading)).toEqual(['おきる', 'ねる', 'はたらく']); // lesson 4 first
    expect(verbs.every((w) => !w.conjugation.startsWith('adj'))).toBe(true);
    const adjectives = await queries.getWordsInList(byName(names.adjectives).id);
    expect(adjectives.map((w) => w.reading)).toEqual(expect.arrayContaining(['きれい', 'ひま', 'おおきい']));
    expect(adjectives.every((w) => w.conjugation.startsWith('adj'))).toBe(true);
    expect((await presets.addCourseLists(preset, 8)).words).toBe(0);
    // Up to lesson 5: no adjectives yet, so no adjectives list from scratch.
    mockDb = createNodeDatabase();
    expect((await presets.addCourseLists(preset, 5)).lists).toBe(2);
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
    expect(lists.map((l) => l.name).sort()).toEqual(
      ['MNN · adjectives', 'MNN · expressions', 'MNN · kanji', 'MNN · verbs', 'My own list'].sort(),
    );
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
