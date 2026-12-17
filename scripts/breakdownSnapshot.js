#!/usr/bin/env node
/**
 * Writes how the current assets/dict.db breaks down a fixed sample of real lines (every 20th Tatoeba sentence, offset 7),
 * to compare with a later snapshot by `npm run breakdown:diff`. The work is a jest eval
 * (services/db/__eval__/breakdown.snapshot.eval.js) because the breakdown is TypeScript; this wraps it.
 *
 * Checking a dictionary rebuild by its effect on the breakdown:
 *   1. npm run breakdown:snapshot -- before.json
 *   2. npm run db:build, then npm run breakdown:snapshot -- after.json
 *   3. npm run breakdown:diff -- before.json after.json
 *
 * Needs assets/dict.db and .etl-cache/examples.utf.gz (both from `npm run db:build`). The 2.1.2 hybrid variant is
 * added when .etl-cache/parser/unidic-2.1.2.sqlite exists (npm run parser:load), skipped otherwise.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HELP = `Usage: npm run breakdown:snapshot -- <out.json>

Writes the breakdown of ~7,400 sampled real lines (every 20th Tatoeba sentence) under the current assets/dict.db (plus the 2.1.2 hybrid variant when
.etl-cache/parser/unidic-2.1.2.sqlite exists).

Checking a dictionary rebuild:
  1. npm run breakdown:snapshot -- before.json
  2. npm run db:build, then npm run breakdown:snapshot -- after.json
  3. npm run breakdown:diff -- before.json after.json`;

function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(HELP);
    return 0;
  }
  if (argv.length !== 1) {
    console.error(HELP);
    return 1;
  }
  for (const needed of ['assets/dict.db', '.etl-cache/examples.utf.gz']) {
    if (!fs.existsSync(path.join(ROOT, needed))) {
      console.error(`breakdown:snapshot: ${needed} is missing (npm run db:build makes it)`);
      return 1;
    }
  }
  const out = path.resolve(argv[0]);
  const jest = path.join(ROOT, 'node_modules', 'jest', 'bin', 'jest.js');
  const run = spawnSync(
    process.execPath,
    [jest, '--runInBand', '--testMatch', '**/__eval__/breakdown.snapshot.eval.js'],
    { cwd: ROOT, stdio: 'inherit', env: { ...process.env, BREAKDOWN_SNAPSHOT_OUT: out } },
  );
  if (run.status === 0 && fs.existsSync(out)) console.log(`snapshot written: ${out}`);
  return run.status ?? 1;
}

process.exitCode = main(process.argv.slice(2));
