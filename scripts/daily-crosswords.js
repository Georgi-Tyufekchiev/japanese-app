/**
 * `npm run daily:crosswords -- [--days 400] [--start YYYY-MM-DD] [--out reader/public/daily/crosswords] [--levels 5,4]`:
 * makes (or extends) the crossword grid files, one per level (docs/daily-games.md 3.5). Rerun it when
 * assets/dict-version.json changes, or when `daily:preview -- crossword` warns that the days are running out. Jest runs
 * the TypeScript (services/db/__eval__/daily.crosswords.js), so the options go in an environment variable.
 */
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const days = option('days');
const start = option('start');
const out = option('out');
const levels = option('levels');

if ((days && !/^\d+$/.test(days)) || (start && !/^\d{4}-\d\d-\d\d$/.test(start)) || (levels && !/^[1-5](,[1-5])*$/.test(levels))) {
  console.error('Usage: npm run daily:crosswords -- [--days 400] [--start YYYY-MM-DD] [--out <dir>] [--levels 5,4,3,2,1]');
  process.exit(1);
}

const root = path.resolve(__dirname, '..');
const result = spawnSync(
  process.execPath,
  [path.join(root, 'node_modules', 'jest', 'bin', 'jest.js'), '--testMatch', '**/__eval__/daily.crosswords.js', '--silent=false'],
  {
    cwd: root,
    stdio: 'inherit',
    env: {
      ...process.env,
      DAILY_CROSSWORDS: JSON.stringify({
        days: days ? Number(days) : undefined,
        start,
        out,
        levels: levels ? levels.split(',').map(Number) : undefined,
      }),
    },
  },
);
process.exit(result.status ?? 1);
