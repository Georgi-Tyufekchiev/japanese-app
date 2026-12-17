/**
 * `npm run parser:eval` (with the others): the breakdown of the lyric files the learner saved in .etl-cache
 * (lyrics*.txt, and watched*.txt, the list Study → Data downloads; one line each, anything after a tab dropped), with and
 * without the morphological analysis. Speaker tags and caption rows come off each line first (utils/subtitleText.ts, breakdown.md
 * 7.6.5), and each file is one source for the show's own words (utils/showTerms.ts), listed apart as names and sounds are. Prints the pieces the breakdown cannot read (kind "unknown"; names and sounds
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

const JAPANESE = /[぀-ヿ一-鿿]/;

const show = (b, terms = new Set()) => {
  const { termPieceIndexes } = require('../../../utils/showTerms');
  const inTerm = termPieceIndexes(b.pieces, terms);
  return b.pieces
    .map((p, i) => [p, i])
    .filter(([p]) => p.kind !== 'punctuation')
    .map(([p, i]) => p.text + (p.kind === 'word' ? `=${p.match.word.word}${p.cut ? '✂' : ''}` : p.kind === 'unknown' ? (p.name ? '=name' : p.sound ? '=sound' : inTerm.has(i) ? '=term' : '=?') : ''))
    .join(' ');
};

describeIf('lyrics', () => {
  it('lists what cannot be read', async () => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { analyse } = require('../../../utils/parse/lattice');
    const { spokenText } = require('../../../utils/subtitleText');
    const { showTerms, termPieceIndexes, unreadStretches } = require('../../../utils/showTerms');
    const { unreadFigures } = require('../../../utils/unreadFigures');
    const { openMorphDictionary } = require('../nodeDictionary');
    mockDb = createNodeDatabase();
    // People's names (JMnedict), as Onigi Reader has them, when names.db is built (npm run names:build; breakdown.md 7.6.8).
    const NAMES = path.join(CACHE, 'names.db');
    if (fs.existsSync(NAMES)) await mockDb.runAsync('ATTACH DATABASE ? AS names', NAMES);
    const morph = openMorphDictionary('2.1.2');
    // One entry per line: its file, as written, and what is spoken (speaker tags and caption rows off).
    const entries = files.flatMap((file) =>
      fs
        .readFileSync(path.join(CACHE, file), 'utf8')
        .replace(/\r\n/g, '\n')
        .split('\n')
        // The download writes "line<TAB>why it was listed"; only the line is read.
        .map((l) => l.split('\t')[0].trim())
        .map((raw) => ({ file, raw, spoken: spokenText(raw) }))
        .filter(({ raw }) => JAPANESE.test(raw)),
    );
    const tally = { tags: 0, captionLines: 0 };
    for (const e of entries) {
      tally.tags += e.spoken.tags.length;
      if (e.spoken.captionOnly) tally.captionLines += 1;
    }
    const spoken = entries.filter((e) => !e.spoken.captionOnly && JAPANESE.test(e.spoken.text));
    const lines = spoken.map((e) => e.spoken.text.trim());
    const hybrid = { analyse: (t) => analyse(t, morph) };
    const plain = await breakDownTexts(lines);
    const better = await breakDownTexts(lines, hybrid);
    // The show's own words (breakdown.md 7.6.5): per file, the unread katakana and kanji met in two or more lines.
    const termsOf = new Map(files.map((f) => [f, showTerms(better.filter((_, i) => spoken[i].file === f))]));
    const unknown = new Map();
    // Names, sounds and terms (breakdown.md 7.6.1, 7.6.5) are counted apart from what is really unknown.
    const names = new Map();
    const sounds = new Map();
    const terms = new Map();
    const unread = new Map(files.map((f) => [f, { lines: 0, unread: 0, cutOnly: 0 }]));
    better.forEach((b, i) => {
      const file = spoken[i].file;
      const inTerm = termPieceIndexes(b.pieces, termsOf.get(file));
      let isUnread = false;
      let isCut = false;
      b.pieces.forEach((p, j) => {
        if (p.kind === 'word' && p.cut) isCut = true;
        if (p.kind !== 'unknown') return;
        const into = p.name ? names : p.sound ? sounds : inTerm.has(j) ? null : unknown;
        if (into) into.set(p.text, (into.get(p.text) ?? 0) + 1);
        // What the overlay lists as unread (reader/src/overlay/unreadLines.ts): Japanese, no name, sound or term.
        if (into === unknown && JAPANESE.test(p.text)) isUnread = true;
      });
      for (const stretch of unreadStretches(b.pieces)) {
        if (stretch.indexes.every((j) => inTerm.has(j))) terms.set(stretch.text, (terms.get(stretch.text) ?? 0) + 1);
      }
      const row = unread.get(file);
      row.lines += 1;
      if (isUnread || isCut) row.unread += 1;
      if (!isUnread && isCut) row.cutOnly += 1;
    });
    // Words whose edge falls inside a UniDic morpheme (`cut`, breakdown.md 7.6): where the two analysers disagree.
    const cut = new Map();
    for (const b of better) for (const p of b.pieces) if (p.kind === 'word' && p.cut) cut.set(p.text, (cut.get(p.text) ?? 0) + 1);
    const ranked = (m) => [...m].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t}×${n}`).join('  ');
    const out = [
      `${lines.length} lines`,
      'UNKNOWN: ' + ranked(unknown),
      'CUT: ' + ranked(cut),
      'NAMES: ' + ranked(names),
      'SOUNDS: ' + ranked(sounds),
      'TERMS: ' + ranked(terms),
      `CAPTIONS: ${tally.tags} speaker tags and ${tally.captionLines} caption-only lines taken out`,
      ...[...unread].map(([f, r]) => `UNREAD ${f}: ${r.unread} of ${r.lines} lines, ${r.cutOnly} only a cut word (${entries.filter((e) => e.file === f).length} in the file)`),
      // The honest figure (utils/unreadFigures.ts): lines left with only a sound, term or guessed name still have no word.
      ...files.map((f) => {
        const g = unreadFigures(better.filter((_, i) => spoken[i].file === f), termsOf.get(f));
        return `NO WORD ${f}: ${g.noWord} of ${g.lines} lines (${g.unread} unread + ${g.labelledOnly} only labelled), ${g.read} read with a word`;
      }),
    ];
    if (process.env.SHOW_DIFF) {
      lines.forEach((l, i) => {
        if (show(plain[i]) !== show(better[i])) out.push(`
${l}
  plain:  ${show(plain[i], termsOf.get(spoken[i].file))}
  hybrid: ${show(better[i], termsOf.get(spoken[i].file))}`);
      });
    }
    if (process.env.SHOW_ALL) {
      let at = 0;
      for (const e of entries) {
        if (spoken[at] === e) out.push(`${e.raw}
  ${show(better[at], termsOf.get(e.file))}`), (at += 1);
        else out.push(`${e.raw}
  (caption)`);
      }
    }
    fs.writeFileSync(path.join(CACHE, process.env.LYRICS_EVAL_OUT || 'lyrics-eval.txt'), out.join('\n'));
    morph.close();
  }, 300000);
});
