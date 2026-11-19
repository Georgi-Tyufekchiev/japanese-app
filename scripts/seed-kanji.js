#!/usr/bin/env node
/**
 * Offline ETL: builds the read-only dictionary database assets/dict.db from official sources.
 *
 *   KANJIDIC2        (EDRDG, CC BY-SA 4.0)  literal, strokes, grade, radical, readings, meanings
 *   KanjiVG          (Ulrich Apel, CC BY-SA 3.0)  ordered stroke paths and types, radical + phonetic markers
 *   JMdict_e         (EDRDG, CC BY-SA 4.0)  common vocabulary with senses; verb pairs (etl/verbPairs.js)
 *   JmdictFurigana   (Doublevil, CC BY-SA 4.0)  per-kanji furigana alignment of JMdict words
 *   Tanaka corpus    (Tatoeba, CC BY 2.0 FR)  example sentences linked to JMdict words
 *   UnicodeData.txt  (Unicode, Unicode License v3)  English names of the Kangxi radicals
 *   kanji-data       (David Gouveia, MIT)  modern JLPT N5-N1 levels (KANJIDIC2 only has the pre-2010 4-level system)
 *                    kanji missing a modern level get one estimated from the pre-2010 list (etl/jlpt.js)
 *   Japanese WordNet (NICT / Bond lab, WordNet license)  synonyms and antonyms of verbs and adjectives
 *   CILI             (Global WordNet Association, CC BY 4.0)  English definitions of WordNet meanings
 *   Kanjium          (mifunetoshiro, CC BY-SA 4.0)  pitch accent of words
 *
 * Also writes assets/dict-version.json; the app re-installs the dictionary when that version changes.
 * Learner progress lives in a separate user database and is never touched by a rebuild.
 *
 * Usage: npm run db:build [-- --refresh]
 *   --refresh  re-download all sources instead of using .etl-cache/
 *
 * Requires Node >= 22.5 (uses the built-in node:sqlite module, which ships with FTS5).
 */
'use strict';

const [nodeMajor, nodeMinor] = process.versions.node.split('.').map(Number);
if (nodeMajor < 22 || (nodeMajor === 22 && nodeMinor < 5)) {
  console.error(`Node >= 22.5 is required (found ${process.versions.node}).`);
  process.exit(1);
}

const fs = require('node:fs');
const path = require('node:path');

const { writeDictionary, DICTIONARY_SCHEMA_VERSION } = require('./etl/database');
const { parseFurigana } = require('./etl/furigana');
const { KANA_SPELLING_INDEX, parseJmdictWords, proverbSpellings } = require('./etl/jmdict');
const { jlptLevel } = require('./etl/jlpt');
const { parseKanjidic, JOYO_GRADES } = require('./etl/kanjidic');
const { parseKanjiVg } = require('./etl/kanjivg');
const { buildLookalikes } = require('./etl/lookalikes');
const { countHeadwords, grammarTableTexts, parseTanakaCorpus } = require('./etl/sentences');
const { buildWordRelations, parseCili, parseWordnet } = require('./etl/wordnet');
const { ensureSources, readSource } = require('./etl/sources');
const { parseKangxiRadicalNames } = require('./etl/unicode');
const { buildCoreRanks } = require('./etl/core');
const { vocabLevels } = require('./etl/tanos');
const { learnRanks } = require('./etl/wordScore');
const { proverbIndex } = require('./etl/sentenceScore');
const { accentsFor, parseAccents } = require('./etl/pitch');
const { buildVerbPairs } = require('./etl/verbPairs');
const { linkWords } = require('./etl/words');

const ROOT = path.resolve(__dirname, '..');
const CACHE_DIR = path.join(ROOT, '.etl-cache');
const OUTPUT_DB = path.join(ROOT, 'assets', 'dict.db');
const OUTPUT_VERSION = path.join(ROOT, 'assets', 'dict-version.json');
const REFRESH = process.argv.includes('--refresh');
const EXPECTED_JOYO_COUNT = 2136;

/**
 * Every spelling and reading of each entry, pointing at the word of that spelling when there is one,
 * else at the entry's first word.
 */
function buildWordForms(words) {
  const byEntry = new Map();
  for (const w of words) {
    if (!byEntry.has(w.entSeq)) byEntry.set(w.entSeq, []);
    byEntry.get(w.entSeq).push(w);
  }
  const forms = [];
  for (const entryWords of byEntry.values()) {
    const main = entryWords.reduce((best, w) => (w.rank < best.rank || (w.rank === best.rank && w.id < best.id) ? w : best));
    for (const form of new Set(entryWords.flatMap((w) => w.forms ?? []))) {
      forms.push({ form, wordId: (entryWords.find((w) => w.word === form) ?? main).id });
    }
  }
  return forms;
}

async function main() {
  const started = Date.now();
  console.log('1/7 Fetching sources');
  const sourceVersions = await ensureSources(CACHE_DIR, REFRESH);

  console.log('2/7 Parsing KANJIDIC2');
  const kanjidic = parseKanjidic(readSource(CACHE_DIR, 'kanjidic2.xml.gz'));
  const joyoCount = kanjidic.filter((k) => JOYO_GRADES.has(k.grade)).length;
  console.log(`    ${joyoCount} Joyo + ${kanjidic.length - joyoCount} Jinmeiyo`);
  if (joyoCount !== EXPECTED_JOYO_COUNT) {
    throw new Error(`Expected ${EXPECTED_JOYO_COUNT} Joyo kanji in KANJIDIC2, found ${joyoCount}`);
  }
  const kanjiData = JSON.parse(readSource(CACHE_DIR, 'kanji-data.json'));
  const radicalNames = parseKangxiRadicalNames(readSource(CACHE_DIR, 'UnicodeData.txt'));

  console.log('3/7 Parsing KanjiVG');
  const vg = parseKanjiVg(readSource(CACHE_DIR, 'kanjivg.xml.gz'), new Set(kanjidic.map((k) => k.literal)));

  // Joyo by grade, then Jinmeiyo; most frequent first within each grade.
  kanjidic.sort(
    (a, b) =>
      a.grade - b.grade ||
      (a.frequency ?? 9999) - (b.frequency ?? 9999) ||
      a.literal.codePointAt(0) - b.literal.codePointAt(0),
  );
  const kanjiList = [];
  const missingStrokes = [];
  const strokeMismatches = [];
  const seenLiterals = new Set();
  for (const k of kanjidic) {
    if (seenLiterals.has(k.literal)) continue; // compatibility duplicate of an earlier entry
    seenLiterals.add(k.literal);
    const glyph = vg.get(k.literal);
    if (!glyph || glyph.paths.length === 0) {
      missingStrokes.push(k.literal);
      continue;
    }
    if (glyph.paths.length !== k.strokeCount) strokeMismatches.push(k.literal);
    kanjiList.push({
      ...k,
      ...glyph,
      id: k.literal.codePointAt(0),
      // The stroke player and canvas validate against the KanjiVG paths, so their count is authoritative.
      strokeCount: glyph.paths.length,
      jlpt: jlptLevel(kanjiData[k.literal]?.jlpt_new, kanjiData[k.literal]?.jlpt_old, k.frequency),
    });
  }
  if (missingStrokes.length > 0) {
    console.warn(`    skipped ${missingStrokes.length} kanji without KanjiVG data: ${missingStrokes.join('')}`);
  }
  if (strokeMismatches.length > 0) {
    console.warn(`    ${strokeMismatches.length} stroke counts differ from KANJIDIC2 (KanjiVG count used)`);
  }
  const kanjiByLiteral = new Map(kanjiList.map((k) => [k.literal, k]));

  console.log('4/7 Parsing JMdict + JmdictFurigana');
  const corpusText = readSource(CACHE_DIR, 'examples.utf.gz');
  const jmdictXml = readSource(CACHE_DIR, 'JMdict_e.gz');
  const rawWords = parseJmdictWords(
    jmdictXml,
    (ch) => kanjiByLiteral.has(ch),
    countHeadwords(corpusText),
  );
  const furigana = parseFurigana(readSource(CACHE_DIR, 'JmdictFurigana.txt'));
  const { words, wordKanji } = linkWords(rawWords, furigana, kanjiByLiteral);
  // Synonyms, verb pairs and the core list stay with common words.
  const commonWords = words.filter((w) => w.common);
  const wordForms = buildWordForms(words);
  const bound = wordKanji.filter((wk) => wk.readingType).length;
  console.log(
    `    ${commonWords.length} common + ${words.length - commonWords.length} less common words, ${wordKanji.length} kanji links (${bound} bound to a reading)`,
  );
  const kanaOnly = commonWords.filter((w) => w.id % 100 === KANA_SPELLING_INDEX).length;
  const verbPairs = buildVerbPairs(commonWords);
  console.log(`    ${kanaOnly} kana-only words, ${verbPairs.length} intransitive/transitive verb pairs`);

  console.log('5/7 Parsing Tanaka corpus');
  const grammarTexts = grammarTableTexts(fs.readFileSync(path.join(__dirname, '..', 'utils', 'grammar.ts'), 'utf8'));
  // Word JLPT levels (Waller's lists): the sentence step keeps more sentences for N5-N4 words, then the learning order.
  const vocab = vocabLevels(
    Object.fromEntries([5, 4, 3, 2, 1].map((level) => [level, readSource(CACHE_DIR, `tanos-n${level}.html`)])),
    words,
  );
  for (const w of words) w.vocabJlpt = vocab.levels.get(w.entSeq) ?? null;
  console.log(
    `    JLPT word lists: ${vocab.matched} of ${vocab.rows} rows matched (${vocab.rows - vocab.matched} not), ${words.filter((w) => w.vocabJlpt).length} words with a level`,
  );
  for (const [level, { rows, matched }] of Object.entries(vocab.perLevel)) console.log(`      N${level}: ${matched} of ${rows}`);
  // Every JMdict proverb, kept or not, marks the sentences that contain it (docs/example-sentences.md 3.1).
  const { proverb, idiom } = proverbSpellings(jmdictXml);
  const proverbs = proverbIndex(proverb, idiom);
  const { sentences, sentenceWords, usage, bigrams, stats } = parseTanakaCorpus(corpusText, words, grammarTexts, {
    proverbs,
    kanjiLiterals: new Set(kanjiByLiteral.keys()),
  });
  for (const w of words) w.usage = usage.get(w.id) ?? 0;

  const accents = parseAccents(readSource(CACHE_DIR, 'kanjium-accents.txt'));
  for (const w of words) w.pitch = accentsFor(accents, w);
  console.log(`    pitch accent for ${words.filter((w) => w.pitch).length} of ${words.length} words (Kanjium)`);
  const coreRanks = buildCoreRanks(commonWords);
  for (const w of words) w.coreRank = coreRanks.get(w.id) ?? null;
  console.log(`    core vocabulary: ${coreRanks.size} most used words`);
  const learn = learnRanks(words);
  for (const w of words) w.learnRank = learn.get(w.id);
  const wordsWithSentences = new Set(sentenceWords.map((sw) => sw.wordId)).size;
  console.log(
    `    ${stats.lines} corpus lines: ${stats.filtered} filtered (${stats.violence} violence, ${stats.sex} sex), ${stats.duplicates} near-duplicates dropped`,
  );
  console.log(
    `    ${sentences.length} sentences kept, ${sentenceWords.length} word links covering ${wordsWithSentences} words; ${bigrams.length} word pairs`,
  );

  console.log('    Linking synonyms and antonyms (Japanese WordNet)');
  const wordRelations = buildWordRelations(
    commonWords,
    parseWordnet(readSource(CACHE_DIR, 'wnja.xml')),
    parseCili(readSource(CACHE_DIR, 'cili.ttl')),
  );
  const relatedWords = new Set(wordRelations.meanings.map((m) => m.wordId)).size;
  console.log(`    ${relatedWords} verbs and adjectives with ${wordRelations.relations.length} synonym/antonym links`);

  console.log('6/7 Building lookalike matrix');
  const lookalikes = buildLookalikes(kanjiList);
  const withoutLookalikes = kanjiList.filter((k) => (lookalikes.get(k.id) ?? []).length === 0).length;
  console.log(`    ${withoutLookalikes} kanji without lookalikes`);

  console.log('7/7 Writing SQLite database');
  const builtAt = new Date().toISOString();
  const meta = { schema_version: DICTIONARY_SCHEMA_VERSION, built_at: builtAt };
  for (const [key, version] of Object.entries(sourceVersions)) meta[`source_${key}`] = version;
  writeDictionary(OUTPUT_DB, {
    kanjiList,
    radicalNames,
    lookalikes,
    words,
    wordForms,
    wordKanji,
    sentences,
    sentenceWords,
    bigrams,
    wordRelations,
    verbPairs,
    meta,
  });
  fs.writeFileSync(
    OUTPUT_VERSION,
    `${JSON.stringify({ version: builtAt, schemaVersion: DICTIONARY_SCHEMA_VERSION }, null, 2)}\n`,
  );

  const jlptCounts = [5, 4, 3, 2, 1].map((n) => `N${n}:${kanjiList.filter((k) => k.jlpt === n).length}`).join(' ');
  const sizeMb = (fs.statSync(OUTPUT_DB).size / 1024 / 1024).toFixed(1);
  console.log(`\nDone in ${((Date.now() - started) / 1000).toFixed(1)}s -> ${path.relative(ROOT, OUTPUT_DB)} (${sizeMb} MB)`);
  console.log(`  kanji: ${kanjiList.length}  (${jlptCounts})`);
  console.log(`  words: ${words.length}  sentences: ${sentences.length}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
