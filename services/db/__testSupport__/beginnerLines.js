/**
 * The beginner lines (`__tests__/fixtures/beginnerLines.txt`): what each word is, how it is read and what it means there,
 * and how pieces of a song line compare with that.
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
        words.push({ text: m[1], longer: !!(m[2] || m[4]), readings: m[3] ? m[3].split('|') : null, meaning: new RegExp(meaning.trim(), 'i') });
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
    return word.text.startsWith(surface) && surface.length > 1 && /^[ぁ-ゖ]+$/.test(word.text.slice(surface.length));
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

module.exports = { readLines, judge };
