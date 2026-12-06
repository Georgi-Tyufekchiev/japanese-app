'use strict';

/**
 * Pitch accent from Kanjium (accents.txt, CC BY-SA 4.0): `word<TAB>reading<TAB>accents`, the reading
 * empty for kana words. Accents are downstep positions in morae (0 = flat), comma-separated, sometimes
 * tagged by part of speech: "0,2", "(副)0,(名)3". The first is the most common pronunciation; where the
 * list is tagged, the accents of the word's own class come first (`accentsFor`).
 */

/** Kanjium's part-of-speech tags and the JMdict codes they cover. */
const TAG_OF_POS = [
  ['名', /^n($|-)/],
  ['副', /^adv($|-)/],
  ['形動', /^adj-na$/],
  ['代', /^pn$/],
  ['感', /^int$/],
];

/** Katakana written as hiragana, so カンづめ and かんづめ are one reading. */
function foldKana(text) {
  return text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** "(副)1,(形動)0,2" -> [{ tags: ['副'], numbers: [1] }, { tags: ['形動'], numbers: [0, 2] }]; a leading untagged run has no tags. */
function parseGroups(accents) {
  const groups = [];
  for (const part of accents.split(/(?=\([^)]*\))/)) {
    const tagged = /^\(([^)]*)\)/.exec(part);
    const numbers = [...part.matchAll(/\d+/g)].map((m) => Number(m[0]));
    if (numbers.length > 0) groups.push({ tags: tagged ? tagged[1].split(';') : [], numbers });
  }
  return groups;
}

/** Map of `word|reading` -> { numbers (every accent, first seen first), groups (only for a tagged list) }. */
function parseAccents(text) {
  const map = new Map();
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const [word, reading, accents] = line.split('\t');
    if (!word || !accents) continue;
    const numbers = [...new Set([...accents.matchAll(/\d+/g)].map((m) => Number(m[0])))];
    if (numbers.length === 0) continue;
    map.set(`${word}|${reading || word}`, { numbers, groups: accents.includes('(') ? parseGroups(accents) : null });
  }
  return map;
}

/** The map by kana-folded reading, built once per map. */
const foldedIndexes = new WeakMap();
function foldedIndex(map) {
  let index = foldedIndexes.get(map);
  if (!index) {
    index = new Map();
    for (const [key, entry] of map) {
      const cut = key.lastIndexOf('|');
      const folded = `${key.slice(0, cut)}|${foldKana(key.slice(cut + 1))}`;
      if (!index.has(folded)) index.set(folded, entry);
    }
    foldedIndexes.set(map, index);
  }
  return index;
}

/** The accents of the word's class first: the first sense whose part of speech names a tagged group decides. */
function orderByClass(entry, senses) {
  if (!entry.groups) return entry.numbers;
  for (const sense of senses ?? []) {
    const tags = new Set(TAG_OF_POS.filter(([, pattern]) => (sense.pos ?? []).some((p) => pattern.test(p))).map(([tag]) => tag));
    const group = entry.groups.find((g) => g.tags.some((tag) => tags.has(tag)));
    if (group) return [...new Set([...group.numbers, ...entry.numbers])];
  }
  return entry.numbers;
}

/** Morae of a kana reading (small ゃ, ァ... join the mora before). */
const moraCount = (reading) => [...reading].filter((c) => !/[ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ]/.test(c)).length;

/**
 * The accents of a dictionary word (its exact spelling and reading, else the same with katakana read as hiragana), or null.
 * A downstep past the last mora is a slip in the list (言論機関 8 of 7 morae) and is left out.
 */
function accentsFor(map, word) {
  const entry = map.get(`${word.word}|${word.reading}`) ?? foldedIndex(map).get(`${word.word}|${foldKana(word.reading)}`);
  if (!entry) return null;
  const numbers = orderByClass(entry, word.senses).filter((n) => n <= moraCount(word.reading));
  return numbers.length > 0 ? numbers : null;
}

module.exports = { accentsFor, parseAccents, foldKana };
