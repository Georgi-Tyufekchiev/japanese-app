'use strict';

/**
 * AI-written example lines (docs/tatoeba.md 8.6): one short line for a word the corpus leaves with no stored sentence,
 * kept by hand in `scripts/etl/data/aiSentences.json` (nothing is generated at build time). A line is stored only while
 * its word has no real sentence, so the file falls away as Tatoeba grows. Stored with `FLAGS.ai` and quality 0, linked
 * to its word alone; the app shows them only as that word's examples, with an amber ✦ (utils/exampleRanking.ts).
 */

const fs = require('node:fs');
const path = require('node:path');

const { FLAGS } = require('./sentenceScore');

/** The committed file. */
const AI_SENTENCES_FILE = path.join(__dirname, 'data', 'aiSentences.json');

/**
 * Ids of AI lines: this base plus the word id (one line per word). Tatoeba's ids are under 14 million and word ids under
 * 300 million (ent_seq * 100), so 1,000,000,000 + word id never meets a Tatoeba id and stays a 32-bit integer.
 */
const AI_SENTENCE_ID_BASE = 1_000_000_000;

/** Quality of an AI line: the lowest, so a real line always ranks first. */
const AI_QUALITY = 0;

/** The file's entries ({ wordId, japanese, english, surface?, by, written }), `\r\n` normalised; [] when missing. */
function readAiSentences(file = AI_SENTENCES_FILE) {
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
}

/**
 * Adds the entries whose word exists and has no stored sentence. `surface` (default the word's spelling) must occur in
 * the line, as for a corpus link. Returns the new `sentences` (by id) and `sentenceWords`, and the counts: `added`,
 * `hasSentence` (skipped: the word has a real line), `unknownWord` (not in this dictionary), `notInText`, `duplicate`.
 */
function addAiSentences(stored, entries, wordsById) {
  const withSentence = new Set(stored.sentenceWords.map((sw) => sw.wordId));
  const stats = { entries: entries.length, added: 0, hasSentence: 0, unknownWord: 0, notInText: 0, duplicate: 0 };
  const sentences = [...stored.sentences];
  const sentenceWords = [...stored.sentenceWords];
  const seen = new Set();
  for (const entry of entries) {
    const word = wordsById.get(entry.wordId);
    if (!word) {
      stats.unknownWord += 1;
      continue;
    }
    if (withSentence.has(entry.wordId)) {
      stats.hasSentence += 1;
      continue;
    }
    if (seen.has(entry.wordId)) {
      stats.duplicate += 1;
      continue;
    }
    const surface = entry.surface ?? word.word;
    if (!entry.japanese.includes(surface)) {
      stats.notInText += 1;
      continue;
    }
    seen.add(entry.wordId);
    const id = AI_SENTENCE_ID_BASE + entry.wordId;
    sentences.push({ id, japanese: entry.japanese, english: entry.english, quality: AI_QUALITY, flags: FLAGS.ai });
    sentenceWords.push({ sentenceId: id, wordId: entry.wordId, surface });
    stats.added += 1;
  }
  sentences.sort((x, y) => x.id - y.id);
  return { sentences, sentenceWords, stats };
}

/** One line for the build's log. */
function describeAiSentences(stats) {
  return `AI-written lines: ${stats.added} of ${stats.entries} stored; ${stats.hasSentence} skipped (the word has a real sentence), ${stats.unknownWord} unknown word, ${stats.notInText} word not in the line, ${stats.duplicate} second line for a word`;
}

module.exports = { AI_SENTENCES_FILE, AI_SENTENCE_ID_BASE, AI_QUALITY, readAiSentences, addAiSentences, describeAiSentences };
