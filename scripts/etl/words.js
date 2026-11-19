'use strict';

const { isKanji } = require('./text');
const { buildFuriganaSegments, matchReading } = require('./furigana');

/**
 * Adds furigana segments and an estimated JLPT level to each word, and binds every kanji in it
 * to the reading it takes there (word_kanji rows).
 */
function linkWords(words, furiganaMap, kanjiByLiteral) {
  const linked = [];
  const wordKanji = [];

  for (const w of words) {
    const chars = Array.from(w.word);
    const segments = furiganaMap.get(`${w.word}|${w.reading}`) ?? [];

    // JMdict has no JLPT data; estimate a word's level from its hardest kanji (N1 = 1 is hardest).
    // Kana-only words have nothing to estimate from.
    // Less common words get none: a rare word of easy kanji is not an easy word.
    const levels = chars.filter(isKanji).map((c) => kanjiByLiteral.get(c)?.jlpt ?? null);
    const jlpt = w.common === false || levels.length === 0 || levels.includes(null) ? null : Math.min(...levels);

    linked.push({ ...w, jlpt, furigana: buildFuriganaSegments(w.word, w.reading, segments) });

    const seen = new Set();
    chars.forEach((ch, position) => {
      const kanji = kanjiByLiteral.get(ch);
      if (!kanji || seen.has(ch)) return;
      seen.add(ch);
      // A segment spanning exactly this character gives its individual reading; multi-character
      // segments are jukujikun/ateji (今日 きょう) with no per-kanji reading.
      const segment = segments.find((s) => s.start === position && s.end === position);
      const binding = segment
        ? matchReading(kanji, segment.rt, chars.slice(position + 1).join(''), position === 0)
        : { kanjiReading: null, readingType: null };
      wordKanji.push({ wordId: w.id, kanjiId: kanji.id, position, ...binding });
    });
  }
  return { words: linked, wordKanji };
}

module.exports = { linkWords };
