/**
 * `npm run daily:preview -- <game> <level> <days> [start]`: prints the daily puzzles from `start` (today) on as text, to
 * read a month at once (docs/daily-games.md 9). Not part of `npm test`. Jest would read extra arguments as test paths,
 * so this passes them on in an environment variable and runs services/db/__eval__/daily.preview.js.
 *
 *   npm run daily:preview -- wado 4 30
 *   npm run daily:preview -- all 5 30      (every game)
 */
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const GAMES = ['wado', 'hive', 'nakama', 'chinto', 'crossword', 'narabekae', 'all'];
const [game = 'all', level = '5', days = '30', start] = process.argv.slice(2);

if (!GAMES.includes(game) || !/^[1-5]$/.test(level) || !/^\d+$/.test(days) || (start && !/^\d{4}-\d\d-\d\d$/.test(start))) {
  console.error(`Usage: npm run daily:preview -- <${GAMES.join('|')}> <level 1-5> <days> [YYYY-MM-DD]`);
  process.exit(1);
}

const root = path.resolve(__dirname, '..');
const result = spawnSync(
  process.execPath,
  [path.join(root, 'node_modules', 'jest', 'bin', 'jest.js'), '--testMatch', '**/__eval__/daily.preview.js', '--silent=false'],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, DAILY_PREVIEW: JSON.stringify({ game, level: Number(level), days: Number(days), start }) },
  },
);
process.exit(result.status ?? 1);
