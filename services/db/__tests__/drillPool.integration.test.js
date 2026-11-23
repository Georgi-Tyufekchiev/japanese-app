/**
 * The word drills' pool (reading, listening, compounds, cloze) against the built dict.db, per practice source: no rare
 * readings from the started kanji, the learner's own words (less common ones too) from My words and lists, missed
 * words first, then the weakest, and each item's level from its kanji's box. Also the Practice sheet's ready counts
 * and the flashcard practice queues' scope. Skipped until `npm run db:build` has run.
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
  const myWords = require('../myWords');
  const flashcards = require('../flashcards');

  const STARTED = { kind: 'started' };
  const MINE = { kind: 'mine' };
  const ask = (count, source = STARTED, more = {}) => ({ count, source, ...more });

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
      'SELECT id, word, reading, usage, core_rank, vocab_jlpt, conjugation, common FROM words WHERE id IN (SELECT value FROM json_each(?))',
      JSON.stringify(ids),
    );
  const word = async (spelling, reading) => {
    const row = await mockDb.getFirstAsync('SELECT id, common FROM words WHERE word = ? AND reading = ?', spelling, reading);
    if (!row) throw new Error(`${spelling} ${reading} is not in dict.db`);
    return row;
  };
  /** A word card (or an English -> Japanese card) not due until next year, with the given stability. */
  const card = (kind, refId, stability) =>
    mockDb.runAsync(
      `INSERT INTO srs_cards (kind, ref_id, repetition, interval, due_date, lapses, created_at, last_reviewed_at, stability, difficulty, state)
       VALUES (?, ?, 3, 30, '2099-01-01', 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', ?, 5, 2)`,
      kind,
      refId,
      stability,
    );

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  describe('started kanji', () => {
    it('never asks the rare readings of a learner with sixty N5 kanji, at every level', async () => {
      // A third of the kanji in each of Starting, Confident and Mastered, so items come at every level.
      const kanji = [...N5_60];
      await start(kanji.slice(0, 20), 1);
      await start(kanji.slice(20, 40), 3);
      await start(kanji.slice(40), 5);
      const rare = ['午うま', '子ね', '月がつ', '上かみ', '小こ', '行ぎょう', '大おお', '本もと', '間ま', '後のち'];
      const seen = new Set();
      for (let i = 0; i < 12; i += 1) {
        for (const { word } of await drills.getReadingDrill(ask(10))) seen.add(word.id);
        for (const { word } of await drills.getListeningDrill(ask(10))) seen.add(word.id);
        for (const { word } of await drills.getCompoundDrill(ask(10))) seen.add(word.id);
        for (const { word } of await drills.getClozeDrill(ask(10))) seen.add(word.id);
      }
      // The whole pool too, not only its head.
      for (const { word } of await drills.getReadingDrill(ask(200))) seen.add(word.id);
      const rows = await wordRows([...seen]);
      expect(rows.length).toBeGreaterThan(10);
      for (const row of rows) {
        expect(rare).not.toContain(`${row.word}${row.reading}`);
        expect(row.common).toBe(1);
        expect(row.usage).toBeGreaterThanOrEqual(10);
        expect(Array.from(row.word).length).toBeLessThanOrEqual(6);
        // A bare kanji is asked only when it is core vocabulary or N4 / N5 vocabulary.
        if (Array.from(row.word).length === 1) expect(row.core_rank !== null || row.vocab_jlpt >= 4).toBe(true);
      }
    });

    it('keeps the ordinary words', async () => {
      await start([...'人山水日本']);
      const seen = new Set((await drills.getReadingDrill(ask(400))).map(({ word }) => `${word.word}${word.reading}`));
      for (const wanted of ['人ひと', '山やま', '水みず', '日本にほん']) expect(seen).toContain(wanted);
    });

    it('draws the weakest part of a large pool, not the kanji known for a long time', async () => {
      const known = [...N5_60].slice(0, 30);
      const weak = [...N5_60].slice(30);
      await start(known, 5);
      await start(weak, 1);
      const hasWeak = (w) => Array.from(w).some((ch) => weak.includes(ch));
      for (let i = 0; i < 5; i += 1) {
        for (const drill of [drills.getReadingDrill, drills.getListeningDrill, drills.getCompoundDrill]) {
          const words = (await drill(ask(10))).map((q) => q.word.word);
          expect(words.length).toBe(10);
          expect(words.every(hasWeak)).toBe(true);
        }
        const cloze = await drills.getClozeDrill(ask(10));
        expect(cloze.every((q) => weak.includes(q.target.literal))).toBe(true);
      }
    });

    it('puts a Tricky kanji ahead of the lower boxes', async () => {
      // Everything is in box 1 except 校 (box 2) and its partners 学 高 長 (box 3): a word with 校 has box 2 at best,
      // so it only reaches the 60 weakest words by being Tricky.
      await start([...N5_60], 1);
      await start(['学', '高', '長'], 3);
      await start(['校'], 2);
      const asked = async () => new Set((await drills.getReadingDrill(ask(60))).map((q) => q.word.word));
      expect(await asked()).not.toContain('学校');
      await miss('校', 5);
      expect((await queries.getTroubleKanji()).map((k) => k.literal)).toEqual(['校']);
      expect(await asked()).toContain('学校');
    });

    it('relaxes the usage floor for a learner with few kanji instead of asking nothing', async () => {
      await start(['午']);
      expect((await drills.getReadingDrill(ask(5))).length).toBeGreaterThan(0);
    });

    it('asks the preferred (missed) words first, in their order, and never an excluded one', async () => {
      await start([...N5_60]);
      const pool = (await drills.getReadingDrill(ask(200))).map((q) => q.word.id);
      expect(pool.length).toBeGreaterThan(50);
      const prefer = [pool[pool.length - 1], pool[pool.length - 7], pool[pool.length - 3]];
      const exclude = pool.slice(0, 20);
      for (const drill of [drills.getReadingDrill, drills.getListeningDrill]) {
        const items = await drill(ask(10, STARTED, { prefer, exclude }));
        expect(items.slice(0, 3).map((q) => q.word.id)).toEqual(prefer);
        for (const item of items) expect(exclude).not.toContain(item.word.id);
      }
      // A preferred word the source can't ask (here a kana-only word) is simply not there.
      const kana = await word('これ', 'これ');
      const items = await drills.getReadingDrill(ask(5, STARTED, { prefer: [kana.id, prefer[0]] }));
      expect(items[0].word.id).toBe(prefer[0]);

      const compounds = (await drills.getCompoundDrill(ask(200))).map((q) => q.word.id);
      const missedCompound = compounds[compounds.length - 1];
      expect((await drills.getCompoundDrill(ask(3, STARTED, { prefer: [missedCompound] })))[0].word.id).toBe(missedCompound);

      const school = await word('学校', 'がっこう');
      const [first] = await drills.getClozeDrill(ask(3, STARTED, { prefer: [school.id] }));
      expect(first.word.id).toBe(school.id);
      expect((await drills.getClozeDrill(ask(50, STARTED, { exclude: [school.id] }))).map((q) => q.word.id)).not.toContain(school.id);
    });

    it('offers no other reading of the same spelling as a wrong answer', async () => {
      const kanji = [...N5_60];
      await start(kanji.slice(0, 30), 1);
      await start(kanji.slice(30), 5);
      for (let i = 0; i < 25; i += 1) {
        const items = await drills.getReadingDrill(ask(30));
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
    });

    it('puts な on the choices only for a な-adjective whose wrong choices are all な-adjectives', async () => {
      await start([...'静便元気有名大好', ...N5_60]);
      for (let i = 0; i < 40; i += 1) {
        for (const item of await drills.getReadingDrill(ask(20))) {
          if (item.word.conjugation !== 'adj-na') expect(item.choicesNa).toBe(false);
          if (item.choicesNa) {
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
    });
  });

  describe('level', () => {
    it("follows the weakest kanji's box: New to Familiar easy, Confident normal, Strong and Mastered hard", async () => {
      const student = await word('学生', 'がくせい');
      const levelOf = async () => {
        const reading = (await drills.getReadingDrill(ask(200))).find((q) => q.word.id === student.id);
        const compound = (await drills.getCompoundDrill(ask(200))).find((q) => q.word.id === student.id);
        expect(reading.level).toBe(compound.level);
        return reading.level;
      };
      await start(['学', '生'], 5);
      expect(await levelOf()).toBe('hard');
      await start(['生'], 4);
      expect(await levelOf()).toBe('hard');
      await start(['生'], 3);
      expect(await levelOf()).toBe('normal');
      await start(['学'], 2);
      expect(await levelOf()).toBe('easy');
      await start(['学'], 1);
      expect(await levelOf()).toBe('easy');
    });

    it("takes a cloze item's level from the hidden kanji's box", async () => {
      await start([...'日本人大中年月山川水'], 1);
      await start([...'学生先'], 5);
      const items = await drills.getClozeDrill(ask(13));
      expect(items.length).toBeGreaterThan(4);
      for (const item of items) {
        expect(item.level).toBe([...'学生先'].includes(item.target.literal) ? 'hard' : 'easy');
        if (item.level === 'easy') {
          const lookalikes = new Set(item.target.lookalikeIds);
          for (const choice of item.choices) {
            if (choice !== item.target.literal) expect(lookalikes.has(choice.codePointAt(0))).toBe(false);
          }
        }
      }
    });

    it('builds easy reading questions from other words, hard ones from the kanji read another way', async () => {
      const kanji = [...N5_60];
      await start(kanji, 1);
      const easy = await drills.getReadingDrill(ask(20));
      expect(easy.every((q) => q.level === 'easy')).toBe(true);
      await start(kanji, 5);
      const hard = await drills.getReadingDrill(ask(20));
      expect(hard.every((q) => q.level === 'hard')).toBe(true);
      for (const item of [...easy, ...hard]) expect(new Set(item.choices).size).toBe(item.choices.length);
    });
  });

  describe('My words and lists', () => {
    it("asks My words, less common words included, the word's own weakest card first", async () => {
      await start([...'二倍学生日本']);
      const double = await word('二倍', 'にばい');
      const student = await word('学生', 'がくせい');
      const japan = await word('日本', 'にほん');
      const kana = await word('これ', 'これ');
      expect(double.common).toBe(0);
      await myWords.addMyWords([double.id, student.id, japan.id, kana.id]);
      await card('word', student.id, 40);
      await card('word', japan.id, 10);

      // 二倍 has no card (0), 日本 a weaker one than 学生; これ has no kanji, so no drill asks it.
      const reading = await drills.getReadingDrill(ask(10, MINE));
      expect(reading.map((q) => q.word.id)).toEqual([double.id, japan.id, student.id]);
      const compounds = await drills.getCompoundDrill(ask(10, MINE));
      expect(compounds.map((q) => q.word.id)).toEqual([double.id, japan.id, student.id]);
      const cloze = await drills.getClozeDrill(ask(10, MINE));
      expect(cloze.map((q) => q.word.id)).toEqual([double.id, japan.id, student.id]);
      // Four words are needed for listening.
      expect(await drills.getListeningDrill(ask(10, MINE))).toEqual([]);

      // The started source never asks a less common word.
      const started = new Set((await drills.getReadingDrill(ask(200))).map((q) => q.word.id));
      expect(started.has(double.id)).toBe(false);
      expect(started.has(student.id)).toBe(true);

      // Missed first, even ahead of a weaker card.
      expect((await drills.getReadingDrill(ask(10, MINE, { prefer: [student.id] })))[0].word.id).toBe(student.id);
    });

    it('asks My words whose kanji are not started in readings, but writes and hides only started kanji', async () => {
      await start(['日']);
      const japan = await word('日本', 'にほん');
      const library = await word('図書館', 'としょかん');
      await myWords.addMyWords([japan.id, library.id]);
      const reading = await drills.getReadingDrill(ask(10, MINE));
      expect(reading.map((q) => q.word.id).sort()).toEqual([japan.id, library.id].sort());
      // 図書館 has no started kanji: New, so easy; so is 日本 with 本 not started.
      expect(reading.every((q) => q.level === 'easy')).toBe(true);
      expect(await drills.getCompoundDrill(ask(10, MINE))).toEqual([]);
      const cloze = await drills.getClozeDrill(ask(10, MINE));
      expect(cloze.map((q) => [q.word.id, q.target.literal])).toEqual([[japan.id, '日']]);
    });

    it("asks only the chosen lists' words", async () => {
      await start([...N5_60]);
      const student = await word('学生', 'がくせい');
      const school = await word('学校', 'がっこう');
      const japan = await word('日本', 'にほん');
      const a = await queries.createCustomList('A');
      const b = await queries.createCustomList('B');
      await queries.addWordsToList(a, [student.id, school.id]);
      await queries.addWordsToList(b, [japan.id]);
      await myWords.addMyWords([student.id, school.id, japan.id]);
      const ids = async (source) => (await drills.getReadingDrill(ask(10, source))).map((q) => q.word.id).sort();
      expect(await ids({ kind: 'lists', listIds: [a] })).toEqual([student.id, school.id].sort());
      expect(await ids({ kind: 'lists', listIds: [a, b] })).toEqual([student.id, school.id, japan.id].sort());
      expect(await ids({ kind: 'lists', listIds: [9999] })).toEqual([]);
    });
  });

  describe('ready counts', () => {
    it('counts nothing before any kanji is started', async () => {
      expect(await drills.getPracticeReady(STARTED)).toEqual({
        flashcards: 0,
        produce: 0,
        reading: 0,
        listening: 0,
        cloze: 0,
        compounds: 0,
      });
    });

    it('counts what each format can ask, at most 50, the same as the drills give', async () => {
      await start([...N5_60]);
      const ready = await drills.getPracticeReady(STARTED);
      expect(ready.reading).toBe(50);
      expect(ready.listening).toBe(50);
      expect(ready.compounds).toBe(50);
      // Each kanji and each word once: fewer than the pool.
      expect(ready.cloze).toBeGreaterThan(10);
      expect(ready.cloze).toBeLessThanOrEqual(50);
      expect(ready.flashcards).toBe(0);
      expect(ready.produce).toBe(0);

      await start(['二', '倍']);
      const double = await word('二倍', 'にばい');
      const student = await word('学生', 'がくせい');
      await myWords.addMyWords([double.id, student.id]);
      await card('word', student.id, 20);
      await card('wordprod', student.id, 8);
      expect(await drills.getPracticeReady(MINE)).toEqual({
        flashcards: 1,
        produce: 1,
        reading: 2,
        listening: 0,
        cloze: 2,
        compounds: 2,
      });
      // English -> Japanese cards are never the started kanji's.
      expect((await drills.getPracticeReady(STARTED)).produce).toBe(0);
    });
  });

  describe('flashcard practice scope', () => {
    it("takes the source's cards, the weakest first when asked", async () => {
      await start([...'日本学生月']);
      const student = await word('学生', 'がくせい');
      const japan = await word('日本', 'にほん');
      await myWords.addMyWords([student.id, japan.id]);
      await card('word', student.id, 30);
      await card('word', japan.id, 5);
      await card('kanji', id('日'), 50);
      await card('kanji', id('月'), 2);
      await card('wordprod', student.id, 9);
      await card('wordprod', japan.id, 3);
      const list = await queries.createCustomList('L');
      await queries.addWordsToList(list, [student.id]);
      await queries.addKanjiToList(list, [id('日')]);
      const now = new Date(2026, 10, 23, 12);
      const keys = async (scope) =>
        (await flashcards.getFlashcardPracticeQueue([], 20, now, 'main', { scope, weakest: true })).map((c) => `${c.kind}:${c.label}`);

      expect(await keys(STARTED)).toEqual(['kanji:月', 'kanji:日']);
      expect(await keys(MINE)).toEqual(['word:日本', 'word:学生']);
      expect(await keys({ kind: 'lists', listIds: [list] })).toEqual(['word:学生', 'kanji:日']);

      const produce = async (scope) =>
        (await flashcards.getProductionPracticeQueue([], 20, now, 'all', { scope })).map((c) => c.label);
      expect(await produce(STARTED)).toEqual([]);
      expect(await produce(MINE)).toEqual(['日本', '学生']);
      expect(await produce({ kind: 'lists', listIds: [list] })).toEqual(['学生']);
    });
  });

  describe('settings', () => {
    it('reads an old difficulty as the defaults and remembers the source, formats and count', async () => {
      const defaults = {
        source: { kind: 'started' },
        formats: ['flashcards', 'produce', 'reading', 'listening', 'cloze', 'compounds'],
        count: 20,
      };
      expect(await drills.getDrillSettings()).toEqual(defaults);
      await mockDb.runAsync(
        `INSERT INTO settings (key, value, updated_at) VALUES ('drills', '{"difficulty":"hard"}', '2026-01-01T00:00:00.000Z')`,
      );
      expect(await drills.getDrillSettings()).toEqual(defaults);

      const list = await queries.createCustomList('Kitchen');
      await queries.addWordsToList(list, [(await word('学生', 'がくせい')).id]);
      const empty = await queries.createCustomList('Empty');
      await drills.updateDrillSettings({ source: { kind: 'lists', listIds: [list, empty, 9999, list] }, formats: ['cloze', 'reading', 'x'], count: 10 });
      expect(await drills.getDrillSettings()).toEqual({ source: { kind: 'lists', listIds: [list] }, formats: ['reading', 'cloze'], count: 10 });
      const stored = JSON.parse((await mockDb.getFirstAsync("SELECT value FROM settings WHERE key = 'drills'")).value);
      expect(stored.difficulty).toBeUndefined();

      // No list left: My words.
      await queries.deleteCustomList(list);
      expect((await drills.getDrillSettings()).source).toEqual({ kind: 'mine' });
    });
  });
});
