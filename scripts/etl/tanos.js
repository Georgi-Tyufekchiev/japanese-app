'use strict';

/**
 * Word JLPT levels from Jonathan Waller's JLPT Resources vocabulary lists (tanos.co.uk, Creative Commons BY;
 * unofficial estimates, read from the Wayback Machine's copy, docs/example-words.md 4).
 */

const { stems } = require('../auditN5/text');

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

/** Rows of a vocabulary page: { kanji: string[], kana: string[], meaning } for each 3-cell table row with a kana cell. */
function parseTanosVocab(html) {
  const rows = [];
  for (const row of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => decodeEntities(m[1].replace(/<[^>]*>/g, '')).trim());
    if (cells.length !== 3 || !HAS_KANA.test(cells[1])) continue; // the download-links row has no kana cell
    rows.push({ kanji: cellVariants(cells[0]), kana: cellVariants(cells[1]), meaning: cells[2] });
  }
  return rows;
}

function addTo(map, key, value) {
  const set = map.get(key);
  if (set) set.add(value);
  else map.set(key, new Set([value]));
}

/** A fallback entry must beat the runner-up by this factor in corpus usage to be taken for a kana row with many homographs. */
const DOMINANT_USAGE = 5;

const isCommon = (w) => w.common !== false;
const usageOf = (w) => w.usage ?? 0;

/**
 * Indexes the word records (with `entSeq`, `forms`; `common` and `usage` when known) by form, the kana-only words by
 * reading, and the words by entry.
 */
function buildVocabIndex(words) {
  const byForm = new Map();
  const kanaOnly = new Map();
  const entryWords = new Map();
  for (const w of words) {
    for (const form of w.forms ?? [w.word, w.reading]) addTo(byForm, form, w.entSeq);
    if (w.id % 100 === 99) addTo(kanaOnly, w.reading, w.entSeq);
    const list = entryWords.get(w.entSeq);
    if (list) list.push(w);
    else entryWords.set(w.entSeq, [w]);
  }
  return { byForm, kanaOnly, entryWords };
}

/** An entry as a homograph candidate: common when any of its words is, with the usage of its most used word. */
function entryStanding(index, entry) {
  const list = index.entryWords.get(entry) ?? [];
  return { entry, common: list.some(isCommon), usage: Math.max(0, ...list.map(usageOf)) };
}

/**
 * The entries a kana-only row stands for among several homographs: the common ones when there are any (the everyday
 * コップ, not a rare entry spelt the same), else the most used (ties all kept).
 */
function preferredEntries(index, entries) {
  const standing = [...entries].map((entry) => entryStanding(index, entry));
  const common = standing.filter((e) => e.common);
  if (common.length > 0) return common.map((e) => e.entry);
  const top = Math.max(...standing.map((e) => e.usage));
  return standing.filter((e) => e.usage === top).map((e) => e.entry);
}

/**
 * Of several entries sharing a reading, the one the row means when it clearly is the everyday one (ある: 有る, used
 * thousands of times, not 或る); null when no entry stands out.
 */
function dominantEntry(index, entries) {
  const standing = [...entries].map((entry) => entryStanding(index, entry)).sort((a, b) => b.usage - a.usage);
  if (standing[0].usage > 0 && standing[0].usage >= DOMINANT_USAGE * (standing[1]?.usage ?? 0)) return standing[0].entry;
  return null;
}

const NOTES = /\([^)]*\)/g;
const ARTICLES = new Set(['a', 'an', 'the']);

/** A meaning or gloss as compared: lower case, without notes, punctuation, articles and a leading "to". */
function normalise(text) {
  const words = text.toLowerCase().replace(NOTES, ' ').split(/[^\p{L}\p{N}']+/u).filter((w) => w && !ARTICLES.has(w));
  if (words[0] === 'to') words.shift();
  return words.join(' ');
}

/** The separate meanings of a row's third cell ("coat, tennis court"), notes set apart. */
const meaningParts = (meaning) => meaning.replace(NOTES, ' ').split(/[,;/:]/).map(normalise).filter(Boolean);

/**
 * How well an entry's senses say one part of a meaning, as a key that sorts best first: [0 a gloss equal to it, 1 its
 * content words in a gloss, 2 only in a gloss's note ("to take (time or money)")], [words shared], [sense number].
 * Null when no sense says it.
 */
function meaningFit(index, entry, part) {
  const wanted = new Set(stems(part));
  const shared = (text) => new Set(stems(text).filter((s) => wanted.has(s))).size;
  let best = null;
  for (const w of index.entryWords.get(entry) ?? []) {
    (w.senses ?? []).forEach((sense, n) => {
      for (const gloss of sense.glosses) {
        const body = shared(gloss.replace(NOTES, ' '));
        const any = shared(gloss);
        const key = normalise(gloss) === part ? [0, 0, n] : body ? [1, -body, n] : any ? [2, -any, n] : null;
        if (key && (!best || compareKeys(key, best) < 0)) best = key;
      }
    });
  }
  return best;
}

const compareKeys = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** The entries a kana row's meaning names, over all its parts: per part the best fit, then common, then the most used. */
function meantEntries(row, index) {
  const candidates = new Set(row.kana.flatMap((reading) => [...(index.byForm.get(reading) ?? [])]));
  const meant = new Set();
  for (const part of meaningParts(row.meaning ?? '')) {
    let fits = [...candidates].map((entry) => ({ ...entryStanding(index, entry), key: meaningFit(index, entry, part) })).filter((c) => c.key);
    if (fits.length === 0) continue;
    const best = fits.map((c) => c.key).sort(compareKeys)[0];
    fits = fits.filter((c) => compareKeys(c.key, best) === 0);
    if (fits.some((c) => c.common)) fits = fits.filter((c) => c.common);
    const top = Math.max(...fits.map((c) => c.usage));
    for (const c of fits) if (c.usage === top) meant.add(c.entry);
  }
  return meant;
}

/**
 * The ent_seqs a row stands for (docs/example-words.md 4.2), each with the spellings it names: a spelling of the row, or a
 * kana-only word with a reading of the row. `named` is empty when the row names none (a kana row met a kanji entry).
 */
function matchRowEntries(row, index) {
  if (row.kanji.length === 0) {
    const meant = meantEntries(row, index);
    if (meant.size > 0) return withNames(row, index, meant);
  }
  return spelledEntries(row, index);
}

/** The entries of a row by its spellings alone. */
function spelledEntries(row, index) {
  const found = oldRowEntries(row, index);
  if (found.size > 0) return withoutRare(index, found);
  // A noun listed as its する verb (さんぽする, コピーする): the dictionary has the noun.
  const noun = { ...row, kanji: row.kanji.map(dropSuru), kana: row.kana.map(dropSuru) };
  return noun.kana.join() === row.kana.join() ? found : withoutRare(index, oldRowEntries(noun, index));
}

const dropSuru = (spelling) => spelling.replace(/(.)する$/u, '$1');

/** Entries spelt the same as an everyday one and never used (妻 "gable" beside 妻 "wife") take nothing from its row. */
function withoutRare(index, found) {
  const standing = [...found.keys()].map((entry) => entryStanding(index, entry));
  if (!standing.some((e) => e.common)) return found;
  return new Map(standing.filter((e) => e.common || e.usage > 0).map((e) => [e.entry, found.get(e.entry)]));
}

/** The entries of a kana row, each with its words spelt as the row spells them. */
function withNames(row, index, entries) {
  const spells = (w) => w.word === w.reading && row.kana.includes(w.word);
  return new Map([...entries].map((entry) => [entry, new Set((index.entryWords.get(entry) ?? []).filter(spells).map((w) => w.id))]));
}

const rowKey = (level, row) => JSON.stringify([Number(level), row.kanji ?? [], row.kana, row.meaning]);

/** The first match by spelling, before a する is dropped and the rare entries are left out (`spelledEntries`). */
function oldRowEntries(row, index) {
  const kana = row.kana;
  const found = new Map(); // entry -> Set of named word ids
  const add = (entry, words) => {
    const set = found.get(entry) ?? found.set(entry, new Set()).get(entry);
    for (const w of words) set.add(w.id);
  };
  if (row.kanji.length > 0) {
    for (const spelling of row.kanji) {
      for (const entry of index.byForm.get(spelling) ?? []) {
        if (!kana.some((reading) => index.byForm.get(reading)?.has(entry))) continue;
        const own = (index.entryWords.get(entry) ?? []).filter((w) => w.word === spelling);
        add(entry, own);
      }
    }
    for (const [entry, named] of found) {
      for (const w of index.entryWords.get(entry) ?? []) if (w.word === w.reading && kana.includes(w.word)) named.add(w.id);
    }
    return found;
  }
  const kanaEntries = new Set(kana.flatMap((reading) => [...(index.kanaOnly.get(reading) ?? [])]));
  if (kanaEntries.size > 0) {
    for (const entry of preferredEntries(index, kanaEntries)) {
      add(entry, (index.entryWords.get(entry) ?? []).filter((w) => w.id % 100 === 99 && kana.includes(w.reading)));
    }
    return found;
  }
  for (const reading of kana) {
    const entries = index.byForm.get(reading);
    if (!entries) continue;
    const entry = entries.size === 1 ? [...entries][0] : dominantEntry(index, entries);
    if (entry !== null) add(entry, []);
  }
  return found;
}

/** The `ent_seq`s a row stands for. */
function matchRow(row, index) {
  return new Set(matchRowEntries(row, index).keys());
}

/**
 * The words of a matched entry that take its level: the spellings the row names and the spellings the corpus uses; a
 * variant nobody writes (遭う, 逢う) never takes it just by sharing the entry. An entry always gives it to one common
 * spelling (its first), so a word the list spells another way (御苦労様) still carries it.
 */
function levelledWords(index, entry, named) {
  const list = index.entryWords.get(entry) ?? [];
  const chosen = list.filter((w) => named.has(w.id) || usageOf(w) > 0);
  if (!chosen.some(isCommon)) {
    const first = list.find(isCommon) ?? list[0];
    if (first) chosen.push(first);
  }
  return chosen;
}

/**
 * Levels from the five pages: `pages` is { 5: html, 4: html, ... }. A row on two lists takes the easier level (the
 * higher number). Returns { levels: Map<ent_seq, level>, wordLevels: Map<word id, level>, rows, matched,
 * perLevel: { level: { rows, matched } }, decisions, staleReviews }; `wordLevels` is what a word is given.
 *
 * `reviewed` (`data/tanosReviewed.json`) says what a row stands for where it has been read (`kanji` when the row has any); it goes
 * before every rule, and `entries: []` gives nothing a level. `decisions` lists the other kana rows whose meaning picked other entries
 * than their spelling, for review before a build ships; `staleReviews` the reviewed rows that no page has any more.
 */
function vocabLevels(pages, words, reviewed = []) {
  const reviews = new Map(reviewed.map((r) => [rowKey(r.level, r), r]));
  const stale = new Set(reviews.keys());
  const index = buildVocabIndex(words);
  const levels = new Map();
  const wordLevels = new Map();
  let rows = 0;
  let matched = 0;
  const perLevel = {};
  const decisions = new Map();
  for (const [level, html] of Object.entries(pages)) {
    perLevel[level] = { rows: 0, matched: 0 };
    for (const row of parseTanosVocab(html)) {
      rows += 1;
      perLevel[level].rows += 1;
      const review = reviews.get(rowKey(level, row));
      if (review) {
        stale.delete(rowKey(level, row));
        const gone = review.entries.filter((entry) => !index.entryWords.has(entry));
        if (gone.length > 0) throw new Error(`tanosReviewed.json: ${row.kana.join('/')} "${row.meaning}" names ${gone.join(', ')}, not in the dictionary`);
      }
      const entries = review ? withNames(row, index, review.entries) : matchRowEntries(row, index);
      if (row.kanji.length === 0 && !review) {
        const sorted = (map) => [...map.keys()].sort((a, b) => a - b);
        const [from, to] = [sorted(spelledEntries(row, index)), sorted(entries)];
        if (from.join() !== to.join()) {
          const decision = { level: Number(level), kana: row.kana, meaning: row.meaning, from, to };
          decisions.set(JSON.stringify(decision), decision);
        }
      }
      if (entries.size > 0) {
        matched += 1;
        perLevel[level].matched += 1;
      }
      for (const [entry, named] of entries) {
        levels.set(entry, Math.max(levels.get(entry) ?? 0, Number(level)));
        for (const w of levelledWords(index, entry, named)) wordLevels.set(w.id, Math.max(wordLevels.get(w.id) ?? 0, Number(level)));
      }
    }
  }
  const inOrder = (a, b) => b.level - a.level || a.kana.join().localeCompare(b.kana.join(), 'ja') || a.meaning.localeCompare(b.meaning, 'en');
  return { levels, wordLevels, rows, matched, perLevel, decisions: [...decisions.values()].sort(inOrder), staleReviews: [...stale].map((key) => reviews.get(key)) };
}

module.exports = { parseTanosVocab, cellVariants, buildVocabIndex, matchRow, matchRowEntries, oldRowEntries, vocabLevels };
