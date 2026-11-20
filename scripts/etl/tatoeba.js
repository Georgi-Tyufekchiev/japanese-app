'use strict';

/**
 * Parsers for the Tatoeba exports (https://downloads.tatoeba.org/exports/, CC BY 2.0 FR; docs/tatoeba.md 2).
 * Every parser is pure: it takes the text of one export and returns plain data. Exports are tab-separated, `\N` is
 * null, line ends are normalised by the caller (`readSource`) but tolerated here. Nothing reads these files yet
 * (db:build still takes its sentences from the Tanaka corpus); docs/tatoeba.md 8, steps T2-T3.
 */

const NULL = '\\N';

function rows(text) {
  return text.split(/\r?\n/).filter((line) => line !== '').map((line) => line.split('\t'));
}

const orNull = (value) => (value === undefined || value === NULL || value === '' ? null : value);
const toId = (value) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

/**
 * `jpn_sentences_detailed.tsv`: id, language, text, owner, date added, date modified.
 * Returns [{ id, text, owner, added, modified }] for Japanese lines (owner and dates null when unknown).
 */
function parseJapaneseSentences(text) {
  const out = [];
  for (const [id, lang, sentence, owner, added, modified] of rows(text)) {
    const n = toId(id);
    if (n === null || lang !== 'jpn' || !sentence) continue;
    out.push({ id: n, text: sentence, owner: orNull(owner), added: orNull(added), modified: orNull(modified) });
  }
  return out;
}

/**
 * `eng_sentences.tsv`: id, language, text. Returns Map id -> text. The file has two million lines, so pass the ids
 * that matter (a Set or Map of English ids) to keep only those.
 */
function parseEnglishSentences(text, wanted = null) {
  const out = new Map();
  for (const [id, lang, sentence] of rows(text)) {
    const n = toId(id);
    if (n === null || lang !== 'eng' || !sentence) continue;
    if (wanted && !wanted.has(n)) continue;
    out.set(n, sentence);
  }
  return out;
}

/** `jpn-eng_links.tsv`: Japanese id, English id. Returns [{ jpn, eng }] in file order. */
function parseLinks(text) {
  const out = [];
  for (const [jpn, eng] of rows(text)) {
    const a = toId(jpn);
    const b = toId(eng);
    if (a !== null && b !== null) out.push({ jpn: a, eng: b });
  }
  return out;
}

/** The English ids linked to each Japanese id: Map jpn -> [eng ids] in file order (the lowest id is not assumed first). */
function linksByJapanese(links) {
  const map = new Map();
  for (const { jpn, eng } of links) {
    const list = map.get(jpn);
    if (list) list.push(eng);
    else map.set(jpn, [eng]);
  }
  return map;
}

/** `jpn_tags.tsv`: sentence id, tag. Returns Map id -> [tags] (lower case, in file order, no duplicates). */
function parseTags(text) {
  const map = new Map();
  for (const [id, tag] of rows(text)) {
    const n = toId(id);
    const name = orNull(tag)?.trim().toLowerCase();
    if (n === null || !name) continue;
    const list = map.get(n);
    if (!list) map.set(n, [name]);
    else if (!list.includes(name)) list.push(name);
  }
  return map;
}

/**
 * `jpn_user_languages.tsv`: language, skill level (0-5, `\N` unknown), username, details. Returns Map username ->
 * level for Japanese (the highest when a user is listed twice). Users without a level are left out.
 */
function parseSkillLevels(text) {
  const map = new Map();
  for (const [lang, level, user] of rows(text)) {
    const name = orNull(user);
    const n = orNull(level) === null ? NaN : Number(level);
    if (lang !== 'jpn' || !name || !Number.isInteger(n)) continue;
    map.set(name, Math.max(n, map.get(name) ?? 0));
  }
  return map;
}

/** Native speakers (skill level 5) from `parseSkillLevels`. */
function nativeUsers(levels) {
  return new Set([...levels].filter(([, level]) => level === 5).map(([user]) => user));
}

/**
 * `jpn_sentences_base.tsv`: id, base. `\N`: unknown; 0: an original sentence; another id: translated from that
 * sentence. Returns Map id -> 0 | base id; unknown lines are left out.
 */
function parseBase(text) {
  const map = new Map();
  for (const [id, base] of rows(text)) {
    const n = toId(id);
    if (n === null || orNull(base) === null) continue;
    const b = Number(base);
    if (Number.isSafeInteger(b) && b >= 0) map.set(n, b);
  }
  return map;
}

/**
 * `jpn_indices.csv` (inside jpn_indices.tar.bz2): Japanese id, English id, then the index (the B line, space
 * separated, absent for lines nobody indexed). Returns [{ jpn, eng, tokens }] with `tokens` a string or null.
 */
function parseIndices(text) {
  const out = [];
  for (const [jpn, eng, tokens] of rows(text)) {
    const a = toId(jpn);
    const b = toId(eng);
    if (a !== null && b !== null) out.push({ jpn: a, eng: b, tokens: orNull(tokens) });
  }
  return out;
}

/**
 * One line of `users_sentences.csv`: username, sentence id, correctness (-1 not ok, 0 unsure, 1 ok), date added,
 * date modified. Returns { user, id, correctness } or null for a line that isn't one.
 */
function parseReviewLine(line) {
  const [user, id, correctness] = line.replace(/\r$/, '').split('\t');
  const n = toId(id);
  const c = Number(correctness);
  if (!user || n === null || (c !== -1 && c !== 0 && c !== 1)) return null;
  return { user, id: n, correctness: c };
}

/** An empty tally for `addReview`. */
function reviewTally() {
  return new Map();
}

/**
 * Adds one parsed review to a tally (Map id -> { up, down, unsure, downBy }) when its sentence is one of `ids`.
 * `downBy` lists who said "not ok", so a caller can tell native reviewers from the rest.
 */
function addReview(tally, review, ids) {
  if (!review || !ids.has(review.id)) return;
  let entry = tally.get(review.id);
  if (!entry) {
    entry = { up: 0, down: 0, unsure: 0, downBy: [] };
    tally.set(review.id, entry);
  }
  if (review.correctness === 1) entry.up++;
  else if (review.correctness === 0) entry.unsure++;
  else {
    entry.down++;
    entry.downBy.push(review.user);
  }
}

/** Reviews of the given Japanese ids from the whole text of `users_sentences.csv` (small inputs and tests). */
function parseReviews(text, ids) {
  const tally = reviewTally();
  for (const line of text.split('\n')) if (line) addReview(tally, parseReviewLine(line), ids);
  return tally;
}

/**
 * Streams `users_sentences.csv` (99 MB, all languages) from disk and tallies the reviews of the given Japanese ids.
 * Only the tally is kept in memory.
 */
async function readReviews(file, ids) {
  const fs = require('node:fs');
  const readline = require('node:readline');
  const tally = reviewTally();
  const lines = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of lines) if (line) addReview(tally, parseReviewLine(line), ids);
  return tally;
}

module.exports = {
  addReview,
  linksByJapanese,
  nativeUsers,
  parseBase,
  parseEnglishSentences,
  parseIndices,
  parseJapaneseSentences,
  parseLinks,
  parseReviewLine,
  parseReviews,
  parseSkillLevels,
  parseTags,
  readReviews,
  reviewTally,
};
