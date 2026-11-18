/**
 * `npm run parser:eval` (with the others): the gate of Q10, the whole sentence across lines (docs/breakdown.md 7.7).
 * Free gold from the Tanaka corpus: a sentence cut at an inner comma (the comma taken off, as a lyric line has none) or
 * after a connector (a て-form, a condition, a clause-linking particle) is a first half, and must read "continues";
 * the whole sentence, its final mark taken off, must not. Each line is broken down on its own, as the reader does.
 * Bar: 98% precision (a wrong join is worse than a miss). SAMPLE=dev tunes on the sentences at offset 25 of every
 * EVAL_EVERY; the default is the held-out ones (offset 0), the same sample `breakdown:eval` uses.
 *
 * Also measures how the breakdown takes a joined text (`joinLines`): for each cut, the halves joined with nothing and
 * with a full-width space against the sentence as written. Written to .etl-cache/line-join-<sample>.txt.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { createNodeDatabase, hasDictionary } = require('../../../services/db/__testSupport__/nodeDatabase');
const { EVAL_EVERY } = require('../../etl/sentences');

let mockDb;
jest.mock('../../../services/db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const CACHE = path.resolve(__dirname, '../../../.etl-cache');
const CORPUS = path.join(CACHE, 'examples.utf.gz');
const SAMPLE = process.env.SAMPLE === 'dev' ? 'dev' : 'heldout';
const BAR = 0.98;
const BATCH = 400;

/** The corpus sentences of the sample, counted as scripts/etl/sentences.js counts them (an A line with its B line). */
function sample(text, offset) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let index = 0;
  for (let i = 0; i < lines.length - 1; i += 1) {
    const a = /^A: (.*?)\t/.exec(lines[i]);
    if (!a || !lines[i + 1].startsWith('B: ')) continue;
    if (index % EVAL_EVERY === offset) out.push(a[1].trim());
    index += 1;
    i += 1;
  }
  return out;
}

/** The cut of the eval's own connector list (not lineJoin's): after one of these, the sentence plainly goes on. */
const LINK_PARTICLES = new Set(['けど', 'けれど', 'けれども', 'が', 'から', 'ので', 'のに', 'し', 'ても']);
const LINK_STEPS = /^(て-form|で: … and|たら|ば: if|ても|ながら|たり|たって|ずに)/;
const isLink = (p) =>
  (p.kind === 'grammar' && p.grammar.kind === 'particle' && LINK_PARTICLES.has(p.grammar.text)) ||
  (p.kind === 'word' && p.match.steps.length > 0 && LINK_STEPS.test(p.match.steps[p.match.steps.length - 1]));

const splits = (b) => b.pieces.filter((p) => p.kind !== 'punctuation').map((p) => p.text).join(' ');
const words = (b) => b.pieces.filter((p) => p.kind !== 'punctuation').map((p) => `${p.text}${p.kind === 'word' ? `#${p.match.word.id}` : ''}`).join(' ');
const ending = (b) => {
  const p = [...b.pieces].reverse().find((x) => !(x.kind === 'punctuation' && /^\s+$/u.test(x.text)));
  if (!p) return '-';
  if (p.kind === 'word') return `word ${p.match.steps.length ? p.match.steps[p.match.steps.length - 1] : '(plain)'}`;
  if (p.kind === 'grammar') return `${p.grammar.kind} ${p.grammar.text}`;
  return p.kind === 'punctuation' ? `mark ${p.text}` : p.kind;
};
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : '-');
const tally = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
const top = (map, n = 25) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `  ${v}\t${k}`);

(hasDictionary && fs.existsSync(CORPUS) ? describe : describe.skip)('line join', () => {
  it('reads first halves as continuing and whole sentences as not', async () => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { continuesAfter, joinLines } = require('../../../utils/lineJoin');
    mockDb = createNodeDatabase();
    // One sentence, ending in one mark: the whole is the sentence without it.
    const sentences = sample(zlib.gunzipSync(fs.readFileSync(CORPUS)).toString('utf8'), SAMPLE === 'dev' ? 25 : 0).filter((s) =>
      /^[^。？！?!]+[。？！?!]$/.test(s),
    );
    const wholes = sentences.map((s) => s.slice(0, -1));
    const whole = [];
    for (let from = 0; from < wholes.length; from += BATCH) whole.push(...(await breakDownTexts(wholes.slice(from, from + BATCH))));

    // The cuts: at the first inner comma, else after the first connector piece with text after it.
    const cuts = [];
    whole.forEach((b, i) => {
      const text = wholes[i];
      const comma = b.pieces.findIndex((p, k) => p.kind === 'punctuation' && /^[、，]$/.test(p.text) && k > 0 && k < b.pieces.length - 1);
      if (comma >= 0) {
        const at = b.pieces[comma].start;
        cuts.push({ i, kind: 'comma', first: text.slice(0, at), rest: text.slice(at + 1) });
        return;
      }
      const link = b.pieces.findIndex((p, k) => k < b.pieces.length - 1 && isLink(p) && b.pieces[k + 1].kind !== 'punctuation');
      if (link >= 0) {
        const at = b.pieces[link].start + b.pieces[link].text.length;
        cuts.push({ i, kind: 'connector', first: text.slice(0, at), rest: text.slice(at) });
      }
    });
    const firsts = [];
    for (let from = 0; from < cuts.length; from += BATCH) firsts.push(...(await breakDownTexts(cuts.slice(from, from + BATCH).map((c) => c.first))));

    const fp = [];
    const fpEndings = new Map();
    const wholeEndings = new Map();
    whole.forEach((b, i) => {
      tally(wholeEndings, ending(b));
      if (continuesAfter(b.pieces)) {
        fp.push(`  ${wholes[i]}  [${ending(b)}]`);
        tally(fpEndings, ending(b));
      }
    });
    const hit = { comma: 0, connector: 0 };
    const of = { comma: 0, connector: 0 };
    const missEndings = { comma: new Map(), connector: new Map() };
    const hits = new Map();
    cuts.forEach((c, k) => {
      of[c.kind] += 1;
      if (continuesAfter(firsts[k].pieces)) {
        hit[c.kind] += 1;
        tally(hits, ending(firsts[k]));
      } else tally(missEndings[c.kind], ending(firsts[k]));
    });
    const tp = hit.comma + hit.connector;
    const precision = tp / (tp + fp.length);

    // Joining: the halves joined as joinLines does, and the other way, against the sentence as written.
    const commaCuts = cuts.filter((c) => c.kind === 'comma').slice(0, 1000);
    const linkCuts = cuts.filter((c) => c.kind === 'connector').slice(0, 1000);
    const texts = [
      ...commaCuts.map((c) => joinLines([`${c.first}、`, c.rest])),
      ...commaCuts.map((c) => joinLines([c.first, c.rest])),
      ...commaCuts.map((c) => c.first + c.rest),
      ...linkCuts.map((c) => joinLines([c.first, c.rest])),
    ];
    const joined = [];
    for (let from = 0; from < texts.length; from += BATCH) joined.push(...(await breakDownTexts(texts.slice(from, from + BATCH))));
    const same = (list, offset) => list.filter((c, k) => words(joined[offset + k]) === words(whole[c.i])).length;
    const n = commaCuts.length;
    const sameSplit = (list, offset) => list.filter((c, k) => splits(joined[offset + k]) === splits(whole[c.i])).length;
    const joining = [
      `joining (pieces other than marks, word ids included, against the sentence as written):`,
      `  comma kept, run on:            ${pct(same(commaCuts, 0), n)} of ${n} the same (the text is the sentence)`,
      `  comma lost, full-width space:  ${pct(same(commaCuts, n), n)} of ${n}`,
      `  comma lost, nothing between:   ${pct(same(commaCuts, 2 * n), n)} of ${n}`,
      `  connector cut, full-width space: ${pct(same(linkCuts, 3 * n), linkCuts.length)} of ${linkCuts.length} (nothing between is the sentence)`,
      `  the split alone (word ids aside): comma lost, space ${pct(sameSplit(commaCuts, n), n)}, nothing ${pct(sameSplit(commaCuts, 2 * n), n)}; connector, space ${pct(sameSplit(linkCuts, 3 * n), linkCuts.length)}`,
    ];
    const diffs = [];
    linkCuts.forEach((c, k) => {
      const b = joined[3 * n + k];
      if (words(b) !== words(whole[c.i])) diffs.push(`  ${wholes[c.i]}\n    written: ${words(whole[c.i])}\n    spaced:  ${words(b)}`);
    });
    commaCuts.forEach((c, k) => {
      const b = joined[2 * n + k];
      if (words(b) !== words(whole[c.i])) diffs.push(`  (nothing) ${wholes[c.i]}\n    written: ${words(whole[c.i])}\n    run on:  ${words(b)}`);
    });

    // The spoken probe lines (breakdown.md 7.2), their marks taken off: listed, not scored (some are halves of songs).
    const probe = fs
      .readFileSync(path.join(__dirname, 'spoken-lines.txt'), 'utf8')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim().replace(/[。？！?!]+$/, ''))
      .filter((l) => l && !l.startsWith('#'));
    const probed = await breakDownTexts(probe);
    const spoken = probe.map((l, k) => (continuesAfter(probed[k].pieces) ? `  continues: ${l}  [${ending(probed[k])}]` : null)).filter(Boolean);

    const head = [
      `${SAMPLE}: ${wholes.length} whole sentences, ${of.comma} cut at a comma, ${of.connector} after a connector`,
      `precision ${pct(tp, tp + fp.length)} (bar ${100 * BAR}%): ${fp.length} whole sentences read as continuing (${pct(fp.length, wholes.length)})`,
      `recall ${pct(tp, of.comma + of.connector)}: comma ${pct(hit.comma, of.comma)}, connector ${pct(hit.connector, of.connector)}`,
      ...joining,
    ];
    fs.writeFileSync(
      path.join(CACHE, `line-join-${SAMPLE}.txt`),
      [
        ...head,
        '',
        '== whole sentences read as continuing, by ending',
        ...top(fpEndings),
        '',
        '== every whole sentence, by ending (what a rule would cost)',
        ...top(wholeEndings, 40),
        '',
        '== first halves read as continuing, by ending',
        ...top(hits),
        '',
        '== first halves missed (comma), by ending',
        ...top(missEndings.comma),
        '',
        '== first halves missed (connector), by ending',
        ...top(missEndings.connector),
        '',
        '== whole sentences read as continuing',
        ...fp,
        '',
        `== spoken probe lines read as continuing (${spoken.length} of ${probe.length}; not scored)`,
        ...spoken,
        '',
        '== joined texts that break down differently',
        ...diffs,
      ].join('\n') + '\n',
    );
    console.log(head.join('\n'));
    expect(precision).toBeGreaterThanOrEqual(BAR);
  }, 1800000);
});
