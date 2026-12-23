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
const { validateDictionaryFile } = require('./etl/validate');
const { parseFurigana } = require('./etl/furigana');
const {
  KANA_SPELLING_INDEX,
  buildWordForms,
  commonKanaReadings,
  parseJmdictWords,
  proverbSpellings,
  readingRestrictions,
} = require('./etl/jmdict');
const { jlptLevel } = require('./etl/jlpt');
const { parseKanjidic, JOYO_GRADES } = require('./etl/kanjidic');
const { parseKanjiVg } = require('./etl/kanjivg');
const { buildLookalikes } = require('./etl/lookalikes');
const { countCorpus, countHeadwords, countWordUses, grammarTableTexts, storeSentences } = require('./etl/sentences');
const { buildWordRelations, parseCili, parseWordnet } = require('./etl/wordnet');
const { ensureSources, ensureTatoebaSources, readSource } = require('./etl/sources');
const { parseKangxiRadicalNames } = require('./etl/unicode');
const { buildCoreRanks } = require('./etl/core');
const { correctLinks, reviewedLinks } = require('./etl/linkReview');
const { parseReviewed } = require('./auditN5/audit');
const { vocabLevels } = require('./etl/tanos');
const { learnRanks } = require('./etl/wordScore');
const { MAX_STORED_LENGTH, proverbIndex } = require('./etl/sentenceScore');
const { accentsFor, parseAccents } = require('./etl/pitch');
const { buildVerbPairs, loadVerbPairOverrides } = require('./etl/verbPairs');
const { linkWords } = require('./etl/words');
const { describeLinkStats, linksForBuild } = require('./etl/tatoebaLinks');
const { assembleLines, describeStore, loadTatoeba, storeFigures } = require('./etl/tatoebaStore');
const { addAiSentences, describeAiSentences, readAiSentences } = require('./etl/aiSentences');

const ROOT = path.resolve(__dirname, '..');
const CACHE_DIR = path.join(ROOT, '.etl-cache');
// DICT_BUILD_OUT builds to another file (to compare with assets/dict.db) and leaves dict-version.json alone.
const OUTPUT_OVERRIDE = process.env.DICT_BUILD_OUT ? path.resolve(process.env.DICT_BUILD_OUT) : null;
const OUTPUT_DB = OUTPUT_OVERRIDE ?? path.join(ROOT, 'assets', 'dict.db');
const OUTPUT_VERSION = path.join(ROOT, 'assets', 'dict-version.json');
const REFRESH = process.argv.includes('--refresh');
const EXPECTED_JOYO_COUNT = 2136;
/** GitHub refuses a push with a file over 100 MB, and dict.db is committed: warn before a rebuild gets there. */
const SIZE_WARNING_MB = 95;

async function main() {
  const started = Date.now();
  console.log('1/7 Fetching sources');
  const sourceVersions = await ensureSources(CACHE_DIR, REFRESH);
  const tatoebaVersions = await ensureTatoebaSources(CACHE_DIR, REFRESH);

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
  const accents = parseAccents(readSource(CACHE_DIR, 'kanjium-accents.txt'));
  const rawWords = parseJmdictWords(
    jmdictXml,
    (ch) => kanjiByLiteral.has(ch),
    countHeadwords(corpusText),
    countWordUses(corpusText),
    new Set([...accents.keys()].map((key) => key.split('|')[0])),
  );
  const furigana = parseFurigana(readSource(CACHE_DIR, 'JmdictFurigana.txt'));
  const { words, wordKanji } = linkWords(rawWords, furigana, kanjiByLiteral);
  // Synonyms and the core list stay with common words; a verb pair needs one common member.
  const commonWords = words.filter((w) => w.common);
  const wordForms = buildWordForms(words);
  const bound = wordKanji.filter((wk) => wk.readingType).length;
  console.log(
    `    ${commonWords.length} common + ${words.length - commonWords.length} less common words, ${wordKanji.length} kanji links (${bound} bound to a reading)`,
  );
  const kanaOnly = commonWords.filter((w) => w.id % 100 === KANA_SPELLING_INDEX).length;
  const verbPairs = buildVerbPairs(words, loadVerbPairOverrides());
  console.log(`    ${kanaOnly} kana-only words, ${verbPairs.length} intransitive/transitive verb pairs`);

  console.log('5/7 Counting the Tanaka index, storing Tatoeba sentences');
  const grammarTexts = grammarTableTexts(fs.readFileSync(path.join(__dirname, '..', 'utils', 'grammar.ts'), 'utf8'));
  // Every JMdict proverb, kept or not, marks the sentences that contain it (docs/example-sentences.md 3.1).
  const { proverb, idiom } = proverbSpellings(jmdictXml);
  const proverbs = proverbIndex(proverb, idiom);
  // Counting: the index (the pinned Tanaka file) alone gives `usage` and `word_bigrams`, whatever is stored (docs/tatoeba.md 4).
  const { usage, kanaUsage, bigrams, lines: indexLines } = countCorpus(corpusText, words, grammarTexts);
  for (const w of words) {
    w.usage = usage.get(w.id) ?? 0;
    w.kanaUsage = kanaUsage.get(w.id) ?? 0;
  }
  // Word JLPT levels (Waller's lists; the homographs of a kana row are told apart by corpus usage): the sentence step keeps more sentences for N5-N4 words, then the learning order.
  const vocab = vocabLevels(
    Object.fromEntries([5, 4, 3, 2, 1].map((level) => [level, readSource(CACHE_DIR, `tanos-n${level}.html`)])),
    words,
    require('./etl/data/tanosReviewed.json'),
  );
  for (const w of words) w.vocabJlpt = vocab.wordLevels.get(w.id) ?? null;
  console.log(
    `    JLPT word lists: ${vocab.matched} of ${vocab.rows} rows matched (${vocab.rows - vocab.matched} not), ${words.filter((w) => w.vocabJlpt).length} words with a level`,
  );
  for (const [level, { rows, matched }] of Object.entries(vocab.perLevel)) console.log(`      N${level}: ${matched} of ${rows}`);
  const decisionsFile = path.join(CACHE_DIR, 'tanos-decisions.json');
  fs.writeFileSync(decisionsFile, `${JSON.stringify(vocab.decisions, null, 2)}\n`);
  console.log(`    ${vocab.decisions.length} kana rows levelled by their meaning and not reviewed yet: see ${path.relative(ROOT, decisionsFile)}`);
  for (const r of vocab.staleReviews) console.warn(`    review: tanosReviewed.json has ${r.kana.join('/')} "${r.meaning}" (N${r.level}), which is on no list`);
  for (const w of words) w.pitch = accentsFor(accents, w);
  console.log(`    pitch accent for ${words.filter((w) => w.pitch).length} of ${words.length} words (Kanjium)`);
  const coreRanks = buildCoreRanks(commonWords);
  for (const w of words) w.coreRank = coreRanks.get(w.id) ?? null;
  console.log(`    core vocabulary: ${coreRanks.size} most used words`);
  const learn = learnRanks(words);
  for (const w of words) w.learnRank = learn.get(w.id);

  // Storing: the index lines with Tatoeba's current text, English and signals, plus the lines the breakdown linked
  // (`npm run tatoeba:link`; docs/tatoeba.md 8.3).
  const storeOptions = { proverbs, kanjiLiterals: new Set(kanjiByLiteral.keys()) };
  const wordsById = new Map(words.map((w) => [w.id, w]));
  const { links: newLinks, stats: linkStats } = linksForBuild(CACHE_DIR, new Set(wordsById.keys()));
  console.log(`    ${describeLinkStats(linkStats)}`);
  const tatoeba = await loadTatoeba(CACHE_DIR, { indexLines, newLinks });
  const assembled = assembleLines({ indexLines, newLinks, wordsById, tatoeba, proverbs });
  // The stored links are corrected first (etl/linkReview.js); usage and word pairs were counted above and keep theirs.
  const reviewed = reviewedLinks(parseReviewed(require('./auditN5/reviewed.json')));
  const corrections = correctLinks(assembled.lines, { words, reviewed });
  const { naru, english, particles, replaced, dropped } = corrections.counts;
  console.log(`    links corrected: ${naru} なる as 成る, ${english} settled by the English, ${particles} particle pairs dropped, ${replaced} reviewed replaced, ${dropped} reviewed dropped`);
  const before = storeSentences(indexLines, words, usage, storeOptions);
  const indexOnly = storeSentences(
    corrections.lines.filter((l) => l.origin === 'index').map((l) => ({ ...l })),
    words,
    usage,
    storeOptions,
  );
  const real = storeSentences(corrections.lines, words, usage, storeOptions);
  const { newIds, stats } = real;
  const beforeIds = new Set(before.sentences.map((x) => x.id));
  console.log(
    describeStore(assembled.stats, {
      before: storeFigures(before, words),
      indexOnly: storeFigures(indexOnly, words),
      stored: storeFigures({ sentences: real.sentences, sentenceWords: real.sentenceWords, newIds }, words),
      sameAsBefore: indexOnly.sentences.filter((x) => beforeIds.has(x.id)).length,
    }),
  );
  console.log(
    `    ${stats.lines} lines scored: ${stats.filtered} filtered (${stats.violence} violence, ${stats.sex} sex), ${stats.tooLong} over ${MAX_STORED_LENGTH} characters, ${stats.duplicates} near-duplicates dropped; ${bigrams.length} word pairs`,
  );
  // A word the corpus leaves with no sentence may have a line written by an AI (docs/tatoeba.md 8.6).
  const ai = addAiSentences(real, readAiSentences(), wordsById);
  const { sentences, sentenceWords } = ai;
  console.log(`    ${describeAiSentences(ai.stats)}`);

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
  meta.source_tatoeba = tatoebaVersions.sentences; // the export date of the stored sentences (docs/tatoeba.md 7)
  // The hard invariants (etl/validate.js) run on the written file: a bad build throws before dict.db is replaced
  // or the version bumped.
  const checkDictionary = (file) => {
    const checks = validateDictionaryFile(file, {
      commonKanaReadings: commonKanaReadings(jmdictXml),
      readingRestrictions: readingRestrictions(jmdictXml),
    });
    console.log(`    dictionary checks passed (${checks.length} invariants)`);
  };
  writeDictionary(
    OUTPUT_DB,
    {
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
    },
    { check: checkDictionary },
  );
  if (!OUTPUT_OVERRIDE) {
    fs.writeFileSync(
      OUTPUT_VERSION,
      `${JSON.stringify({ version: builtAt, schemaVersion: DICTIONARY_SCHEMA_VERSION }, null, 2)}\n`,
    );
  }

  const jlptCounts = [5, 4, 3, 2, 1].map((n) => `N${n}:${kanjiList.filter((k) => k.jlpt === n).length}`).join(' ');
  const sizeMb = (fs.statSync(OUTPUT_DB).size / 1024 / 1024).toFixed(1);
  console.log(`\nDone in ${((Date.now() - started) / 1000).toFixed(1)}s -> ${path.relative(ROOT, OUTPUT_DB)} (${sizeMb} MB)`);
  console.log(`  kanji: ${kanjiList.length}  (${jlptCounts})`);
  console.log(`  words: ${words.length}  sentences: ${sentences.length}`);
  if (Number(sizeMb) > SIZE_WARNING_MB) {
    console.warn(`  WARNING: ${sizeMb} MB is close to GitHub's 100 MB limit for one file (docs/work-plan.md 6)`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
