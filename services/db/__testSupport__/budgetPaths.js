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

/** Words asked about by the `getWordKnowledge` path: main-deck words, most of them with cards. */
const KNOWLEDGE_WORDS = 2000;

/** The lesson the page path loads: the one with the most patterns and corpus searches. */
const LESSON = 11;

function services() {
  return {
    today: require('../today'),
    journey: require('../journey'),
    flashcards: require('../flashcards'),
    writing: require('../writing'),
    backup: require('../backup'),
    wordStates: require('../wordStates'),
    lesson: require('../lesson'),
    grammar: require('../grammar'),
    queries: require('../queries'),
    savedLines: require('../savedLines'),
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
      name: `getWordKnowledge (${KNOWLEDGE_WORDS} words)`,
      run: async () => s().wordStates.getWordKnowledge(seed.mainWords.slice(0, KNOWLEDGE_WORDS)),
    },
    {
      // Cold: the corpus candidates are kept per database, so each run starts without them.
      name: `getLessonPage (lesson ${LESSON})`,
      prepare: async () => s().grammar.clearCorpusCandidates(),
      run: async () => s().lesson.getLessonPage(LESSON),
    },
    // What Today's lesson block reads: the counts of the page without the page.
    { name: `getLessonSummary (lesson ${LESSON})`, run: async () => s().lesson.getLessonSummary(LESSON) },
    {
      // The quiet rows' counts: Tricky kanji, and the saved lines of the last week.
      name: "Today's quiet rows (Tricky kanji, saved lines this week)",
      run: async () => ({
        tricky: await s().queries.countTroubleKanji(),
        savedThisWeek: await s().savedLines.countSavedLinesSince(new Date(NOW.getTime() - 7 * 86400000).toISOString()),
      }),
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
 * Returns [{ name, ms, statements, result }].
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
    let result;
    for (let i = 0; i < repeat; i += 1) {
      const prepared = path.prepare ? await path.prepare(ctx) : undefined;
      current.counter.reset();
      const started = process.hrtime.bigint();
      result = await path.run(ctx, prepared);
      times.push(Number(process.hrtime.bigint() - started) / 1e6);
      statements = current.counter.count();
      if (path.after) await path.after(ctx, prepared);
    }
    times = times.sort((a, b) => a - b);
    rows.push({ name: path.name, ms: times[Math.floor(times.length / 2)], statements, result });
  }
  return rows;
}

module.exports = { budgetPaths, runBudgetPaths, KNOWLEDGE_WORDS };
