'use strict';

/**
 * Word JLPT levels from Jonathan Waller's JLPT Resources vocabulary lists (tanos.co.uk, Creative Commons BY;
 * unofficial estimates, read from the Wayback Machine's copy, docs/example-words.md 4).
 */

const HAS_KANA = /[ぁ-ゖァ-ヺ]/;
const SEPARATORS = /[、,/／\s　]+/;

function decodeEntities(text) {
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

/**
 * The spellings in one cell. Separators are 、 , / ／ and white space; ・ splits too (はいけん・する) but the
 * light verb する is dropped; a bracketed ending (あたたか(い)) gives both forms; ～ is stripped.
 */
function cellVariants(cell) {
  const text = cell.replace(/[～〜]/g, '').trim();
  const bracket = /^(.*?)[(（]([^)）]*)[)）](.*)$/.exec(text);
  if (bracket) return [...cellVariants(bracket[1] + bracket[3]), ...cellVariants(bracket[1] + bracket[2] + bracket[3])];
  const out = [];
  for (const chunk of text.split(SEPARATORS)) {
    chunk.split('・').forEach((part, i) => {
      if (part && !(i > 0 && part === 'する')) out.push(part);
    });
  }
  return [...new Set(out)];
}

/** Rows of a vocabulary page: { kanji: string[], kana: string[] } for each 3-cell table row with a kana cell. */
function parseTanosVocab(html) {
  const rows = [];
  for (const row of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => decodeEntities(m[1].replace(/<[^>]*>/g, '')).trim());
    if (cells.length !== 3 || !HAS_KANA.test(cells[1])) continue; // the download-links row has no kana cell
    rows.push({ kanji: cellVariants(cells[0]), kana: cellVariants(cells[1]) });
  }
  return rows;
}

function addTo(map, key, value) {
  const set = map.get(key);
  if (set) set.add(value);
  else map.set(key, new Set([value]));
}

/** Indexes the word records (with `entSeq`, `forms`) by form, and the kana-only words by reading. */
function buildVocabIndex(words) {
  const byForm = new Map();
  const kanaOnly = new Map();
  for (const w of words) {
    for (const form of w.forms ?? [w.word, w.reading]) addTo(byForm, form, w.entSeq);
    if (w.id % 100 === 99) addTo(kanaOnly, w.reading, w.entSeq);
  }
  return { byForm, kanaOnly };
}

/** The `ent_seq`s a row stands for (docs/example-words.md 4.2). */
function matchRow(row, index) {
  const kana = row.kana;
  const found = new Set();
  if (row.kanji.length > 0) {
    for (const spelling of row.kanji) {
      for (const entry of index.byForm.get(spelling) ?? []) {
        if (kana.some((reading) => index.byForm.get(reading)?.has(entry))) found.add(entry);
      }
    }
    return found;
  }
  for (const reading of kana) {
    for (const entry of index.kanaOnly.get(reading) ?? []) found.add(entry);
  }
  if (found.size > 0) return found;
  for (const reading of kana) {
    const entries = index.byForm.get(reading);
    if (entries?.size === 1) for (const entry of entries) found.add(entry);
  }
  return found;
}

/**
 * Levels by entry from the five pages: `pages` is { 5: html, 4: html, ... }. A row on two lists takes the easier
 * level (the higher number). Returns { levels: Map<ent_seq, level>, rows, matched, perLevel: { level: { rows, matched } } }.
 */
function vocabLevels(pages, words) {
  const index = buildVocabIndex(words);
  const levels = new Map();
  let rows = 0;
  let matched = 0;
  const perLevel = {};
  for (const [level, html] of Object.entries(pages)) {
    perLevel[level] = { rows: 0, matched: 0 };
    for (const row of parseTanosVocab(html)) {
      rows += 1;
      perLevel[level].rows += 1;
      const entries = matchRow(row, index);
      if (entries.size > 0) {
        matched += 1;
        perLevel[level].matched += 1;
      }
      for (const entry of entries) levels.set(entry, Math.max(levels.get(entry) ?? 0, Number(level)));
    }
  }
  return { levels, rows, matched, perLevel };
}

module.exports = { parseTanosVocab, cellVariants, buildVocabIndex, matchRow, vocabLevels };
