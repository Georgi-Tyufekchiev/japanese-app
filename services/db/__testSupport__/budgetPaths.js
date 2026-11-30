/**
 * The hot paths of docs/db-performance.md section 1, run on the seeded learner (seedLearner.js), shared by the
 * statement budget test (__tests__/dbBudget.integration.test.js) and the bench (scripts/db-bench.js).
 *
 * Each path is { name, prepare?(ctx), run(ctx, prepared) }. `prepare` is not counted or timed. `ctx.use(db)` points the
 * mocked `connection` at another database (the import path builds a fresh one); `ctx.counter` counts the statements of
 * whatever database is in use.
 *
 * Needs the caller to mock '../connection' (`getDatabase: () => <the current database>`) as the integration tests do.
 */
const { createNodeDatabase } = require('./nodeDatabase');
const { countStatements, NOW } = require('./seedLearner');
const { cloneDatabase } = require('./syncPaths');

/** Words asked about by the `getWordKnowledge` path: main-deck words, most of them with cards. */
const KNOWLEDGE_WORDS = 2000;

/** The lesson the page path loads: the one with the most patterns and corpus searches. */
const LESSON = 11;

/** The started-kanji practice session's formats: all but Fill the gap (see its path). */
const SESSION_FORMATS = ['flashcards', 'produce', 'reading', 'listening', 'compounds'];

/** A word with a full set of stored sentences, for the example paths (the first such word, by id). */
async function exampleWord(db) {
  const row = await db.getFirstAsync('SELECT word_id FROM sentence_words GROUP BY word_id HAVING COUNT(*) >= 12 ORDER BY word_id LIMIT 1');
  return row.word_id;
}

/**
 * A typical sync (docs/sync.md, "How it works"): the other device, which had the same data, adds a handful (three
 * kanji card reviews, two writing reviews, a note); this device merges its snapshot. Runs on a copy of the seed whose
 * memories are their logs' replays, as after the last sync. Returns the snapshot to merge; `ctx.use` is left on the copy.
 */
async function prepareSync(ctx) {
  const { flashcards, writing, backup, queries } = services();
  const device = cloneDatabase(ctx.seeded);
  ctx.use(device);
  await writing.replayWritingAfterSync();
  await flashcards.replayFlashcardsAfterSync();
  await device.execAsync("CREATE TABLE IF NOT EXISTS device_state (key TEXT PRIMARY KEY, value TEXT NOT NULL); DELETE FROM device_state WHERE key = 'replayAllOnSync';");
  const peer = cloneDatabase(device);
  ctx.use(peer);
  const cards = await peer.getAllAsync("SELECT ref_id FROM srs_cards WHERE kind = 'kanji' ORDER BY ref_id LIMIT 3");
  for (const card of cards) await flashcards.recordFlashcardReview('kanji', card.ref_id, 'good', { now: NOW });
  await writing.recordWritingReview(cards[0].ref_id, false, { now: NOW.toISOString() });
  await writing.recordWritingReview(cards[1].ref_id, true, { now: NOW.toISOString() });
  await queries.saveKanjiNote(cards[2].ref_id, 'from the iPad');
  const snapshot = await backup.createUserDataSnapshot();
  ctx.use(device);
  return snapshot;
}

function services() {
  return {
    today: require('../today'),
    journey: require('../journey'),
    flashcards: require('../flashcards'),
    writing: require('../writing'),
    backup: require('../backup'),
    syncApply: require('../syncApply'),
    wordStates: require('../wordStates'),
    lesson: require('../lesson'),
    grammar: require('../grammar'),
    queries: require('../queries'),
    savedLines: require('../savedLines'),
    reviewQueues: require('../reviewQueues'),
    practice: require('../practice'),
    examples: require('../examples'),
    grammarDrill: require('../grammarDrill'),
    breakdown: require('../breakdown'),
  };
}

function budgetPaths(seed) {
  const s = () => services();
  return [
    { name: 'getTodayPlan', run: async () => s().today.getTodayPlan(NOW) },
    {
      name: 'getTodayPlan (English → Japanese off)',
      prepare: async () => s().flashcards.updateFlashcardSettings({ productionCards: false }),
      run: async () => s().today.getTodayPlan(NOW),
      after: async () => s().flashcards.updateFlashcardSettings({ productionCards: true }),
    },
    {
      name: 'getTodayPlan (review limit 100)',
      prepare: async () => s().flashcards.updateFlashcardSettings({ maxReviewsPerDay: 100 }),
      run: async () => s().today.getTodayPlan(NOW),
      after: async () => s().flashcards.updateFlashcardSettings({ maxReviewsPerDay: 0 }),
    },
    { name: 'getJourney', run: async () => s().journey.getJourney(NOW) },
    {
      name: 'getFlashcardQueue (main)',
      run: async () => s().flashcards.getFlashcardQueue(await s().flashcards.getFlashcardSettings(), NOW, 'main'),
    },
    {
      name: 'getFlashcardQueue (mine)',
      run: async () => s().flashcards.getFlashcardQueue(await s().flashcards.getFlashcardSettings(), NOW, 'mine'),
    },
    { name: 'replayFlashcardsAfterSync', run: async () => s().flashcards.replayFlashcardsAfterSync() },
    { name: 'replayWritingAfterSync', run: async () => s().writing.replayWritingAfterSync() },
    { name: 'createUserDataSnapshot', run: async () => s().backup.createUserDataSnapshot() },
    {
      name: 'importUserDataFromJson',
      prepare: async (ctx) => {
        const json = JSON.stringify(await s().backup.createUserDataSnapshot());
        ctx.use(createNodeDatabase());
        return json;
      },
      run: async (ctx, json) => s().backup.importUserDataFromJson(json),
      after: async (ctx) => ctx.use(ctx.seeded),
    },
    {
      name: 'mergeAndApply (a peer adds 5 reviews)',
      prepare: prepareSync,
      run: async (ctx, remote) => s().syncApply.mergeAndApply(remote, { now: NOW, fallback: false }),
      after: async (ctx) => ctx.use(ctx.seeded),
    },
    {
      // The same, stored as a restore stores (the diff's fallback): every table rewritten, every memory replayed.
      name: 'mergeAndApply (a peer adds 5 reviews; full rewrite)',
      prepare: prepareSync,
      run: async (ctx, remote) => s().syncApply.mergeAndApply(remote, { now: NOW, store: 'replace' }),
      after: async (ctx) => ctx.use(ctx.seeded),
    },
    {
      name: `getWordKnowledge (${KNOWLEDGE_WORDS} words)`,
      run: async () => s().wordStates.getWordKnowledge(seed.mainWords.slice(0, KNOWLEDGE_WORDS)),
    },
    {
      // Cold: the corpus candidates are kept per database, so each run starts without them.
      name: `getLessonPage (lesson ${LESSON})`,
      prepare: async () => s().grammar.clearCorpusCandidates(),
      run: async () => s().lesson.getLessonPage(LESSON),
    },
    // What the Lessons tab's hub reads: the counts of the page without the page.
    { name: `getLessonSummary (lesson ${LESSON})`, run: async () => s().lesson.getLessonSummary(LESSON) },
    {
      // The Review tab's queue rows (lists read by the tab already): one day, the settings and counts read once.
      name: 'getReviewQueues',
      run: async () => s().reviewQueues.getReviewQueues([], NOW),
    },
    {
      name: 'getReviewQueues (review limit 100)',
      prepare: async () => s().flashcards.updateFlashcardSettings({ maxReviewsPerDay: 100 }),
      run: async () => s().reviewQueues.getReviewQueues([], NOW),
      after: async () => s().flashcards.updateFlashcardSettings({ maxReviewsPerDay: 0 }),
    },
    {
      // "Learn more new cards" and the summary's check: the new cards alone.
      name: 'getExtraNewFlashcards (mine, 5)',
      run: async () => s().flashcards.getExtraNewFlashcards(await s().flashcards.getFlashcardSettings(), 5, NOW, 'mine'),
    },
    {
      // Only the chosen formats' pools, once (random order: the answer is not compared). Fill the gap is left out: its
      // statements depend on which words the random order picks (a word with no usable sentence skips the ranking).
      name: 'buildPracticeSession (started kanji, all formats but Fill the gap)',
      run: async () =>
        s().practice.buildPracticeSession({ source: { kind: 'started' }, formats: SESSION_FORMATS, count: 20 }, NOW, 1),
    },
    {
      name: 'buildPracticeSession (My words, flashcards and readings)',
      run: async () =>
        s().practice.buildPracticeSession({ source: { kind: 'mine' }, formats: ['flashcards', 'reading'], count: 20 }, NOW, 1),
    },
    {
      // A word page or card back seen again: its sentences' breakdowns are kept per database.
      name: 'getWordExamples (seen before)',
      prepare: async (ctx) => {
        const id = await exampleWord(ctx.seeded);
        await s().examples.getWordExamples(id, 12);
        return id;
      },
      run: async (ctx, id) => s().examples.getWordExamples(id, 12),
    },
    {
      name: 'getPatternExamples (seen before)',
      prepare: async () => {
        const pattern = require('../../../utils/grammarPatterns').GRAMMAR_PATTERNS[0];
        await s().grammar.getPatternExamples(pattern);
        return pattern;
      },
      run: async (ctx, pattern) => s().grammar.getPatternExamples(pattern),
    },
    {
      // The lesson grammar drill of the last lesson with words, cold: no breakdown kept from before.
      name: 'buildGrammarDrill (lesson 12)',
      prepare: async () => s().breakdown.clearCorpusBreakdowns(),
      run: async () => s().grammarDrill.buildGrammarDrill(12, { seed: 1, now: NOW }),
    },
    // The lesson page's button: is there a drill (nothing broken down).
    { name: 'getGrammarDrillReady (lesson 12)', run: async () => s().grammarDrill.getGrammarDrillReady(12) },
    {
      // Today's one count that is not the plan: the Tricky kanji row.
      name: "Today's quiet row (Tricky kanji)",
      run: async () => ({ tricky: await s().queries.countTroubleKanji() }),
    },
    { name: 'countKnownWords', run: async () => s().wordStates.countKnownWords() },
    {
      // Marks 100 words known, then puts back the marks they had (the seed has some).
      name: 'setWordsKnown (100 words)',
      prepare: async (ctx) => {
        const json = JSON.stringify(seed.mainWords.slice(0, 100));
        const before = await ctx.seeded.getAllAsync(
          'SELECT word_id, state, updated_at FROM word_states WHERE word_id IN (SELECT value FROM json_each(?))',
          json,
        );
        return { json, before };
      },
      run: async (ctx, { json }) => s().wordStates.setWordsKnown(JSON.parse(json), true, NOW),
      after: async (ctx, { json, before }) => {
        await ctx.seeded.runAsync('DELETE FROM word_states WHERE word_id IN (SELECT value FROM json_each(?))', json);
        for (const row of before) {
          await ctx.seeded.runAsync(
            'INSERT INTO word_states (word_id, state, updated_at) VALUES (?, ?, ?)',
            row.word_id,
            row.state,
            row.updated_at,
          );
        }
      },
    },
  ];
}

/**
 * Runs every path once (`repeat` times for the time, which is the median; statements are those of the last run).
 * `setDatabase(db)` is how the caller's mocked connection is pointed at a database.
 * Returns [{ name, ms, statements, rowsWritten, result }].
 */
async function runBudgetPaths(seed, seededDb, setDatabase, { repeat = 1 } = {}) {
  const counter = countStatements(seededDb);
  const ctx = {
    seeded: counter.db,
    counter,
    use(db) {
      // Counting is per database: a fresh one gets its own counter.
      if (db === counter.db) {
        current.counter = counter;
        setDatabase(counter.db);
        return;
      }
      current.counter = countStatements(db);
      setDatabase(current.counter.db);
    },
  };
  const current = { counter };
  setDatabase(counter.db);
  const rows = [];
  for (const path of budgetPaths(seed)) {
    if (process.env.DB_BENCH_ONLY && !path.name.includes(process.env.DB_BENCH_ONLY)) continue;
    let times = [];
    let statements = 0;
    let rowsWritten = 0;
    let result;
    for (let i = 0; i < repeat; i += 1) {
      const prepared = path.prepare ? await path.prepare(ctx) : undefined;
      current.counter.reset();
      // Rows inserted, updated or deleted (node:sqlite's count for the connection), as the bench prints them.
      const changes = () => current.counter.db._sqlite.prepare('SELECT total_changes() AS n').get().n;
      const changesBefore = changes();
      const started = process.hrtime.bigint();
      result = await path.run(ctx, prepared);
      times.push(Number(process.hrtime.bigint() - started) / 1e6);
      statements = current.counter.count();
      rowsWritten = changes() - changesBefore;
      if (path.after) await path.after(ctx, prepared);
    }
    times = times.sort((a, b) => a - b);
    rows.push({ name: path.name, ms: times[Math.floor(times.length / 2)], statements, rowsWritten, result });
  }
  return rows;
}

module.exports = { budgetPaths, runBudgetPaths, KNOWLEDGE_WORDS };
