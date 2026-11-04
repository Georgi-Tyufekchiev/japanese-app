/**
 * Run through `npm run daily:preview -- <game> <level> <days> [start]` (scripts/daily-preview.js): the daily puzzles as
 * text, one day after another, to read before shipping (docs/daily-games.md 9). Written to the terminal and to
 * .etl-cache/daily-preview/<game>-N<level>.txt. Needs the built dict.db.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const OUT_DIR = path.resolve(__dirname, '../../../.etl-cache/daily-preview');
const options = JSON.parse(process.env.DAILY_PREVIEW || '{"game":"all","level":5,"days":7}');

function localToday() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const arrow = (c) => (c.centreFirst ? `□→${c.partner}` : `${c.partner}→□`);
const wordLine = (w) => `${w.word}【${w.reading}】${w.gloss ? ` ${w.gloss}` : ''}`;

/** One entry per game: a header (the level's numbers) and one day's puzzle as text. */
const FORMATS = {
  wado: {
    header: async (level, pools) => {
      const index = await pools.getWadoIndex(level);
      const days = Math.floor(index.centres.length / 3);
      return `和同開珎 Wadō · N${level} · ${index.centres.length} centres: a centre returns after about ${days} days`;
    },
    day: async (day, level, pools) => {
      const { puzzles } = await pools.getWadoDay(day, level);
      const lines = [`── ${day}`];
      puzzles.forEach((p, i) => {
        lines.push(`  ${i + 1}. ${p.compounds.map(arrow).join('  ')}   → ${p.centre} (${p.meanings.slice(0, 2).join(', ')})`);
        for (const c of p.compounds) lines.push(`       ${wordLine(c)}`);
      });
      return lines.join('\n');
    },
  },
  hive: {
    header: async (level, pools) => {
      const index = await pools.getHiveIndex(level);
      return `巣 Hive · N${level} · ${index.centres.length} centres: a centre returns after ${index.centres.length} days`;
    },
    day: async (day, level, pools) => {
      const p = await pools.getHivePuzzle(day, level);
      if (!p) return `── ${day}: no hive`;
      const lines = [`── ${day}   [${p.centre}] ${p.outer.join(' ')}   ${p.answers.length} words, ${p.bonus.length} ✦`];
      for (const w of p.answers) lines.push(`    ${w.wide ? '◆' : ' '} ${wordLine(w)}`);
      if (p.bonus.length) lines.push(`    ✦ ${p.bonus.map((w) => w.word).join(' ')}`);
      return lines.join('\n');
    },
  },
};

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('daily preview', () => {
  const pools = require('../dailyPools');
  const { addDays } = require('../../../utils/daily/rotation');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it('prints the puzzles', async () => {
    const { level, days } = options;
    const start = options.start || localToday();
    const games = options.game === 'all' ? Object.keys(FORMATS) : [options.game];
    fs.mkdirSync(OUT_DIR, { recursive: true });
    for (const game of games) {
      const format = FORMATS[game];
      if (!format) throw new Error(`No preview for ${game} yet`);
      const lines = [await format.header(level, pools)];
      for (let i = 0; i < days; i += 1) lines.push(await format.day(addDays(start, i), level, pools));
      const text = `${lines.join('\n\n')}\n`;
      const file = path.join(OUT_DIR, `${game}-N${level}.txt`);
      fs.writeFileSync(file, text);
      process.stdout.write(`${text}\n→ ${file}\n\n`);
    }
  }, 600000);
});
