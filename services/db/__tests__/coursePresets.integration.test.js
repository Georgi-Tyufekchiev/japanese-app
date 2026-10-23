/**
 * Course lesson lists against the built dictionary: every entry must be exactly one dictionary word of
 * the expected kind. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../database', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('course presets', () => {
  const { COURSE_PRESETS, lessonListNames } = require('../../../utils/coursePresets');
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

  it('creates one list per lesson, and running it again adds nothing twice', async () => {
    const preset = COURSE_PRESETS[0];
    const first = await presets.addCourseLists(preset, 8);
    expect(first.missing).toEqual([]);
    const names = (await queries.getCustomLists()).map((l) => l.name);
    expect(names).toEqual(expect.arrayContaining([lessonListNames(preset, 4).words, lessonListNames(preset, 8).words]));
    expect(names).not.toContain(lessonListNames(preset, 1).words); // lesson 1 has no verbs or adjectives
    const again = await presets.addCourseLists(preset, 8);
    expect(again.words).toBe(0);
    const lesson6 = (await queries.getCustomLists()).find((l) => l.name === lessonListNames(preset, 6).words);
    expect((await queries.getWordsInList(lesson6.id)).map((w) => w.reading)).toEqual(
      expect.arrayContaining(['たべる', 'のむ', 'する', 'あう']),
    );
  });
});
