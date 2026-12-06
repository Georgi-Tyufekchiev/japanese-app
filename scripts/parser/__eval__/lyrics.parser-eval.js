/**
 * `npm run parser:eval` (with the others): the breakdown of the lyric files the learner saved in .etl-cache
 * (lyrics*.txt, and watched*.txt, the list Study → Data downloads; one line each, anything after a tab dropped), with and
 * without the morphological analysis. Prints the pieces the breakdown cannot read (kind "unknown"; names and sounds
 * apart) and the words cut inside a morpheme (`cut`), most frequent first, and the lines that come out differently. Reading material
 * for tuning, not a score: there is no gold answer for songs. docs/breakdown.md 6.3.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../../../services/db/__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../../../services/db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const CACHE = path.resolve(__dirname, '../../../.etl-cache');
const files = fs.existsSync(CACHE) ? fs.readdirSync(CACHE).filter((f) => /^(lyrics\d*|watched[^/\\]*)\.txt$/.test(f)) : [];
const SCRATCH = path.join(CACHE, 'parser/unidic-2.1.2.sqlite');
const describeIf = hasDictionary && files.length && fs.existsSync(SCRATCH) ? describe : describe.skip;

const show = (b) =>
  b.pieces
    .filter((p) => p.kind !== 'punctuation')
    .map((p) => p.text + (p.kind === 'word' ? `=${p.match.word.word}${p.cut ? '✂' : ''}` : p.kind === 'unknown' ? (p.name ? '=name' : p.sound ? '=sound' : '=?') : ''))
    .join(' ');

describeIf('lyrics', () => {
  it('lists what cannot be read', async () => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { analyse } = require('../../../utils/parse/lattice');
    const { openMorphDictionary } = require('../nodeDictionary');
    mockDb = createNodeDatabase();
    const morph = openMorphDictionary('2.1.2');
    const lines = files
      .flatMap((f) => fs.readFileSync(path.join(CACHE, f), 'utf8').replace(/\r\n/g, '\n').split('\n'))
      // The download writes "line<TAB>why it was listed"; only the line is read.
      .map((l) => l.split('\t')[0].trim())
      .filter((l) => /[぀-ヿ一-鿿]/.test(l));
    const hybrid = { analyse: (t) => analyse(t, morph) };
    const plain = await breakDownTexts(lines);
    const better = await breakDownTexts(lines, hybrid);
    const unknown = new Map();
    // Names and sounds (breakdown.md 7.6.1) are counted apart from what is really unknown.
    const names = new Map();
    const sounds = new Map();
    for (const b of better) {
      for (const p of b.pieces) {
        if (p.kind !== 'unknown') continue;
        const into = p.name ? names : p.sound ? sounds : unknown;
        into.set(p.text, (into.get(p.text) ?? 0) + 1);
      }
    }
    // Words whose edge falls inside a UniDic morpheme (`cut`, breakdown.md 7.6): where the two analysers disagree.
    const cut = new Map();
    for (const b of better) for (const p of b.pieces) if (p.kind === 'word' && p.cut) cut.set(p.text, (cut.get(p.text) ?? 0) + 1);
    const ranked = (m) => [...m].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t}×${n}`).join('  ');
    const out = [`${lines.length} lines`, 'UNKNOWN: ' + ranked(unknown), 'CUT: ' + ranked(cut), 'NAMES: ' + ranked(names), 'SOUNDS: ' + ranked(sounds)];
    if (process.env.SHOW_DIFF) {
      lines.forEach((l, i) => {
        if (show(plain[i]) !== show(better[i])) out.push(`\n${l}\n  plain:  ${show(plain[i])}\n  hybrid: ${show(better[i])}`);
      });
    }
    if (process.env.SHOW_ALL) lines.forEach((l, i) => out.push(`${l}\n  ${show(better[i])}`));
    fs.writeFileSync(path.join(CACHE, 'lyrics-eval.txt'), out.join('\n'));
    morph.close();
  }, 300000);
});
