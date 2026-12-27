/**
 * The lesson grammar drill's sessions (services/db/grammarDrill.ts, utils/grammarDrillSession.ts) on the seeded learner
 * against the built dict.db and the shipped pool: lessons 4, 8 and 12 (docs/grammar-drill.md, build step 4). Skipped
 * until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
const { seedLearner, NOW } = require('../__testSupport__/seedLearner');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

/** Lesson-notes lines as the learner keeps them (bracket readings), [lesson, text]. */
const NOTES = [
  [1, 'わたしは学生[がくせい]です。'],
  [4, '毎朝[まいあさ]六時[ろくじ]に起[お]きます。'],
  [4, '九時[くじ]から五時[ごじ]まで働[はたら]きます。'],
  [6, '駅[えき]で新聞[しんぶん]を買[か]います。'],
  [8, '富士山[ふじさん]は高[たか]い山[やま]です。'],
  [10, '机[つくえ]の上[うえ]に本[ほん]があります。'],
  [12, '東京[とうきょう]は大阪[おおさか]より大[おお]きいです。'],
];

const LESSONS = [4, 8, 12];

describeIfBuilt('the lesson grammar drill on a seeded learner', () => {
  jest.setTimeout(300000);
  const drill = require('../../../utils/grammarDrill');
  const { getPattern, patternsInLine } = require('../../../utils/grammarPatterns');
  const { COURSE_PRESETS } = require('../../../utils/coursePresets');
  let service;
  const sessions = new Map();
  const vocabularies = new Map();

  beforeAll(async () => {
    mockDb = createNodeDatabase();
    await seedLearner(mockDb);
    for (const [i, [lesson, text]] of NOTES.entries()) {
      await mockDb.runAsync(
        `INSERT INTO lesson_notes (preset, lesson, key, kind, position, word_id, text, example, updated_at) VALUES (?, ?, ?, 'line', ?, NULL, ?, NULL, ?)`,
        COURSE_PRESETS[0].id, lesson, `l:test${i}`, i, text, NOW.toISOString(),
      );
    }
    const practiceLog = require('../practiceLog');
    const day = 86_400_000;
    await practiceLog.recordPracticeAnswer({ format: 'grammar', wordId: null, patternId: 'ni-target', correct: false }, new Date(NOW.getTime() - day));
    await practiceLog.recordPracticeAnswer({ format: 'grammar', wordId: null, patternId: 'wa-topic', correct: true }, new Date(NOW.getTime() - 2 * day));
    service = require('../grammarDrill');
    for (const lesson of LESSONS) {
      const own = await service.getCourseVocabulary(lesson);
      const jlpt = new Set((await mockDb.getAllAsync('SELECT id FROM words WHERE vocab_jlpt = 5')).map((r) => r.id));
      vocabularies.set(lesson, { own, jlpt });
      const runs = [];
      for (const seed of [1, 2, 3]) runs.push(await service.buildGrammarDrill(lesson, { seed: lesson * 1000 + seed, now: NOW }));
      sessions.set(lesson, runs);
    }
  });

  const itemsAt = (lesson) => sessions.get(lesson).flat();

  it.each(LESSONS)('lesson %i: up to 10 items, each sentence once, patterns ≤ N', (lesson) => {
    for (const items of sessions.get(lesson)) {
      expect(items.length).toBeGreaterThanOrEqual(5);
      expect(items.length).toBeLessThanOrEqual(10);
      expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
    }
    for (const item of itemsAt(lesson)) {
      expect([item.patternId, getPattern(item.patternId).mnn <= lesson]).toEqual([item.patternId, true]);
      expect(item.choices).toContain(item.answer);
      expect(item.choices.length === 3 || item.choices.length === 4).toBe(true);
      expect(item.text.slice(item.blank.start, item.blank.end)).toBe(item.answer);
    }
  });

  it.each(LESSONS)('lesson %i: corpus sentences use only the vocabulary and grammar ≤ N', (lesson) => {
    const { own, jlpt } = vocabularies.get(lesson);
    for (const item of itemsAt(lesson).filter((i) => i.key.startsWith('s:'))) {
      const allowed = (id) => own.has(id) || (item.source === 'jlpt' && jlpt.has(id));
      const outside = item.pieces.filter((p) => p.kind === 'word' && !allowed(p.match.word.id)).map((p) => p.text);
      expect([item.text, outside]).toEqual([item.text, []]);
      const late = patternsInLine(item.pieces).filter((p) => p.mnn === null || p.mnn > lesson).map((p) => p.id);
      expect([item.text, late]).toEqual([item.text, []]);
    }
  });

  it.each(LESSONS)('lesson %i: no confusable, focus or answer-only particle offered', (lesson) => {
    for (const item of itemsAt(lesson).filter((i) => i.kind === 'particle')) {
      for (const choice of item.choices.filter((c) => c !== item.answer)) {
        const confusable = drill.CONFUSABLE_GROUPS.some((g) => g.includes(choice) && g.includes(item.answer));
        const never = drill.NEVER_DISTRACTORS.includes(choice) || drill.ANSWER_ONLY.includes(choice);
        const noun = choice === 'の' && drill.followedByNoun(item.pieces, item.blank.index);
        expect([item.text, item.answer, choice, confusable || never || noun]).toEqual([item.text, item.answer, choice, false]);
      }
    }
  });

  it.each(LESSONS)('lesson %i: form choices have distinct signatures', (lesson) => {
    for (const item of itemsAt(lesson).filter((i) => i.kind === 'form')) {
      const blank = drill.formBlank(item.pieces, item.english);
      const group = blank.form.slice(0, blank.form.indexOf(':'));
      const forms = drill.predicateForms(group, blank.lemma, blank.style);
      const ids = item.choices.map((c) => forms.find((f) => (blank.spelling === 'written' ? f.written : f.reading) === c)?.id);
      expect(ids.every((id) => id !== undefined)).toBe(true);
      const signatures = ids.map((id) => {
        const s = drill.FORM_SHAPES[id];
        return `${s.register}|${s.tense}|${s.polarity}|${s.mood}`;
      });
      expect(new Set(signatures).size).toBe(signatures.length);
      expect(new Set(ids.map((id) => drill.FORM_SHAPES[id].register)).size).toBe(1);
      expect(item.hint).not.toBeNull();
    }
  });

  it('takes particle items only from notes lines, and uses them', () => {
    const notes = LESSONS.flatMap(itemsAt).filter((i) => i.source === 'notes');
    expect(notes.length).toBeGreaterThan(0);
    for (const item of notes) {
      expect(item.kind).toBe('particle');
      expect(item.key.startsWith('n:')).toBe(true);
      expect(item.english).toBeNull();
    }
  });

  it('marks pattern examples with the ✦, at most one a session', async () => {
    // Without the corpus sentences and notes lines of three sessions, lesson 4 runs short and falls back.
    const used = sessions.get(4).flat().map((i) => i.key);
    const items = [];
    let exclude = used;
    for (let round = 0; round < 6; round += 1) {
      const more = await service.buildGrammarDrill(4, { seed: 77 + round, exclude, now: NOW });
      items.push(more);
      exclude = [...exclude, ...more.map((i) => i.key)];
    }
    for (const session of [...LESSONS.flatMap((l) => sessions.get(l)), ...items]) {
      const ai = session.filter((i) => i.ai);
      expect(ai.length).toBeLessThanOrEqual(1);
      for (const item of session) expect(item.ai).toBe(item.source === 'example');
      for (const item of ai) expect(item.key).toBe(`e:${item.patternId}`);
    }
    expect(items.flat().some((i) => i.ai)).toBe(true);
  });

  it('puts the missed pattern first when it has an item', () => {
    for (const lesson of LESSONS) {
      for (const items of sessions.get(lesson)) {
        if (items.some((i) => i.patternId === 'ni-target')) expect(items[0].patternId).toBe('ni-target');
      }
    }
  });

  it('Again leaves out the sentences of the session before', async () => {
    const [first] = sessions.get(8);
    const again = await service.buildGrammarDrill(8, { seed: 5, exclude: first.map((i) => i.key), now: NOW });
    expect(again.length).toBeGreaterThan(0);
    for (const item of again) expect(first.map((i) => i.key)).not.toContain(item.key);
  });

  it('says which lessons are ready, without a breakdown', async () => {
    expect(await service.getGrammarDrillReady(1)).toBe(false);
    for (const lesson of LESSONS) expect(await service.getGrammarDrillReady(lesson)).toBe(true);
  });

  it.each([4, 5, 6, 7, 8, 9, 10, 11, 12])('lesson %i: every round has 10 items over many seeds', async (lesson) => {
    const short = [];
    for (let i = 0; i < 25; i += 1) {
      const items = await service.buildGrammarDrill(lesson, { seed: i * 7919 + 1, now: NOW });
      if (items.length !== 10) short.push([i, items.length]);
    }
    expect(short).toEqual([]);
  });

  it('asks every pattern over many rounds, and no corpus sentence in most of them', async () => {
    // A learner with no history and no notes lines: what the seed alone brings.
    await mockDb.runAsync("DELETE FROM practice_log WHERE format = 'grammar'");
    await mockDb.runAsync('DELETE FROM lesson_notes');
    const rounds = 100;
    const patterns = new Set();
    const sentences = new Map();
    for (let i = 0; i < rounds; i += 1) {
      for (const item of await service.buildGrammarDrill(12, { seed: i * 104729 + 7, now: NOW })) {
        patterns.add(item.patternId);
        if (item.key.startsWith('s:')) sentences.set(item.key, (sentences.get(item.key) ?? 0) + 1);
      }
    }
    const askable = ['wa-topic', 'mo-also', 'no-possessive', 'ka-question', 'ni-target', 'to-and', 'kara-made', 'he-direction', 'wo-object', 'de-place', 'ga-subject', 'ya-nado', 'dake', 'yori-comparison', 'masu', 'masenka', 'desu', 'janai', 'adjectives'];
    expect(askable.filter((id) => !patterns.has(id))).toEqual([]);
    expect([...sentences].filter(([, n]) => n > rounds * 0.6)).toEqual([]);
  });

  it('brings other sentences in the rounds after, with the history carried over', async () => {
    const practiceLog = require('../practiceLog');
    const keys = new Set();
    let asked = 0;
    for (let round = 0; round < 10; round += 1) {
      const at = new Date(NOW.getTime() + (round + 1) * 86_400_000);
      for (const item of await service.buildGrammarDrill(12, { seed: round * 31 + 5, now: at })) {
        keys.add(item.key);
        asked += 1;
        await practiceLog.recordPracticeAnswer({ format: 'grammar', wordId: null, patternId: item.patternId, correct: true }, at);
      }
    }
    expect(keys.size).toBeGreaterThan(asked * 0.6);
  });

  it('prints the sessions (for the report)', () => {
    for (const lesson of LESSONS) {
      process.stdout.write(`L${lesson}: ${sessions.get(lesson).map((s) => s.length).join(', ')} items; ` +
        `${sessions.get(lesson)[0].map((i) => `${i.text.slice(0, i.blank.start)}＿${i.text.slice(i.blank.end)} [${i.patternId}/${i.source}]`).join(' | ')}\n`);
    }
  });
});
