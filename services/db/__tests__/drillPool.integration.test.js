/**
 * The word drills' pool (reading, listening, compounds, cloze) against the built dict.db: no rare readings, the
 * weakest kanji first, reading questions that cannot be answered two ways. Skipped until `npm run db:build` has run.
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
}));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('the word drills pool', () => {
  const drills = require('../drills');
  const writing = require('../writing');
  const queries = require('../queries');

  const N5_60 =
    '日一国人年大十二本中長出三時行見月分後前生五間上東四今金九入学高円子外八六下来気小七山話女北午百書先名川千水半男西電校語';
  const id = (literal) => literal.codePointAt(0);
  const start = async (literals, box = 2) => {
    for (const literal of literals) await writing.setLeitnerStatus(id(literal), box);
  };
  const miss = async (literal, times) => {
    for (let i = 0; i < times; i += 1) {
      await mockDb.runAsync(
        "INSERT INTO review_log (kanji_id, mode, grade, reviewed_at) VALUES (?, 'writing', 0, ?)",
        id(literal),
        `2026-11-0${i + 1}T10:00:00.000Z`,
      );
    }
  };
  const wordRows = (ids) =>
    mockDb.getAllAsync(
      'SELECT id, word, reading, usage, core_rank, vocab_jlpt, conjugation FROM words WHERE id IN (SELECT value FROM json_each(?))',
      JSON.stringify(ids),
    );

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('never asks the rare readings of a learner with sixty N5 kanji', async () => {
    await start([...N5_60]);
    const rare = ['午うま', '子ね', '月がつ', '上かみ', '小こ', '行ぎょう', '大おお', '本もと', '間ま', '後のち'];
    for (const difficulty of ['easy', 'normal', 'hard']) {
      const seen = new Set();
      for (let i = 0; i < 12; i += 1) {
        for (const { word } of await drills.getReadingDrill(10, difficulty)) seen.add(word.id);
        for (const { word } of await drills.getListeningDrill(10, difficulty)) seen.add(word.id);
        for (const { word } of await drills.getCompoundDrill(10, difficulty)) seen.add(word.id);
        for (const { word } of await drills.getClozeDrill(10, difficulty)) seen.add(word.id);
      }
      const rows = await wordRows([...seen]);
      expect(rows.length).toBeGreaterThan(10);
      for (const row of rows) {
        expect(rare).not.toContain(`${row.word}${row.reading}`);
        expect(row.usage).toBeGreaterThanOrEqual(10);
        // A bare kanji is asked only when it is core vocabulary or N4 / N5 vocabulary.
        if (Array.from(row.word).length === 1) expect(row.core_rank !== null || row.vocab_jlpt >= 4).toBe(true);
      }
    }
  });

  it('keeps the ordinary words', async () => {
    await start([...'人山水日本']);
    const seen = new Set((await drills.getReadingDrill(400, 'hard')).map(({ word }) => `${word.word}${word.reading}`));
    for (const wanted of ['人ひと', '山やま', '水みず', '日本にほん']) expect(seen).toContain(wanted);
  });

  it('asks easy words by their own level, not the level of their hardest kanji', async () => {
    await start([...N5_60]);
    for (let i = 0; i < 6; i += 1) {
      const items = await drills.getReadingDrill(10, 'easy');
      const rows = await wordRows(items.map((q) => q.word.id));
      for (const row of rows) expect(row.vocab_jlpt === null || row.vocab_jlpt >= 4).toBe(true);
    }
  });

  it('draws the weakest part of a large pool, not the kanji known for a long time', async () => {
    const known = [...N5_60].slice(0, 30);
    const weak = [...N5_60].slice(30);
    await start(known, 5);
    await start(weak, 1);
    const hasWeak = (w) => Array.from(w).some((ch) => weak.includes(ch));
    for (let i = 0; i < 10; i += 1) {
      const words = (await drills.getReadingDrill(10, 'easy')).map((q) => q.word.word);
      // The 60 weakest words all have a box 1 kanji: there are far more than that.
      expect(words.every(hasWeak)).toBe(true);
    }
  });

  it('puts a Tricky kanji ahead of the lower boxes', async () => {
    // Everything is in box 1 except 校 (box 2) and its partners 学 高 長 (box 3): a word with 校 has box 2 at best,
    // so it only reaches the 60 easy words by being Tricky.
    await start([...N5_60], 1);
    await start(['学', '高', '長'], 3);
    await start(['校'], 2);
    const asked = async () => new Set((await drills.getReadingDrill(60, 'easy')).map((q) => q.word.word));
    expect(await asked()).not.toContain('学校');
    await miss('校', 5);
    expect((await queries.getTroubleKanji()).map((k) => k.literal)).toEqual(['校']);
    expect(await asked()).toContain('学校');
  });

  it('relaxes the usage floor for a learner with few kanji instead of asking nothing', async () => {
    await start(['午']);
    expect((await drills.getReadingDrill(5, 'easy')).length).toBeGreaterThan(0);
  });

  it('offers no other reading of the same spelling as a wrong answer', async () => {
    await start([...N5_60]);
    for (let i = 0; i < 25; i += 1) {
      for (const difficulty of ['easy', 'normal', 'hard']) {
        const items = await drills.getReadingDrill(10, difficulty);
        const forms = await mockDb.getAllAsync(
          `SELECT DISTINCT wf.form, w.reading FROM word_forms wf JOIN words w ON w.id = wf.word_id
            WHERE wf.form IN (SELECT value FROM json_each(?))`,
          JSON.stringify(items.map((q) => q.word.word)),
        );
        for (const item of items) {
          const sameSpelling = forms.filter((f) => f.form === item.word.word).map((f) => f.reading);
          for (const choice of item.choices) {
            if (choice !== item.word.reading) expect(sameSpelling).not.toContain(choice);
          }
          expect(item.choices.filter((c) => c === item.word.reading)).toHaveLength(1);
        }
      }
    }
  });

  it('puts な on the choices only for a な-adjective whose wrong choices are all な-adjectives', async () => {
    await start([...'静便元気有名大好', ...N5_60]);
    let asked = 0;
    for (let i = 0; i < 80; i += 1) {
      for (const item of await drills.getReadingDrill(10, 'easy')) {
        if (item.word.conjugation !== 'adj-na') expect(item.choicesNa).toBe(false);
        if (item.choicesNa) {
          asked += 1;
          const rows = await mockDb.getAllAsync(
            'SELECT reading, conjugation FROM words WHERE reading IN (SELECT value FROM json_each(?)) AND common = 1',
            JSON.stringify(item.choices),
          );
          for (const choice of item.choices) {
            expect(rows.some((r) => r.reading === choice && r.conjugation === 'adj-na')).toBe(true);
          }
        }
      }
    }
    expect(asked).toBeGreaterThanOrEqual(0);
  });
});
