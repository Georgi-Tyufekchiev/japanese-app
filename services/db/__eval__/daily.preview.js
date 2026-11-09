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

/** The shipped crossword files: the preview reads what the reader will play, never a fresh generation. */
const CROSSWORDS = path.resolve(__dirname, '../../../', process.env.DAILY_CROSSWORDS_DIR || 'reader/public/daily/crosswords');
const crosswordFile = (level) => JSON.parse(fs.readFileSync(path.join(CROSSWORDS, `N${level}.json`), 'utf8'));
/** Narabekae's shipped pool files, the same way. */
const NARABEKAE = path.resolve(__dirname, '../../../reader/public/daily/narabekae');
const narabekaeFile = (level) => JSON.parse(fs.readFileSync(path.join(NARABEKAE, `N${level}.json`), 'utf8'));

function clueText(entry) {
  const { clue } = entry;
  if (clue.kind === 'kanji') return `${clue.text} (${clue.gloss})`;
  if (clue.kind === 'sentence') return `${clue.text}  [${clue.gloss}]`;
  return clue.gloss;
}

/** One entry per game: a header (the level's numbers) and one day's puzzle as text. */
const FORMATS = {
  crossword: {
    header: async (level) => {
      const { crosswordDaysLeft } = require('../../../utils/daily/crosswordFile');
      const file = crosswordFile(level);
      const today = options.start || localToday();
      const left = crosswordDaysLeft(file, today);
      const warning = left <= 60 ? `  ⚠ only ${left} days left: run npm run daily:crosswords` : '';
      return `クロスワード Crossword · N${level} · ${file.grids.length} days from ${file.start}, ${left} after today${warning}`;
    },
    day: async (day, level) => {
      const { crosswordForDay } = require('../../../utils/daily/crosswordFile');
      const grid = crosswordForDay(crosswordFile(level), day);
      const lines = [`── ${day}${grid.day !== day ? ` (the file's ${grid.day}, cycled)` : ''}`];
      for (const row of grid.rows) lines.push(`    ${[...row].map((ch) => (ch === '#' ? '■' : ch)).join('')}`);
      for (const direction of ['across', 'down']) {
        lines.push(`  ${direction === 'across' ? 'ヨコ' : 'タテ'}`);
        for (const e of grid.entries.filter((x) => x.direction === direction))
          lines.push(`    ${String(e.number).padStart(2)}. ${clueText(e)}  → ${e.answer} ${e.word}`);
      }
      return lines.join('\n');
    },
  },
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
  nakama: {
    header: async (level, pools) => {
      const index = await pools.getNakamaIndex(level);
      const kinds = index.kinds.map((k) => `${k} ${index.candidates.get(k).length === 1 ? index.candidates.get(k)[0].words.length + ' words' : index.candidates.get(k).length}`);
      return `仲間 Nakama · N${level} · kinds: ${kinds.join(', ')}`;
    },
    day: async (day, level, pools) => {
      const p = await pools.getNakamaPuzzle(day, level);
      const byId = new Map(p.tiles.map((t) => [t.wordId, t]));
      const lines = [`── ${day}   ${p.herrings} herring${p.herrings === 1 ? '' : 's'}`];
      for (let r = 0; r < 4; r += 1) lines.push(`    ${p.tiles.slice(r * 4, r * 4 + 4).map((t) => t.text.padEnd(8, '　')).join(' ')}`);
      for (const g of p.groups) lines.push(`  ● ${g.text}: ${g.members.map((id) => `${byId.get(id).text}【${byId.get(id).reading}】`).join(' ')}`);
      return lines.join('\n');
    },
  },
  chinto: {
    header: async (level, pools) => {
      const index = await pools.getChintoIndex(level);
      return `珍答 Chintō · N${level} · prompts: ${index.kinds.map((k) => `${k} ${index.prompts.get(k).length}`).join(', ')}`;
    },
    day: async (day, level, pools) => {
      const p = await pools.getChintoPuzzle(day, level);
      const lines = [`── ${day}`];
      for (const prompt of p.prompts) {
        const a = prompt.answers;
        const show = (x) => `${x.text}【${x.reading}】${x.score}`;
        lines.push(`  ● ${prompt.text} (${a.length} answers)`);
        lines.push(`      common: ${a.slice(0, 3).map(show).join('  ')}`);
        lines.push(`      middle: ${a.slice(Math.floor(a.length / 2), Math.floor(a.length / 2) + 2).map(show).join('  ')}`);
        lines.push(`      rarest: ${a.slice(-3).map(show).join('  ')}`);
      }
      return lines.join('\n');
    },
  },
  narabekae: {
    header: async (level) => {
      const file = narabekaeFile(level);
      const patterns = new Set(file.entries.map((e) => e.patternId).filter(Boolean)).size;
      return `並べ替え Narabekae · N${level} · ${file.entries.length} sentences${patterns ? `, ${patterns} patterns` : ', no patterns (N2–N1)'}`;
    },
    day: async (day, level) => {
      const { narabekaeForDay } = require('../../../utils/daily/narabekae');
      const p = narabekaeForDay(narabekaeFile(level), day);
      const lines = [`── ${day}   ${p.items.length} of 5`];
      for (const item of p.items) {
        const blanks = [0, 1, 2, 3].map((i) => (i === item.star ? '＿★＿' : '＿＿')).join(' ');
        lines.push(`  ● ${item.before} ${blanks} ${item.after}${item.patternId ? `   [${item.patternId}]` : ''}`);
        lines.push(`      chunks: ${item.chunks.map((c, i) => `${i + 1}.${c}`).join('  ')}   answer: ${item.answer.map((c) => c + 1).join('')}`);
        lines.push(`      ${item.text}  ${item.english ?? ''}`);
      }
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
