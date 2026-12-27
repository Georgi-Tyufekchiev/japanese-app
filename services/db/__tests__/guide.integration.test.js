/**
 * The guided session's data (services/db/guide.ts) on the built dictionary: Start, the day's state, the questions,
 * prompts and line of its steps, and that it travels in a backup. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const zero = { due: 0, fresh: 0 };
const plan = { writingSource: 'all', writing: { due: 2, fresh: 0 }, flashcards: zero, myWords: zero };

(hasDictionary ? describe : describe.skip)('the guided session', () => {
  const guide = require('../guide');
  const { updateGrammarSettings } = require('../grammarSettings');
  const { recordPracticeAnswer } = require('../practiceLog');
  const at = (day, hour = 12) => new Date(2026, 10, day, hour);

  beforeAll(async () => {
    mockDb = createNodeDatabase();
  });

  it('has no session without a lesson', async () => {
    expect((await guide.getGuideToday(at(1))).pattern).toBeNull();
    expect(await guide.startGuide(plan, at(1))).toBeNull();
  });

  it('keeps the day as started, whatever is answered later, and starts afresh the next day', async () => {
    await updateGrammarSettings({ lesson: 11 });
    const before = await guide.getGuideToday(at(2));
    const day = await guide.startGuide(plan, at(2));
    expect(day).toMatchObject({ date: '2026-11-02', length: 15, pattern: before.pattern, steps: ['remember', 'practise', 'say', 'real'] });
    await recordPracticeAnswer({ format: 'grammar', wordId: null, patternId: 'wa-topic', correct: false }, at(2, 13));
    expect((await guide.getGuideToday(at(2, 14))).pattern).toBe(day.pattern);
    expect(await guide.startGuide(plan, at(2, 14))).toEqual(day);
    const tomorrow = await guide.getGuideToday(at(3));
    expect(tomorrow.day).toBeNull();
    // After a new pattern, an old one: the miss. Yesterday's doesn't come again.
    expect((await guide.getGuide()).last).toMatchObject({ pattern: day.pattern, kind: 'new' });
    expect(tomorrow.pattern).toBe('wa-topic');
    expect(tomorrow.pattern).not.toBe(day.pattern);
  });

  it('asks five questions, three or more on the pattern, and after closing only what is left', async () => {
    const day = (await guide.getGuide()).day;
    const questions = await guide.buildGuideQuestions(day, at(2, 15));
    expect(questions).toHaveLength(5);
    expect(questions.filter((q) => q.patternId === day.pattern).length).toBeGreaterThanOrEqual(3);
    const rest = await guide.buildGuideQuestions({ ...day, asked: [questions[0].key, questions[1].key], onPattern: 2 }, at(2, 15));
    expect(rest).toHaveLength(3);
    expect(rest.map((q) => q.key)).not.toContain(questions[0].key);
  });

  it('gives prompts to say with human English only, and fewer once some are said', async () => {
    const day = (await guide.getGuide()).day;
    const prompts = await guide.getGuidePrompts(day, at(2, 15));
    expect(prompts).toHaveLength(3);
    expect(prompts.every((p) => p.patternId === day.pattern)).toBe(true);
    expect(await guide.getGuidePrompts({ ...day, sayKeys: [prompts[0].key] }, at(2, 15))).toHaveLength(2);
    expect(await guide.getGuidePrompts({ ...day, length: 5 }, at(2, 15))).toEqual([]);
  });

  it('gives short cues of words the learner has had, at each lesson', async () => {
    const { getCourseVocabulary } = require('../grammarDrill');
    const { breakDownTexts } = require('../breakdown');
    const day = (await guide.getGuide()).day;
    for (const [lesson, pattern] of [[5, 'wa-topic'], [9, 'de-place'], [12, 'dake']]) {
      const cues = (await guide.getGuidePrompts({ ...day, lesson, pattern, length: 30, sayKeys: [] }, at(2, 15))).filter((p) => p.kind === 'cue' && p.patternId === pattern);
      expect(cues.length).toBeGreaterThan(0);
      // The lessons' words, or the drill's augmentation.
      const jlpt = await mockDb.getAllAsync('SELECT id FROM words WHERE vocab_jlpt = 5');
      const vocabulary = new Set([...(await getCourseVocabulary(lesson)), ...jlpt.map((w) => w.id)]);
      for (const cue of cues) {
        expect(cue.japanese.length).toBeLessThanOrEqual(25);
        const [{ pieces }] = await breakDownTexts([cue.japanese]);
        expect(pieces.filter((p) => p.kind === 'word' && !vocabulary.has(p.match.word.id)).map((p) => `${lesson} ${cue.japanese}: ${p.text}`)).toEqual([]);
      }
    }
  });

  it('has every hand-picked sentence, with human English and its pattern', async () => {
    const { SAY_SENTENCES } = require('../../../utils/sayCues');
    const { isFitSentence } = require('../../../utils/grammarDrill');
    const { findPattern, getPattern } = require('../../../utils/grammarPatterns');
    const { breakDownTexts } = require('../breakdown');
    const wrong = [];
    for (const [pattern, ids] of Object.entries(SAY_SENTENCES)) {
      for (const id of ids) {
        const row = await mockDb.getFirstAsync('SELECT japanese, english, flags FROM sentences WHERE id = ?', id);
        if (!row || !row.english.trim() || row.flags & 256 || !isFitSentence(id)) wrong.push(`${pattern} ${id}`);
        else if (findPattern(getPattern(pattern), (await breakDownTexts([row.japanese]))[0].pieces).length === 0) wrong.push(`${pattern} ${id} ${row.japanese}`);
      }
    }
    expect(wrong).toEqual([]);
  }, 60000);

  it('cues lessons 1-12 only from the hand-picked sentences and workbook items', async () => {
    const { SAY_SENTENCES, SAY_WORKBOOK } = require('../../../utils/sayCues');
    const day = (await guide.getGuide()).day;
    const prompts = await guide.getGuidePrompts({ ...day, lesson: 12, pattern: 'wo-object', length: 30, sayKeys: [], asked: [] }, at(2, 15));
    const hand = await mockDb.getAllAsync('SELECT japanese FROM sentences WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(SAY_SENTENCES['wo-object']));
    for (const p of prompts.filter((q) => q.patternId === 'wo-object')) {
      if (p.kind === 'cue') expect(hand.map((r) => r.japanese)).toContain(p.japanese);
      if (p.kind === 'say') expect(SAY_WORKBOOK['wo-object']).toContain(p.key);
    }
    expect(prompts.some((p) => p.kind === 'say')).toBe(true);
  });

  it('has three prompts for every practised pattern of lessons 1-12, but for these', async () => {
    const { patternCandidates } = require('../../../utils/guide');
    const day = (await guide.getGuide()).day;
    const short = [];
    for (const { id } of patternCandidates(12)) {
      const prompts = await guide.getGuidePrompts({ ...day, lesson: 12, pattern: id, length: 30, sayKeys: [], asked: [] }, at(2, 15));
      if (prompts.filter((p) => p.patternId === id).length < 3) short.push(id);
    }
    // Too little was picked for these; nothing is made up to fill them (another pattern does).
    expect(short.sort()).toEqual(['adj-no', 'doushite', 'giving', 'ka-alternative', 'mo-also', 'mou-mada', 'sou-desu-ka', 'wo-suru']);
  }, 60000);

  it('finds a line with the pattern', async () => {
    const day = (await guide.getGuide()).day;
    const line = await guide.getGuideLine(day);
    expect(line.japanese.length).toBeGreaterThan(3);
    expect(line.english.length).toBeGreaterThan(3);
    await guide.updateGuide((s) => ({ ...s, shown: [...s.shown, line.key] }));
    expect((await guide.getGuideLine(day)).key).not.toBe(line.key);
  });

  it('travels in a backup and leaves no grade behind', async () => {
    const { createBackup, importUserDataSnapshot } = require('../backup');
    const snapshot = await createBackup();
    const stored = await guide.getGuide();
    expect(snapshot.settings.guide).toBeDefined();
    mockDb = createNodeDatabase();
    await importUserDataSnapshot(snapshot);
    expect(await guide.getGuide()).toEqual(stored);
  });
});
