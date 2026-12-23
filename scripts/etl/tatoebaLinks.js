'use strict';

/**
 * The links of the Tatoeba lines that have no Tanaka index line (docs/tatoeba.md 8, step T2).
 *
 * `npm run tatoeba:link` (scripts/etl/__eval__/link.tatoeba-link.js) breaks every such line down with the phone's
 * breakdown and writes `.etl-cache/tatoeba/links.jsonl`: one JSON object per line, `{ id, v, hash, words, unknown }`,
 * `words` being [wordId, surface] pairs in text order. `db:build` reads the file back with `loadLinks`, which keeps a
 * link only while its line's text still hashes the same and every word id still exists; the others are skipped and
 * counted, and a missing file means that only index lines are stored. Everything here is pure except `readCandidates`
 * and `loadLinks` (they read files). Word ids are stable across rebuilds, so the previous dict.db is a safe input.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

/**
 * The version of the rules the links are made with (the phone's corrections, `correctedPieces` in services/db/songWords.ts). Bump it
 * when they change: `db:build` then skips the links made before and asks for `npm run tatoeba:link`.
 */
const LINK_RULES = 2;

/** Where the file lives, inside the cache folder. */
const linksFile = (cacheDir) => path.join(cacheDir, 'tatoeba', 'links.jsonl');

/** A short fingerprint of a line's text: a link is valid only for the text it was made from. */
function lineHash(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16);
}

/** The ids of the Tanaka index's lines (the `y` of `#ID=x_y`) that have a B line, as the sentence step reads them. */
function indexLineIds(corpusText) {
  const ids = new Set();
  const lines = corpusText.split(/\r?\n/);
  for (let i = 0; i < lines.length - 1; i += 1) {
    const a = /^A: .*?\t.*?#ID=\d+_(\d+)$/.exec(lines[i]);
    if (!a || !lines[i + 1].startsWith('B: ')) continue;
    ids.add(Number(a[1]));
    i += 1;
  }
  return ids;
}

/**
 * The lines to link: Japanese lines with at least one English translation (a link to an English id that exists) and
 * no index line. `sentences` is parseJapaneseSentences' output, `links` parseLinks', `englishIds` a Set of English ids.
 * Returns [{ id, text }] in id order.
 */
function selectLinkLines({ sentences, links, englishIds, indexIds }) {
  const withEnglish = new Set();
  for (const { jpn, eng } of links) if (englishIds.has(eng)) withEnglish.add(jpn);
  return sentences
    .filter((s) => withEnglish.has(s.id) && !indexIds.has(s.id))
    .map((s) => ({ id: s.id, text: s.text }))
    .sort((a, b) => a.id - b.id);
}

/** One line of links.jsonl for a line and the pieces its breakdown gave (word pieces only; unknown ones are counted). */
function linkRecord(id, text, pieces) {
  const words = [];
  let unknown = 0;
  for (const piece of pieces) {
    if (piece.kind === 'word') words.push([piece.match.word.id, piece.text]);
    else if (piece.kind === 'unknown') unknown += 1;
  }
  return JSON.stringify({ id, v: LINK_RULES, hash: lineHash(text), words, unknown });
}

const isLink = (r) =>
  r !== null &&
  typeof r === 'object' &&
  Number.isSafeInteger(r.id) &&
  typeof r.hash === 'string' &&
  Array.isArray(r.words) &&
  r.words.every((w) => Array.isArray(w) && Number.isSafeInteger(w[0]) && typeof w[1] === 'string') &&
  Number.isSafeInteger(r.unknown);

const emptyStats = () => ({ read: 0, linked: 0, skippedHash: 0, skippedWordId: 0, skippedGone: 0, skippedOld: 0, malformed: 0, missing: false });

/**
 * Validates the text of a links.jsonl. `texts` is a Map line id -> the line's current text, `wordIds` a Set (or any
 * `has`) of the word ids of the dictionary being built. Returns { links: Map id -> { words, unknown }, stats }:
 * - skippedHash: the text changed since the link was made;
 * - skippedWordId: a word of the link is no longer in the dictionary;
 * - skippedGone: the line no longer exists in the export;
 * - skippedOld: made by rules of another version (`LINK_RULES`);
 * - malformed: not a link at all (never fatal).
 * A line that appears twice keeps its last record.
 */
function validateLinks(content, texts, wordIds) {
  const stats = emptyStats();
  const links = new Map();
  for (const raw of content.split(/\r?\n/)) {
    if (raw === '') continue;
    let record = null;
    try {
      record = JSON.parse(raw);
    } catch {
      record = null;
    }
    if (!isLink(record)) {
      stats.malformed += 1;
      continue;
    }
    stats.read += 1;
    const text = texts.get(record.id);
    if (record.v !== LINK_RULES) stats.skippedOld += 1;
    else if (text === undefined) stats.skippedGone += 1;
    else if (lineHash(text) !== record.hash) stats.skippedHash += 1;
    else if (record.words.some((w) => !wordIds.has(w[0]))) stats.skippedWordId += 1;
    else links.set(record.id, { words: record.words.map(([wordId, surface]) => ({ wordId, surface })), unknown: record.unknown });
  }
  stats.linked = links.size;
  return { links, stats };
}

/** `validateLinks` over the cached file; with no file, no links and `stats.missing`. */
function loadLinks(cacheDir, texts, wordIds) {
  const file = linksFile(cacheDir);
  if (!fs.existsSync(file)) return { links: new Map(), stats: { ...emptyStats(), missing: true } };
  return validateLinks(fs.readFileSync(file, 'utf8'), texts, wordIds);
}

/**
 * What db:build does with the file (T2 only reports; T3 stores the valid links): the current texts come from the
 * cached sentences export. Without the file the answer is 'missing' and nothing else is read; without the export every
 * link is reported as gone.
 */
function linksForBuild(cacheDir, wordIds) {
  if (!fs.existsSync(linksFile(cacheDir))) return loadLinks(cacheDir, new Map(), wordIds);
  const { readTatoebaText, tatoebaFile } = require('./sources');
  if (!fs.existsSync(tatoebaFile(cacheDir, 'sentences'))) return loadLinks(cacheDir, new Map(), wordIds);
  const { parseJapaneseSentences } = require('./tatoeba');
  const texts = new Map(parseJapaneseSentences(readTatoebaText(cacheDir, 'sentences')).map((s) => [s.id, s.text]));
  return loadLinks(cacheDir, texts, wordIds);
}

/** The cached exports' lines to link, read the way db:build will read them (T3). Needs the five Tatoeba files. */
function readCandidates(cacheDir) {
  const { readSource, readTatoebaText } = require('./sources');
  const { parseEnglishSentences, parseJapaneseSentences, parseLinks } = require('./tatoeba');
  const sentences = parseJapaneseSentences(readTatoebaText(cacheDir, 'sentences'));
  const links = parseLinks(readTatoebaText(cacheDir, 'links'));
  const englishIds = new Set(parseEnglishSentences(readTatoebaText(cacheDir, 'english'), new Set(links.map((l) => l.eng))).keys());
  const indexIds = indexLineIds(readSource(cacheDir, 'examples.utf.gz'));
  return selectLinkLines({ sentences, links, englishIds, indexIds });
}

/** The one-line summary db:build prints. */
function describeLinkStats(stats) {
  if (stats.missing) return 'no links file (npm run tatoeba:link): only index lines will be stored';
  return (
    `${stats.linked} of ${stats.read} Tatoeba links valid; skipped ${stats.skippedHash} by text hash, ` +
    `${stats.skippedWordId} by word id, ${stats.skippedGone} no longer in the export` +
    (stats.malformed ? `, ${stats.malformed} unreadable` : '') +
    (stats.skippedOld ? `, ${stats.skippedOld} made by older rules (run npm run tatoeba:link)` : '')
  );
}

module.exports = {
  LINK_RULES,
  describeLinkStats,
  indexLineIds,
  lineHash,
  linkRecord,
  linksFile,
  linksForBuild,
  loadLinks,
  readCandidates,
  selectLinkLines,
  validateLinks,
};
