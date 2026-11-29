'use strict';

const { isKanji } = require('./text');
const { alignFurigana, buildFuriganaSegments, matchReading } = require('./furigana');

/**
 * Adds furigana segments and an estimated JLPT level to each word, and binds every kanji in it
 * to the reading it takes there (word_kanji rows).
 */
function linkWords(words, furiganaMap, kanjiByLiteral) {
  const linked = [];
  const wordKanji = [];

  for (const w of words) {
    const chars = Array.from(w.word);
    // Without a JmdictFurigana line, the reading is placed by the spelling's kana and the kanji's readings; such a
    // kanji is bound only to a reading it matches (a raw untyped reading needs JmdictFurigana's word for it).
    const listed = furiganaMap.get(`${w.word}|${w.reading}`);
    const segments = listed ?? alignFurigana(w.word, w.reading, kanjiByLiteral) ?? [];

    // JMdict has no JLPT data; estimate a word's level from its hardest kanji (N1 = 1 is hardest).
    // Kana-only words have nothing to estimate from.
    // Less common words get none: a rare word of easy kanji is not an easy word.
    const levels = chars.filter(isKanji).map((c) => kanjiByLiteral.get(c)?.jlpt ?? null);
    const jlpt = w.common === false || levels.length === 0 || levels.includes(null) ? null : Math.min(...levels);

    linked.push({ ...w, jlpt, furigana: buildFuriganaSegments(w.word, w.reading, segments) });

    const seen = new Set();
    let previousType = null; // the binding of the character before, for matchReading's afterOn
    chars.forEach((ch, position) => {
      const kanji = kanjiByLiteral.get(ch);
      const afterOn = previousType === 'on';
      previousType = null;
      if (!kanji) return;
      // A segment spanning exactly this character gives its individual reading; multi-character
      // segments are jukujikun/ateji (今日 きょう) with no per-kanji reading.
      const segment = segments.find((s) => s.start === position && s.end === position);
      const following = chars.slice(position + 1).join('');
      const matched = segment && matchReading(kanji, segment.rt, following, position === 0, afterOn);
      const binding =
        matched && (listed || matched.readingType !== null) ? matched : { kanjiReading: null, readingType: null };
      previousType = binding.readingType;
      if (seen.has(ch)) return;
      seen.add(ch);
      wordKanji.push({ wordId: w.id, kanjiId: kanji.id, position, ...binding });
    });
  }
  return { words: linked, wordKanji };
}

module.exports = { linkWords };
