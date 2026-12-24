/**
 * Writes utils/plainWords.json: the words with several meanings whose first one (as the app orders them,
 * utils/everydaySense.ts) is what the human translations of the example sentences say nearly every time
 * (docs/japanese-quality.md 3); and utils/oddCompanions.json: the words they are said with when it is not. Run it after a dictionary rebuild or a change to that order: `node scripts/plain-words.js`
 * (about 3 minutes; reads assets/dict.db, never writes it).
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'utils', 'plainWords.json');
const PARTS = 4;
/** Translations that say one of the word's meanings: at least this many, and this share of them the first. */
const ENOUGH = 3;
const SHARE = 0.8;

const ODD = path.join(ROOT, 'utils', 'oddCompanions.json');
/** Said with nearly everything: they take no meaning away. */
const LIGHT = new Set('する 為る 有る ある 居る いる 成る なる 事 物 人 その この あの どの こんな そんな 何 私 僕 俺 君 彼 彼女 それ これ あれ 時 様に ような よう な も 御 無い 良い いい 出来る 誰 今 今日 為に について'.split(' '));

/** How likely so few of `n` sentences would say the usual meaning, if the companion changed nothing. */
function chance(usual, n, share) {
  let sum = 0;
  let term = (1 - share) ** n;
  for (let k = 0; k <= usual; k++) {
    sum += term;
    term *= ((n - k) / (k + 1)) * (share / (1 - share));
  }
  return sum;
}

/** With this companion the translations do not say the usual meaning: another one twice or more, or far too seldom. */
const isOdd = ({ n, usual, other }, share) => (other >= 2 && usual / (usual + other) < 0.6) || (n >= 3 && usual / n < share / 3 && chance(usual, n, share) < 0.05);

function count(part, file) {
  return new Promise((resolve, reject) => {
    const jest = path.join(ROOT, 'node_modules', 'jest', 'bin', 'jest.js');
    const child = spawn(process.execPath, [jest, '--testMatch', '**/__eval__/plainWords.count.js'], {
      cwd: ROOT,
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, PLAIN_PART: `${part}/${PARTS}`, PLAIN_OUT: file },
    });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`part ${part} failed (${code})`))));
  });
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plain-words-'));
  const files = Array.from({ length: PARTS }, (_, part) => path.join(dir, `${part}.json`));
  await Promise.all(files.map((file, part) => count(part, file)));
  const total = new Map();
  for (const file of files) {
    for (const [id, { word, listed, n, usual, first, other, with: pairs }] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')))) {
      const sum = total.get(id) ?? { word, listed, n: 0, usual: 0, first: 0, other: 0, with: {} };
      sum.n += n;
      sum.usual += usual;
      sum.first += first;
      sum.other += other;
      for (const [companion, pair] of Object.entries(pairs)) {
        const all = (sum.with[companion] ??= { n: 0, usual: 0, other: 0 });
        for (const k of ['n', 'usual', 'other']) all[k] += pair[k];
      }
      total.set(id, sum);
    }
  }
  const plain = [...total].filter(([, { first, other }]) => first + other >= ENOUGH && first / (first + other) >= SHARE).map(([id]) => Number(id));
  fs.writeFileSync(OUT, `[${plain.sort((a, b) => a - b).join(',')}]\n`);
  const asked = new Set(plain);
  const odd = {};
  for (const [id, { listed, n, usual, with: pairs }] of [...total].sort(([a], [b]) => a - b)) {
    if (!listed && !asked.has(Number(id))) continue;
    const words = Object.keys(pairs).filter((w) => !LIGHT.has(w) && isOdd(pairs[w], Math.min(usual / n, 0.99)));
    if (words.length > 0) odd[id] = words.sort().join(' ');
  }
  fs.writeFileSync(ODD, `{\n${Object.entries(odd).map(([id, words]) => `"${id}":"${words}"`).join(',\n')}\n}\n`);
  if (process.env.PLAIN_REPORT) fs.writeFileSync(process.env.PLAIN_REPORT, JSON.stringify(Object.fromEntries(total)));
  console.log(`${plain.length} of ${total.size} words with several meanings are plain; ${Object.keys(odd).length} have companions that change them`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
