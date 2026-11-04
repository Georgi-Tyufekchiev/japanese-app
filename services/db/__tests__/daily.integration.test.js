/**
 * The daily games against the built dictionary (docs/daily-games.md 9): 60 days × 5 levels of every game built so far.
 * Always a puzzle, always one answer (the game's checker), the same puzzle for the same date, within the time budget.
 * Skipped until `npm run db:build` has run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

const DAYS = 60;
const LEVELS = [5, 4, 3, 2, 1];
const START = '2026-11-01';
/** Generous: the whole 300 puzzles of a game after its pools are loaded (timing tests flake under load). */
const BUDGET_MS = 20000;

describeIfBuilt('daily games', () => {
  const pools = require('../dailyPools');
  const { addDays } = require('../../../utils/daily/rotation');
  const { checkWado, WADO_PER_DAY } = require('../../../utils/daily/wado');
  const { checkHive } = require('../../../utils/daily/hive');
  const days = Array.from({ length: DAYS }, (_, i) => addDays(START, i));

  beforeAll(async () => {
    mockDb = createNodeDatabase();
    pools.resetDailyPools();
    for (const level of LEVELS) {
      await pools.getWadoIndex(level);
      await pools.getHiveIndex(level);
    }
  }, 120000);

  it('Wadō: three puzzles a day with one answer each, the same for the same day', async () => {
    const started = Date.now();
    const problems = [];
    for (const level of LEVELS) {
      const index = await pools.getWadoIndex(level);
      for (const day of days) {
        const { puzzles } = await pools.getWadoDay(day, level);
        if (puzzles.length !== WADO_PER_DAY) problems.push(`${day} N${level}: ${puzzles.length} puzzles`);
        if (new Set(puzzles.map((p) => p.centre)).size !== puzzles.length) problems.push(`${day} N${level}: a centre twice`);
        for (const p of puzzles) for (const problem of checkWado(p, index.links)) problems.push(`${day} N${level} ${p.centre}: ${problem}`);
        for (const p of puzzles) {
          const centre = index.kanji.get(p.centre);
          if (centre.jlpt !== level) problems.push(`${day} N${level}: ${p.centre} is N${centre.jlpt}`);
        }
      }
    }
    expect(problems).toEqual([]);
    expect(Date.now() - started).toBeLessThan(BUDGET_MS);
    expect(await pools.getWadoDay('2026-12-01', 4)).toEqual(await pools.getWadoDay('2026-12-01', 4));
  }, 60000);

  it('Wadō: a centre comes back only after the rotation (12 days at N5, a month or more above)', async () => {
    for (const level of LEVELS) {
      const index = await pools.getWadoIndex(level);
      // The real cycle per level: centres ÷ 3 a day (docs/daily-games.md 3.2).
      expect(index.centres.length).toBeGreaterThanOrEqual(level === 5 ? 36 : 75);
      const cycle = Math.floor(index.centres.length / WADO_PER_DAY);
      const seen = new Map();
      for (let i = 0; i < DAYS; i += 1) {
        const { puzzles } = await pools.getWadoDay(days[i], level);
        for (const p of puzzles) {
          if (seen.has(p.centre) && i - seen.get(p.centre) < cycle) throw new Error(`N${level}: ${p.centre} back on ${days[i]}`);
          seen.set(p.centre, i);
        }
      }
    }
  }, 60000);

  it('Hive: a centre comes back only after every other centre of the level', async () => {
    for (const level of LEVELS) {
      const index = await pools.getHiveIndex(level);
      expect(index.centres.length).toBeGreaterThanOrEqual(30);
      const centres = [];
      for (const day of days) centres.push((await pools.getHivePuzzle(day, level)).centre);
      const window = centres.slice(0, Math.min(index.centres.length, DAYS));
      expect(new Set(window).size).toBe(window.length);
    }
  }, 60000);

  it('Hive: a fair hive every day, the same for the same day', async () => {
    const started = Date.now();
    const problems = [];
    for (const level of LEVELS) {
      for (const day of days) {
        const hive = await pools.getHivePuzzle(day, level);
        if (!hive) {
          problems.push(`${day} N${level}: no hive`);
          continue;
        }
        for (const problem of checkHive(hive)) problems.push(`${day} N${level} ${hive.centre}: ${problem}`);
        if (hive.answers.filter((w) => w.jlpt === level).length < 2) problems.push(`${day} N${level}: not of the level`);
      }
    }
    expect(problems).toEqual([]);
    expect(Date.now() - started).toBeLessThan(BUDGET_MS);
    expect(await pools.getHivePuzzle('2026-12-01', 3)).toEqual(await pools.getHivePuzzle('2026-12-01', 3));
  }, 60000);

  it('Auto: N5 for a new learner, higher once a level’s core words are known', async () => {
    expect(await pools.getAutoLevel()).toBe(5);
    const [n5] = await pools.getLevelKnowledge();
    const words = await pools.getDailyWords();
    const core = words
      .filter((w) => w.jlpt === 5 && w.usage >= 3)
      .sort((a, b) => b.usage - a.usage || a.id - b.id)
      .slice(0, n5.total);
    const now = new Date().toISOString();
    for (const w of core) await mockDb.runAsync("INSERT INTO word_states (word_id, state, updated_at) VALUES (?, 'known', ?)", w.id, now);
    expect(await pools.getAutoLevel()).toBe(4);
  });
});
