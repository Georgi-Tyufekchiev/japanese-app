'use strict';

/**
 * Pitch accent from Kanjium (accents.txt, CC BY-SA 4.0): `word<TAB>reading<TAB>accents`, the reading
 * empty for kana words. Accents are downstep positions in morae (0 = flat), comma-separated, sometimes
 * tagged by part of speech: "0,2", "(副)0,(名)3". The first is the most common pronunciation.
 */
function parseAccents(text) {
  const map = new Map();
  for (const line of text.split('\n')) {
    const [word, reading, accents] = line.split('\t');
    if (!word || !accents) continue;
    const numbers = [...new Set([...accents.matchAll(/\d+/g)].map((m) => Number(m[0])))];
    if (numbers.length > 0) map.set(`${word}|${reading || word}`, numbers);
  }
  return map;
}

/** The accents of a dictionary word, or null when Kanjium has none. */
function accentsFor(map, word) {
  return map.get(`${word.word}|${word.reading}`) ?? null;
}

module.exports = { accentsFor, parseAccents };
