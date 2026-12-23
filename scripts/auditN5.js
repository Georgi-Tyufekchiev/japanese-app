#!/usr/bin/env node
/**
 * Read-only screening of the N5 words and their example sentence links (docs/reels-n5-plan.md D1a).
 *
 * Usage: node scripts/auditN5.js [db path = assets/dict.db] [--json file] [--reviewed file] [--reviewed-words file] [--full]
 * --reviewed holds verdicts on sentence links, --reviewed-words (default scripts/auditN5/reviewedWords.json) on words.
 *
 * Prints one line per check; --full and --json give every finding. Totals cover N5 words (vocab_jlpt = 5) and their links
 * only. Exit 1 when a pair confirmed wrong in the reviewed list is still in the database, 2 on bad input, else 0.
 */
'use strict';

/* global __dirname */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const { audit } = require('./auditN5/audit');

const DEFAULT_DB = path.resolve(__dirname, '../assets/dict.db');
const DEFAULT_REVIEWED = path.resolve(__dirname, 'auditN5/reviewed.json');
const DEFAULT_REVIEWED_WORDS = path.resolve(__dirname, 'auditN5/reviewedWords.json');
const FILE_OPTIONS = { '--json': 'json', '--reviewed': 'reviewed', '--reviewed-words': 'reviewedWords' };

function parseArgs(argv) {
  const args = { db: DEFAULT_DB, reviewed: DEFAULT_REVIEWED, reviewedWords: DEFAULT_REVIEWED_WORDS, json: null, full: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--full') args.full = true;
    else if (Object.hasOwn(FILE_OPTIONS, arg)) {
      const value = argv[(i += 1)];
      if (value === undefined) throw new Error(`${arg} needs a file`);
      args[FILE_OPTIONS[arg]] = path.resolve(value);
    } else if (arg.startsWith('--')) throw new Error(`unknown option ${arg}`);
    else args.db = path.resolve(arg);
  }
  return args;
}

function printFinding(f) {
  const where = f.sentenceId === undefined ? '' : ` s${f.sentenceId} 「${f.surface}」 ${f.japanese} / ${f.english}`;
  const alternatives = f.alternatives.map((a) => `${a.id} ${a.word}【${a.reading}】 ${a.gloss} (${a.usage})`).join(' | ');
  console.log(`[${f.reason}] ${f.status} ${f.wordId} ${f.word}【${f.reading}】${where}\n    ${f.evidence}${alternatives ? `\n    -> ${alternatives}` : ''}`);
}

function main(argv) {
  const args = parseArgs(argv);
  // Opening a missing file read-only fails, so nothing is ever created.
  const db = new DatabaseSync(args.db, { readOnly: true, timeout: 10000 });
  let result;
  try {
    const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
    result = audit(db, read(args.reviewed), read(args.reviewedWords));
  } finally {
    db.close();
  }
  const { totals, summary, findings } = result;
  console.log(`N5 words ${totals.n5Words}, sharing a reading ${totals.n5SharedReading}, sentence links ${totals.sentenceLinks}, sentences ${totals.sentences}`);
  console.log('check                  total  open  fine  wrong');
  for (const s of summary) {
    console.log(`${s.check.padEnd(22)}${[s.total, s.open, s.fine, s.wrong].map((n) => String(n).padStart(6)).join('')}`);
  }
  if (args.full) findings.forEach(printFinding);
  if (args.json) fs.writeFileSync(args.json, `${JSON.stringify({ totals, summary, findings }, null, 2)}\n`);
  return result.confirmedWrong > 0 ? 1 : 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  console.error(`auditN5: ${error.message}`);
  process.exitCode = 2;
}
