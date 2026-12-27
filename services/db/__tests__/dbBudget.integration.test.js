/**
 * Statement budgets of the hot database paths on a seeded learner (docs/db-performance.md D0): about two years of use
 * against the built dict.db. Counts statements only, never times, so it is not flaky: on the phone every statement is
 * a round trip to expo-sqlite's thread, in Onigi Reader a message to the worker. Each step of the plan lowers its own
 * path's budget to what it reached (and never raises one). The paths' answers are also compared with the capture in
 * fixtures/dbBudgetCapture.json, so a step that only changes how a result is computed shows it did not change it
 * (`UPDATE_DB_CAPTURE=1 npx jest dbBudget` rewrites the capture; do that only when an answer is meant to change).
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
const { seedLearner } = require('../__testSupport__/seedLearner');
const { runBudgetPaths } = require('../__testSupport__/budgetPaths');
const { sqliteAgreesWithJsZone } = require('../__testSupport__/zoneCheck');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

/**
 * At most this many statements per path (D0 set them to what the paths take today; D1-D4 lower them).
 * The names are those of budgetPaths.js.
 */
const BUDGETS = {
  getTodayPlan: 16,
  // 12 since the Kanji queue holds kanji only (22 Nov 2026): the seed's new word cards of today no longer use up its
  // new allowance, so the one query for new kanji runs (it was skipped while the allowance was 0).
  'getTodayPlan (English → Japanese off)': 12,
  'getTodayPlan (review limit 100)': 16,
  getJourney: 17,
  'getFlashcardQueue (main)': 5,
  // 10 since the Words queue no longer asks for the Kanji queue's (always empty) English -> Japanese plan (24 Nov 2026).
  'getFlashcardQueue (mine)': 10,
  replayFlashcardsAfterSync: 9,
  replayWritingAfterSync: 7,
  // 18 since the practice log (docs/practice.md 5, 23 Nov 2026): one more table to read. Today's practised count rides
  // in the plan's done-today statement, so getTodayPlan keeps its 16.
  createUserDataSnapshot: 18,
  // 44 since list words join My words after a restore or a sync (one statement in the same transaction).
  importUserDataFromJson: 44,
  // A sync storing only what changed (24 Nov 2026): 16 rows written. Its three snapshot reads (before, in the
  // transaction, the reply) are 54 of these. The full rewrite, every sync's way before, took 103 statements and wrote
  // 132,926 rows; it is the fallback now (107: the replay mark, the tombstone pruning).
  'mergeAndApply (a peer adds 5 reviews)': 78,
  'mergeAndApply (a peer adds 5 reviews; full rewrite)': 107,
  'getWordKnowledge (2000 words)': 1,
  countKnownWords: 1,
  'setWordsKnown (100 words)': 3,
  // The lesson page of the busiest lesson (5 patterns), cold: 54 statements before they were batched (lesson page fix, 19 Nov 2026).
  // One more since 27 Dec 2026: which of its words are in My words already (`wordsToAdd`).
  'getLessonPage (lesson 11)': 15,
  // What the Lessons tab's hub reads (words by id only, the kanji counted in one statement).
  'getLessonSummary (lesson 11)': 6,
  // Today keeps one count besides the plan, Tricky kanji; the lesson block, the grammar reminder and the saved-lines
  // count left Today on 22 Nov 2026 (the learner: kanji and words first).
  "Today's quiet row (Tricky kanji)": 1,
  // The Review tab's queue rows (24 Nov 2026): one flashcardDay for both decks, the settings, FSRS parameters and the
  // writing day's counts read once, the slipping count from the queues built. The tab's old loads took 22 and 23.
  getReviewQueues: 14,
  'getReviewQueues (review limit 100)': 14,
  // The new cards alone; it built the whole Words queue before (11 with the settings read).
  'getExtraNewFlashcards (mine, 5)': 2,
  // Only the chosen formats' pools, once: 14 and 18 when the session counted every format first (getPracticeReady).
  'buildPracticeSession (started kanji, all formats but Fill the gap)': 9,
  'buildPracticeSession (My words, flashcards and readings)': 5,
  // Corpus breakdowns kept per database: 6 and 5 when every visit broke the sentences down again.
  'getWordExamples (seen before)': 3,
  'getPatternExamples (seen before)': 3,
  // The lesson grammar drill of 30 Nov 2026 (docs/grammar-drill.md), cold: the course vocabulary in 5 statements, the
  // misses and last answers, the notes lines, the picked sentences, one breakdown of all of them, the slot check of the
  // notes lines and examples (about 150 ms on node). The lesson page's button needs the vocabulary alone (about 16 ms).
  'buildGrammarDrill (lesson 12)': 14,
  'getGrammarDrillReady (lesson 12)': 5,
};

const CAPTURE = path.join(__dirname, 'fixtures', 'dbBudgetCapture.json');

/** A queue's cards as stable keys: what the queue holds, in order. */
const queueKeys = (queue) => ({
  due: queue.due.map((c) => `${c.kind}:${c.refId}${c.produce ? ':produce' : ''}`),
  fresh: queue.fresh.map((c) => `${c.kind}:${c.refId}${c.produce ? ':produce' : ''}`),
  waiting: queue.waiting,
});

/** The lesson page as stable keys: what it shows, in order (the pieces of a line are not compared). */
const lessonAnswer = (page) => ({
  summary: page.summary,
  words: page.words.map((w) => `${w.word.id}:${w.source}:${w.knowledge}`),
  kanji: page.kanji.map((k) => `${k.kanji.literal}:${k.statusName}`),
  lines: page.lines.map((l) => `${l.patternId}|${l.source}|${l.example.breakdown.text}|${l.example.highlight}`),
});

(hasDictionary ? describe : describe.skip)('database statement budgets', () => {
  jest.setTimeout(300000);
  let seed;
  let rows;

  beforeAll(async () => {
    mockDb = createNodeDatabase();
    seed = await seedLearner(mockDb);
    // The capture is of the whole writing queue: the seed forgot more today than a day relearns (rules.md 5).
    await require('../writing').updateWritingSettings({ relearnPerDay: 0 });
    rows = await runBudgetPaths(seed, mockDb, (db) => {
      mockDb = db;
    });
  });

  it('seeds the learner of the plan (about 56,600 reviews)', () => {
    expect(seed.counts).toMatchObject({ cards: 4875, writing: 1200, productionCards: 175 });
    expect(seed.counts.reviews).toBeGreaterThan(55000);
    expect(seed.counts.reviews).toBeLessThan(58000);
  });

  it('keeps every path within its statement budget', () => {
    const over = rows.filter((r) => !(r.name in BUDGETS) || r.statements > BUDGETS[r.name]);
    expect(over.map((r) => `${r.name}: ${r.statements} > ${BUDGETS[r.name]}`)).toEqual([]);
    expect(Object.keys(BUDGETS).sort()).toEqual(rows.map((r) => r.name).sort());
  });

  // Under a TZ= override on Windows SQLite keeps the default zone (zoneCheck.js): only this check is skipped there.
  (sqliteAgreesWithJsZone() ? it : it.skip)('gives the answers of the capture', () => {
    const by = (name) => rows.find((r) => r.name === name).result;
    const answers = {
      plan: by('getTodayPlan'),
      planWithoutProduction: by('getTodayPlan (English → Japanese off)'),
      planWithLimit: by('getTodayPlan (review limit 100)'),
      journey: by('getJourney'),
      mainQueue: queueKeys(by('getFlashcardQueue (main)')),
      mineQueue: queueKeys(by('getFlashcardQueue (mine)')),
      replayed: { flashcards: by('replayFlashcardsAfterSync'), writing: by('replayWritingAfterSync') },
      knownWords: by('countKnownWords'),
      knowledge: [...by('getWordKnowledge (2000 words)').entries()],
      imported: by('importUserDataFromJson'),
      lessonPage: lessonAnswer(by('getLessonPage (lesson 11)')),
      lessonSummary: (({ patterns, ...rest }) => rest)(by('getLessonSummary (lesson 11)')),
      quietRows: by("Today's quiet row (Tricky kanji)"),
    };
    const json = JSON.parse(JSON.stringify(answers));
    if (process.env.UPDATE_DB_CAPTURE === '1' || !fs.existsSync(CAPTURE)) {
      fs.mkdirSync(path.dirname(CAPTURE), { recursive: true });
      fs.writeFileSync(CAPTURE, `${JSON.stringify(json, null, 1)}\n`);
    }
    expect(json).toEqual(JSON.parse(fs.readFileSync(CAPTURE, 'utf8').replace(/\r\n/g, '\n')));
  });
});
