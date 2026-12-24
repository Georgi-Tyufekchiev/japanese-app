/**
 * Common words written in kana (docs/japanese-quality.md 5): corpus sentences whose kanji say which word stands where, with one
 * common word put in kana. The word is known, so whether it is cut, taken for another word, and asked about wrongly can be
 * counted over hundreds of sentences with nothing written by hand. `half` 1 is held out: no rule may be tuned on it.
 */
/** Lines of one word at most: 彼 is in one sentence of eight. */
const EACH = 3;

async function kanaLines({ count = 1400, half = 0 } = {}) {
  const { getDatabase } = require('../connection');
  const { breakDownTexts } = require('../breakdown');
  const rows = await getDatabase().getAllAsync('SELECT id, japanese, english FROM sentences WHERE flags = 0 AND length(japanese) BETWEEN 8 AND 26 AND id % 2 = ? ORDER BY (id * 7919) % 100003, id LIMIT ?', half, count);
  const broken = await breakDownTexts(rows.map((r) => r.japanese));
  const lines = [];
  const times = new Map();
  rows.forEach((row, n) => {
    const words = broken[n].pieces.filter((p) => p.kind === 'word' && /^\p{Script=Han}+[ぁ-ん]*$/u.test(p.text) && p.match.word.usage >= 40 && p.furigana.every((f) => f.reading || /^[ぁ-ん]+$/.test(f.text)));
    if (words.length === 0) return;
    const p = words[(row.id * 31) % words.length];
    const kana = p.furigana.map((f) => f.reading || f.text).join('');
    const seen = times.get(p.match.word.id) ?? 0;
    if (kana.length < 2 || seen >= EACH) return;
    times.set(p.match.word.id, seen + 1);
    const text = row.japanese.slice(0, p.start) + kana + row.japanese.slice(p.start + p.text.length);
    lines.push({ text, start: p.start, end: p.start + kana.length, kana, word: p.match.word, english: row.english });
  });
  return lines;
}

/** The lines as Reels has them: found, taken for another word, or cut; and what a quiz would ask there, right and wrong. */
async function measureKana(options) {
  const { breakDownTexts } = require('../breakdown');
  const { correctedPieces } = require('../songWords');
  const { withSetPhrases } = require('../setPhrases');
  const { toSongPieces } = require('../songImport');
  const { asksMeaning } = require('../../../utils/reelsFeed');
  const { meansAlike } = require('../../../utils/glossLikeness');
  const lines = await kanaLines(options);
  const songs = await withSetPhrases(await correctedPieces(await breakDownTexts(lines.map((l) => l.text))));
  const counts = { lines: lines.length, found: 0, other: 0, cut: 0, asked: 0, wrong: 0 };
  const wrongs = [];
  lines.forEach((line, n) => {
    let at = 0;
    const pieces = toSongPieces(songs[n].pieces, songs[n].phrases).map((p) => ({ ...p, start: (at = line.text.indexOf(p.surface, at)), end: (at += p.surface.length) }));
    const over = pieces.filter((p) => p.start < line.end && p.end > line.start);
    const whole = over.length === 1 && over[0].start <= line.start && over[0].end >= line.end;
    const all = line.word.senses.flatMap((s) => s.glosses).join('; ');
    const right = (p) => p.wordId === line.word.id || meansAlike(p.gloss, all);
    counts[whole ? (right(over[0]) ? 'found' : 'other') : 'cut'] += 1;
    for (const p of over) {
      if (p.kind !== 'word' || !asksMeaning(p)) continue;
      counts.asked += 1;
      // しゅちょう + した for 主張した: both are what they say
      if (p.start > line.start && right(over[0]) && over[0].end === p.start && /^to do\b/.test(p.gloss)) continue;
      if ((whole || (p.start >= line.start && p.end <= line.end && p.start === line.start && p.end === line.end)) && right(p)) continue;
      if (p.start >= line.end || (p.start === line.start && p.wordId === line.word.id)) continue;
      counts.wrong += 1;
      wrongs.push({ word: line.word.word, piece: p, text: `${line.word.word} → ${p.surface} "${p.gloss}" in ${line.text}` });
    }
  });
  return { counts, wrongs };
}

module.exports = { kanaLines, measureKana };
