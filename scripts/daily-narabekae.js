/**
 * `npm run daily:narabekae -- [--out reader/public/daily/narabekae] [--levels 5,4]`: makes Narabekae's pool files, one
 * per level (docs/daily-games.md 3.6). Rerun it when assets/dict-version.json changes or the breakdown is tuned. Jest
 * runs the TypeScript (services/db/__eval__/daily.narabekae.js), so the options go in an environment variable.
 */
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const out = option('out');
const levels = option('levels');
// --analysis 2.1.2: break down with UniDic and the phrase parser, as Onigi Reader does (needs parser:load and parser:train).
const analysis = option('analysis');

if ((levels && !/^[1-5](,[1-5])*$/.test(levels)) || (analysis && !/^\d+\.\d+\.\d+$/.test(analysis))) {
  console.error('Usage: npm run daily:narabekae -- [--out <dir>] [--levels 5,4,3,2,1] [--analysis 2.1.2]');
  process.exit(1);
}

const root = path.resolve(__dirname, '..');
const result = spawnSync(
  process.execPath,
  [path.join(root, 'node_modules', 'jest', 'bin', 'jest.js'), '--testMatch', '**/__eval__/daily.narabekae.js', '--silent=false'],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, DAILY_NARABEKAE: JSON.stringify({ out, analysis, levels: levels ? levels.split(',').map(Number) : undefined }) },
  },
);
process.exit(result.status ?? 1);
