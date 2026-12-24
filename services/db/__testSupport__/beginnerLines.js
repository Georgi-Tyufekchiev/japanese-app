/**
 * The beginner lines (`__tests__/fixtures/beginnerLines.txt`): what each word is, how it is read and what it means there,
 * and how pieces of a line compare with that (docs/japanese-quality.md 4).
 */
const fs = require('node:fs');
const path = require('node:path');

/** [{ text, words: [{ text, longer, readings, meaning }] }] */
function readLines(name = 'beginnerLines') {
  return fs
    .readFileSync(path.join(__dirname, '../__tests__/fixtures', `${name}.txt`), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => {
      const at = l.indexOf(' ; ');
      const text = l.slice(0, at).trim();
      const words = [];
      const each = /(\S+?)=(.*?)(?=\s+[^\s=]+=|$)/g;
      for (const [, left, meaning] of l.slice(at + 3).matchAll(each)) {
        const m = /^([^(~]+)(~?)(?:\(([^)]+)\))?(~?)$/.exec(left);
        if (!m) throw new Error(`Cannot read "${left}" in: ${l}`);
        // "=?": any meaning may be shown and none may be asked; "a|\?": a when it is asked, and it need not be
        const said = meaning.trim();
        words.push({ text: m[1], longer: !!(m[2] || m[4]), readings: m[3] ? m[3].split('|') : null, meaning: said === '?' ? /(?:)/ : new RegExp(said.replace(/\|\\\?$/, ''), 'i'), ...(said === '?' ? { never: true } : /\|\\\?$/.test(said) ? { either: true } : {}) });
      }
      return { text, words };
    });
}

/** What a word may be shown with in one piece: an ending (です, でした), or the お of politeness before it. */
const ENDING = /^(?:です|でした|だ|な|に|で|なら|なる)$/;
function fits(piece, start, word) {
  const { surface } = piece;
  if (piece.start === start) {
    if (surface === word.text) return true;
    if (surface.startsWith(word.text)) return word.longer || ENDING.test(surface.slice(word.text.length));
    // and an ending may be a piece of its own
    const rest = word.text.slice(surface.length);
    return word.text.startsWith(surface) && (rest === 'に' || (surface.length > 1 && /^[ぁ-ゖ]+$/.test(rest)));
  }
  return piece.start === start - 1 && /^[おご]/.test(surface) && surface.slice(1).startsWith(word.text) && (word.longer || surface.length === word.text.length + 1 || ENDING.test(surface.slice(1 + word.text.length)));
}
const inside = (line, word, piece) => {
  const at = line.text.indexOf(word.text);
  return at >= piece.start && at + word.text.length <= piece.start + piece.surface.length;
};

/**
 * One word against the line's pieces (`{ surface, reading, gloss, uncertain }`): null when all is right, else what is wrong:
 * 'cut' (no piece is that word), 'reading' or 'meaning'.
 */
function judge(line, word, pieces) {
  const from = line.text.indexOf(word.text);
  let at = 0;
  const placed = pieces.map((p) => {
    const start = line.text.indexOf(p.surface, at);
    at = start + p.surface.length;
    return { ...p, start };
  });
  // a word may stand twice in a line (石川さんは石川に): any place will do
  for (let start = from; start >= 0; start = line.text.indexOf(word.text, start + 1)) {
    const piece = placed.find((p) => p.kind !== 'punct' && fits(p, start, word));
    if (!piece) {
      // おなかがすいた as the dictionary's one expression, its meaning that of one of its words here
      const whole = placed.find((p) => p.kind === 'word' && p.start <= start && p.start + p.surface.length >= start + word.text.length && line.words.some((w) => w.meaning.source !== '^$' && inside(line, w, p) && w.meaning.test(p.gloss ?? '')));
      if (whole) return { wrong: null, piece: whole };
      continue;
    }
    const kana = piece.reading ?? piece.surface;
    if (word.readings && !word.readings.some((r) => (piece.surface !== word.text ? kana.startsWith(r) || r.startsWith(kana) || kana.replace(/^[おご]/, '').startsWith(r) : kana === r))) return { wrong: 'reading', piece };
    const gloss = piece.phrase?.gloss ?? piece.gloss ?? '';
    return word.meaning.test(gloss) || word.meaning.test(piece.gloss ?? '') ? { wrong: null, piece } : { wrong: 'meaning', piece };
  }
  return { wrong: 'cut', piece: placed.find((p) => p.start <= from && p.start + p.surface.length > from) };
}

/**
 * All the lines as Reels has them (`song`) and as every other screen does (`plain`: the breakdown alone). Per word: is it
 * wrong, and would a quiz grade it? A word counts as graded wrong also where only its phrase has the right meaning, as the
 * quiz asks the word's own. The database must be mocked by the test (`../connection`).
 */
async function measure(lines) {
  const { breakDownTexts } = require('../breakdown');
  const { correctedPieces } = require('../songWords');
  const { withSetPhrases } = require('../setPhrases');
  const { toSongPieces } = require('../songImport');
  const { asksMeaning } = require('../../../utils/reelsFeed');
  const broken = await breakDownTexts(lines.map((l) => l.text));
  const songs = await withSetPhrases(await correctedPieces(broken));
  const asSong = lines.map((_, n) => toSongPieces(songs[n].pieces, songs[n].phrases));
  const read = (p) => (p.furigana ? p.furigana.map((f) => f.reading || f.text).join('') : p.text);
  // a number and its counter are two pieces there, right when they are read right together: 三 + 階
  const counted = (pieces) =>
    pieces.reduce((out, p) => {
      const last = out.at(-1);
      if (last && /^[一二三四五六七八九十百何]+$/.test(last.text) && /^[十百千本枚人時分回階冊個杯匹円]$/.test(p.text)) {
        const gloss = [last.gloss ?? last.match?.word.meaning, p.match?.word.meaning].join('; ');
        out[out.length - 1] = { ...last, text: last.text + p.text, furigana: [{ text: last.text + p.text, reading: read(last) + read(p) }], gloss };
      } else out.push(p);
      return out;
    }, []);
  const asPlain = broken.map(({ pieces }) =>
    counted(pieces).map((p) => ({
      surface: p.text,
      kind: p.kind === 'punctuation' ? 'punct' : p.kind,
      reading: p.furigana?.some((f) => f.reading) ? p.furigana.map((f) => f.reading || f.text).join('') : null,
      gloss: p.gloss ?? (p.kind === 'word' ? p.match.word.meaning : p.kind === 'grammar' ? p.grammar.meaning : p.name ? 'name' : null),
    })),
  );
  const tally = (all, graded) => {
    const counts = { words: 0, cut: 0, reading: 0, meaning: 0, wrong: 0, graded: 0, asked: 0 };
    const wrong = [];
    lines.forEach((line, n) => {
      for (const word of line.words) {
        counts.words += 1;
        const { wrong: what, piece } = judge(line, word, all[n]);
        const asked = graded && piece?.kind === 'word' && asksMeaning(piece);
        if (asked) counts.asked += 1;
        const misled = asked && (what !== null || (piece.phrase !== undefined && !word.meaning.test(piece.gloss ?? '')));
        if (misled) counts.graded += 1;
        if (what === null && !misled) continue;
        if (what) {
          counts[what] += 1;
          counts.wrong += 1;
        }
        const shown = piece ? `${piece.surface}[${piece.reading ?? ''}] ${piece.gloss ?? ''}` : '-';
        wrong.push({ line: line.text, word: word.text, what, graded: misled, text: `${misled ? 'GRADED ' : ''}${what ?? 'phrase'} ${word.text} → ${shown} | ${all[n].map((p) => p.surface).join('/')}` });
      }
    });
    return { counts, wrong };
  };
  return { song: tally(asSong, true), plain: tally(asPlain, false), pieces: asSong };
}

module.exports = { readLines, judge, measure };
