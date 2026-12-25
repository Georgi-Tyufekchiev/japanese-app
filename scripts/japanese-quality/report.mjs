/**
 * How many of the questions the app grades are wrong, and how many there are to ask (docs/japanese-quality.md 5), beside
 * version 3.0 (baseline-3.0.json). Read-only: the bundled dictionary, a database in memory, no network, nothing of the learner's.
 * About a minute. With --base <checkout> it also measures another checkout's code on the same lines and with the same checker.
 *
 *   node scripts/japanese-quality/report.mjs [--sets a,b] [--out report.json] [--verbose]
 *   node scripts/japanese-quality/report.mjs --save-baseline scripts/japanese-quality/baseline-3.0.json --base <checkout>
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const args = process.argv.slice(2);
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const base = option('base') && path.resolve(option('base'));
const saveTo = option('save-baseline');
const checkout = saveTo ? base : ROOT;
if (saveTo && !base) {
  console.error('--save-baseline needs --base <checkout>: the version it is the baseline of.');
  process.exit(1);
}

/** The checker and the labelled lines must be the same on both sides, or the difference is theirs. */
const SHARED = ['services/db/__testSupport__/gradedQuestions.js', 'services/db/__testSupport__/kanaWords.js', 'services/db/__testSupport__/beginnerLines.js', 'services/db/__eval__/gradedQuestions.report.js', 'services/db/__eval__/kanaWords.measure.js'];
const FIXTURES = 'services/db/__tests__/fixtures';
if (saveTo) {
  const lines = fs.readdirSync(path.join(ROOT, FIXTURES)).filter((f) => f.startsWith('beginnerLines')).map((f) => `${FIXTURES}/${f}`);
  for (const file of [...SHARED, ...lines]) fs.copyFileSync(path.join(ROOT, file), path.join(checkout, file));
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'japanese-quality-'));
function measure(name, evalFile, env = {}) {
  const out = path.join(temp, `${name}.json`);
  return new Promise((resolve, reject) => {
    const jest = path.join(checkout, 'node_modules', 'jest', 'bin', 'jest.js');
    const child = spawn(process.execPath, [jest, '--rootDir', checkout, '--testMatch', `**/__eval__/${evalFile}`], { cwd: checkout, env: { ...process.env, ...env, REPORT_OUT: out }, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => (log += d));
    child.on('close', (code) => (code === 0 && fs.existsSync(out) ? resolve(JSON.parse(fs.readFileSync(out, 'utf8'))) : reject(new Error(`${evalFile} failed\n${log}`))));
  });
}

const sets = option('sets');
let graded, kanaTuned, kanaHeldOut;
try {
  [graded, kanaTuned, kanaHeldOut] = await Promise.all([
    measure('graded', 'gradedQuestions.report.js', sets ? { REPORT_SETS: sets } : {}),
    measure('kana0', 'kanaWords.measure.js', { REPORT_HALF: '0' }),
    measure('kana1', 'kanaWords.measure.js', { REPORT_HALF: '1' }),
  ]);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
const report = { graded, kana: { tuned: kanaTuned, heldOut: kanaHeldOut } };

if (saveTo) {
  // only what a later run is compared with
  const slim = Object.fromEntries(Object.entries(graded).map(([name, { lines, meaning, gaps, sessions }]) => [name, { lines, meaning, gaps: Object.fromEntries(Object.entries(gaps).map(([k, { rights: _, ...v }]) => [k, v])), sessions }]));
  fs.writeFileSync(saveTo, `${JSON.stringify({ graded: slim, kana: report.kana }, null, 1)}\n`);
  console.log(`Baseline written to ${saveTo}`);
  process.exit(0);
}
if (option('out')) fs.writeFileSync(option('out'), `${JSON.stringify(report, null, 1)}\n`);

const before = JSON.parse(fs.readFileSync(path.join(HERE, 'baseline-3.0.json'), 'utf8'));
const percent = (part, whole) => (whole === 0 ? '–' : `${((100 * part) / whole).toFixed(1)}%`);
const row = (name, m, lines) => ({ set: name, asked: m.unique, 'right': m.right, 'wrong': m.wrong, 'no label': m.unknown, 'wrong of checked': percent(m.wrong, m.right + m.wrong), 'per 100 lines': Math.round((100 * m.unique) / lines) });
const KINDS = [
  ['What does it mean (Reels)', (s) => s.meaning],
  ['Which word was sung (gap game)', (s) => s.gaps.heard],
  ['Which word means this (gap review)', (s) => s.gaps.review],
];
for (const [title, of] of KINDS) {
  console.log(`\n${title}`);
  const rows = [];
  const total = (side) => Object.keys(graded).reduce((sum, name) => {
    const m = of(side[name]);
    return { unique: sum.unique + m.unique, right: sum.right + m.right, wrong: sum.wrong + m.wrong, unknown: sum.unknown + m.unknown, lines: sum.lines + side[name].lines };
  }, { unique: 0, right: 0, wrong: 0, unknown: 0, lines: 0 });
  for (const name of Object.keys(graded)) rows.push(row(name, of(graded[name]), graded[name].lines));
  const [was, now] = [total(before.graded), total(graded)];
  rows.push(row('all, now', now, now.lines), row('all, 3.0', was, was.lines));
  console.table(rows);
  const wrongs = Object.values(graded).flatMap((s) => of(s).wrongs);
  if (wrongs.length > 0) console.log(`Wrong:\n  ${wrongs.join('\n  ')}`);
}

console.log('\nWhole sessions (cards shown to a new learner, one with saved words, one with misses, one reviewing)');
console.table(Object.keys(Object.values(graded)[0].sessions).map((state) => {
  const sum = (side, key) => Object.keys(graded).reduce((n, name) => n + side[name].sessions[state][key], 0);
  return { learner: state, cards: sum(graded, 'cards'), questions: sum(graded, 'questions'), 'plain lines': percent(sum(graded, 'cards') - sum(graded, 'questions'), sum(graded, 'cards')), 'plain lines, 3.0': percent(sum(before.graded, 'cards') - sum(before.graded, 'questions'), sum(before.graded, 'cards')), wrong: sum(graded, 'wrong'), 'wrong, 3.0': sum(before.graded, 'wrong') };
}));

console.log('\nWhy a word is not asked for its meaning (a word can have several reasons)');
const reasons = {};
for (const s of Object.values(graded)) for (const [why, n] of Object.entries(s.refused.counts)) reasons[why] = (reasons[why] ?? 0) + n;
console.table(reasons);

const kept = { right: 0, lost: [] };
for (const [name, s] of Object.entries(graded)) {
  const still = new Set(s.meaning.rights);
  for (const where of before.graded[name].meaning.rights) {
    if (still.has(where)) kept.right += 1;
    else kept.lost.push(`${where}  ${(s.refused.at[where] ?? ['cut differently, or no two safe choices']).join(', ')}`);
  }
}
console.log(`\nGood questions of 3.0 still asked: ${kept.right} of ${kept.right + kept.lost.length} (${percent(kept.right, kept.right + kept.lost.length)})`);
if (args.includes('--verbose')) console.log(`Lost:\n  ${kept.lost.join('\n  ')}`);

console.log('\nCommon words written in kana (known from the kanji in the sentence)');
const kanaRow = (name, k) => ({ half: name, lines: k.lines, found: percent(k.found, k.lines), 'another word': percent(k.other, k.lines), 'cut wrongly': percent(k.cut, k.lines), asked: k.asked, wrong: k.wrong, 'wrong of asked': percent(k.wrong, k.asked) });
console.table([kanaRow('tuned on, now', kanaTuned), kanaRow('tuned on, 3.0', before.kana.tuned), kanaRow('held out, now', kanaHeldOut), kanaRow('held out, 3.0', before.kana.heldOut)]);
if (args.includes('--verbose')) console.log(`Wrong, held out:\n  ${kanaHeldOut.wrongs.join('\n  ')}`);
