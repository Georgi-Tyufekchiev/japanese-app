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
  const { checkNakama } = require('../../../utils/daily/nakama');
  const { checkChinto } = require('../../../utils/daily/chinto');
  // Narabekae's day comes from a pool file made ahead (npm run daily:narabekae), so it is checked from the files.
  const days = Array.from({ length: DAYS }, (_, i) => addDays(START, i));

  beforeAll(async () => {
    mockDb = createNodeDatabase();
    pools.resetDailyPools();
    for (const level of LEVELS) {
      await pools.getWadoIndex(level);
      await pools.getHiveIndex(level);
      await pools.getNakamaIndex(level);
      await pools.getChintoIndex(level);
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

  it('Nakama: a board every day where every word fits only its own group, the same for the same day', async () => {
    const started = Date.now();
    const problems = [];
    let herrings = 0;
    for (const level of LEVELS) {
      for (const day of days) {
        const board = await pools.getNakamaPuzzle(day, level);
        for (const problem of checkNakama(board)) problems.push(`${day} N${level}: ${problem}`);
        if (board.herrings > 0) herrings += 1;
        for (const group of board.groups) {
          const members = board.tiles.filter((t) => group.members.includes(t.wordId));
          if (!members.some((t) => t.jlpt === level)) problems.push(`${day} N${level} ${group.text}: no word at the level`);
        }
      }
    }
    expect(problems).toEqual([]);
    // Red herrings in most boards above N5 (none are possible at N5, which only has "with X" groups).
    expect(herrings).toBeGreaterThan(DAYS * 4 * 0.6);
    expect(Date.now() - started).toBeLessThan(BUDGET_MS * 3);
    expect(await pools.getNakamaPuzzle('2026-12-01', 4)).toEqual(await pools.getNakamaPuzzle('2026-12-01', 4));
  }, 180000);

  it('Nakama: a group comes back only after its kind’s list is used up', async () => {
    const index = await pools.getNakamaIndex(4);
    const kanjiGroups = index.candidates.get('kanji').length;
    const seen = new Map();
    for (let i = 0; i < DAYS; i += 1) {
      const board = await pools.getNakamaPuzzle(days[i], 4);
      for (const group of board.groups) {
        if (group.label.kind !== 'kanji') continue;
        const last = seen.get(group.text);
        if (last !== undefined) expect(i - last).toBeGreaterThanOrEqual(Math.floor(kanjiGroups / 4));
        seen.set(group.text, i);
      }
    }
  }, 60000);

  it('Chintō: seven prompts a day with 20+ answers, scored 10 for the most common', async () => {
    const started = Date.now();
    const problems = [];
    for (const level of LEVELS)
      for (const day of days) {
        const puzzle = await pools.getChintoPuzzle(day, level);
        for (const problem of checkChinto(puzzle)) problems.push(`${day} N${level}: ${problem}`);
      }
    expect(problems).toEqual([]);
    expect(Date.now() - started).toBeLessThan(BUDGET_MS);
    expect(await pools.getChintoPuzzle('2026-12-01', 3)).toEqual(await pools.getChintoPuzzle('2026-12-01', 3));
  }, 60000);

  it('Chintō: answers match through word_forms, by spelling, kana or romaji', async () => {
    const { matchChinto } = require('../../../utils/daily/chinto');
    const index = await pools.getChintoIndex(3);
    const prompt = index.prompts.get('kanji').find((p) => p.key === 'kanji:心');
    expect(matchChinto(prompt, '関心').answer.word).toBe('関心');
    expect(matchChinto(prompt, 'kanshin').answer.word).toBe('関心');
    // かんしん is 関心 and 感心: the more common is scored, the other offered.
    expect(matchChinto(prompt, 'かんしん').others.map((a) => a.word)).toContain('感心');
    expect(matchChinto(prompt, 'ねこ')).toBeNull();
  });

  it('Chintō: "an い-adjective" leaves out ない and したい, which would be free answers', async () => {
    for (const level of [5, 3, 1]) {
      const [prompt] = (await pools.getChintoIndex(level)).prompts.get('adjI');
      const words = prompt.answers.map((a) => a.word);
      expect(words).not.toContain('無い');
      expect(words).not.toContain('したい');
      expect(words).toContain('高い');
    }
  });

  it('rebuilds the same puzzles from SQL in a new session (row order fixed by the queries)', async () => {
    const before = [
      await pools.getWadoDay('2026-12-01', 3),
      await pools.getHivePuzzle('2026-12-01', 3),
      await pools.getNakamaPuzzle('2026-12-01', 3),
      await pools.getChintoPuzzle('2026-12-01', 3),
    ];
    pools.resetDailyPools();
    const started = Date.now();
    await pools.getNakamaIndex(3);
    await pools.getChintoIndex(3);
    // A cold build (every query and index for two games at N3); the reader pays this once per session and level.
    expect(Date.now() - started).toBeLessThan(BUDGET_MS);
    const after = [
      await pools.getWadoDay('2026-12-01', 3),
      await pools.getHivePuzzle('2026-12-01', 3),
      await pools.getNakamaPuzzle('2026-12-01', 3),
      await pools.getChintoPuzzle('2026-12-01', 3),
    ];
    expect(after).toEqual(before);
  }, 120000);

  it('Chintō: a prompt doesn’t come back the next day when its kind has 7 or more (N5 has too few)', async () => {
    for (const level of [4, 3]) {
      const index = await pools.getChintoIndex(level);
      let previous = new Set();
      for (const day of days) {
        const keys = (await pools.getChintoPuzzle(day, level)).prompts
          .filter((p) => index.prompts.get(p.kind).length >= 7)
          .map((p) => p.key);
        expect(keys.filter((k) => previous.has(k))).toEqual([]);
        previous = new Set(keys);
      }
    }
  }, 60000);

  describe('Narabekae (from the shipped pool files)', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const { checkNarabekae, checkNarabekaeFile, narabekaeForDay } = require('../../../utils/daily/narabekae');
    const narabekaeFile = (level) =>
      JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../reader/public/daily/narabekae', `N${level}.json`), 'utf8'));
    /** Days before a sentence may come back: a month where the patterns have enough sentences, less at N3 (3.6). */
    const MIN_GAP = { 5: 14, 4: 14, 3: 7, 2: DAYS, 1: DAYS };

    it('five fair sentences a day, a pattern once a day, the same for the same day, rarely the same sentence', () => {
      const started = Date.now();
      const problems = [];
      for (const level of LEVELS) {
        const file = narabekaeFile(level);
        for (const problem of checkNarabekaeFile(file)) problems.push(`N${level} file: ${problem}`);
        const last = new Map();
        days.forEach((day, i) => {
          const puzzle = narabekaeForDay(file, day);
          for (const problem of checkNarabekae(puzzle)) problems.push(`${day} N${level}: ${problem}`);
          for (const item of puzzle.items) {
            if (last.has(item.sentenceId) && i - last.get(item.sentenceId) < MIN_GAP[level]) problems.push(`${day} N${level}: ${item.text} again after ${i - last.get(item.sentenceId)} days`);
            last.set(item.sentenceId, i);
          }
        });
        expect(narabekaeForDay(narabekaeFile(level), '2026-12-01')).toEqual(narabekaeForDay(file, '2026-12-01'));
      }
      expect(problems).toEqual([]);
      expect(Date.now() - started).toBeLessThan(BUDGET_MS);
    });

    it('the files still match the breakdown (else: npm run daily:narabekae)', async () => {
      // Files made with the analysis (--analysis 2.1.2, chunks from the parser's phrases) can only be re-derived where the
      // parser's data is (.etl-cache/parser, never committed); elsewhere this check is skipped.
      const { openParser } = require('../../../scripts/parser/nodeParser');
      const parsers = new Map();
      const stale = [];
      const skipped = [];
      try {
        for (const level of LEVELS) {
          const { entries, analysis } = narabekaeFile(level);
          if (analysis && !parsers.has(analysis)) parsers.set(analysis, openParser(analysis));
          const parser = analysis ? parsers.get(analysis) : null;
          if (analysis && !parser) {
            skipped.push(`N${level}`);
            continue;
          }
          const step = Math.max(1, Math.floor(entries.length / 12));
          for (let i = 0; i < entries.length; i += step) {
            const e = entries[i];
            const now = await pools.getNarabekaeEntry(e.sentenceId, e.patternId, level, parser?.options);
            if (JSON.stringify(now) !== JSON.stringify(e)) stale.push(`N${level} ${e.text}: ${now ? now.chunks.join('/') : 'no longer passes'}`);
          }
        }
      } finally {
        for (const p of parsers.values()) p?.close();
      }
      if (skipped.length > 0) console.log(`Narabekae files ${skipped.join(', ')} not re-derived: no parser data (npm run parser:load -- 2.1.2, parser:train)`);
      expect(stale).toEqual([]);
    }, 300000);
  });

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
