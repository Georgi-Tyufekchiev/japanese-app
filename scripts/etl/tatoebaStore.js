'use strict';

/**
 * What db:build stores from Tatoeba (docs/tatoeba.md 8, step T3): the lines `storeSentences` chooses from.
 *
 * - The index lines (the pinned Tanaka file, `countCorpus`) take Tatoeba's current Japanese text and English; the ones
 *   Tatoeba has deleted are not stored (they are still counted: `usage` and `word_bigrams` never change).
 * - The new lines are the ones `npm run tatoeba:link` linked (`linksForBuild`): Japanese lines with an English
 *   translation and no index line, their words from the phone's breakdown.
 * - The English of a line is the index's meaning id when it is still linked to the line, else the English sentence the
 *   line was translated from (`base`), else the lowest linked English id. A line none of these serves keeps the
 *   index's own English (index lines only; a new line always has a link).
 * - The signals of docs/tatoeba.md 5 (tags, owner, reviews) go in through `extra` (`tatoebaExtra`).
 *
 * `assembleLines` and `chooseEnglish` are pure; `loadTatoeba` reads the cached exports.
 */

const { tatoebaFile, readTatoebaText } = require('./sources');
const {
  linksByJapanese,
  nativeUsers,
  parseBase,
  parseEnglishSentences,
  parseJapaneseSentences,
  parseLinks,
  parseSkillLevels,
  parseTags,
  readReviews,
} = require('./tatoeba');
const { CHECK_TAGS, EASY_LEVELS, ODD_TAGS, tatoebaExtra } = require('./sentenceScore');

/**
 * The English line of a Japanese one: { id, text, how } with `how` 'index' | 'base' | 'lowest', or null.
 * `linked` is the Japanese id's list of linked English ids, `english` the Map id -> text of the English lines that exist.
 */
function chooseEnglish({ indexEnglishId = null, linked = [], base = 0, english }) {
  if (indexEnglishId !== null && linked.includes(indexEnglishId) && english.has(indexEnglishId)) {
    return { id: indexEnglishId, text: english.get(indexEnglishId), how: 'index' };
  }
  if (base > 0 && english.has(base)) return { id: base, text: english.get(base), how: 'base' };
  const ids = linked.filter((id) => english.has(id));
  if (ids.length === 0) return null;
  const lowest = Math.min(...ids);
  return { id: lowest, text: english.get(lowest), how: 'lowest' };
}

/**
 * Builds the lines for `storeSentences`.
 *
 * `indexLines`: from `countCorpus`. `newLinks`: Map id -> { words: [{ wordId, surface }], unknown } (`linksForBuild`).
 * `wordsById`: Map word id -> word. `tatoeba`: { japanese: Map id -> { text, owner }, english, links: Map jpn -> [eng],
 * base, tags, natives: Set, reviews: Map id -> { up, down, ... } }. `options.proverbs`: as for `scoreSentence`.
 * Returns { lines, stats }.
 */
function assembleLines({ indexLines, newLinks, wordsById, tatoeba, proverbs = null }) {
  const stats = {
    index: indexLines.length,
    deleted: 0,
    corrected: 0,
    englishFrom: { index: 0, base: 0, lowest: 0, kept: 0 },
    englishChanged: 0,
    newLines: 0,
    newEnglishFrom: { base: 0, lowest: 0 },
    signals: { proverbTag: 0, nativeOwner: 0, reviewedBad: 0, reviewedOk: 0, needsCheck: 0, learnerOriginal: 0, oddTag: 0, aboutTatoeba: 0 },
  };
  const lines = [];

  const extraFor = (id, japanese, checked) => {
    const jp = tatoeba.japanese.get(id);
    const review = tatoeba.reviews.get(id);
    const tags = tatoeba.tags.get(id) ?? [];
    const nativeOwner = jp.owner !== null && tatoeba.natives.has(jp.owner);
    const learnerOwner = jp.owner !== null && !nativeOwner;
    const original = tatoeba.base.get(id) === 0;
    const extra = tatoebaExtra({ tags, nativeOwner, learnerOwner, original, checked, review, japanese }, { proverbs });
    if (extra.flags) stats.signals.proverbTag += 1;
    if (nativeOwner && !checked) stats.signals.nativeOwner += 1;
    if (review?.down > 0) stats.signals.reviewedBad += 1;
    else if (review?.up > 0) stats.signals.reviewedOk += 1;
    if (tags.some((t) => CHECK_TAGS.has(t))) stats.signals.needsCheck += 1;
    if (learnerOwner && original && !(review?.up > 0)) stats.signals.learnerOriginal += 1;
    if (tags.some((t) => ODD_TAGS.has(t))) stats.signals.oddTag += 1;
    if (/タトエバ|tatoeba/i.test(japanese)) stats.signals.aboutTatoeba += 1;
    return extra;
  };

  for (const r of indexLines) {
    const jp = tatoeba.japanese.get(r.id);
    if (!jp) {
      stats.deleted += 1;
      continue;
    }
    if (jp.text !== r.japanese) stats.corrected += 1;
    const chosen = chooseEnglish({
      indexEnglishId: r.englishId,
      linked: tatoeba.links.get(r.id) ?? [],
      base: tatoeba.base.get(r.id) ?? 0,
      english: tatoeba.english,
    });
    if (chosen) stats.englishFrom[chosen.how] += 1;
    else stats.englishFrom.kept += 1;
    const english = chosen ? chosen.text.trim() : r.english;
    if (english !== r.english) stats.englishChanged += 1;
    lines.push({
      id: r.id,
      japanese: jp.text,
      english,
      tokens: r.tokens,
      checked: r.checked,
      extra: extraFor(r.id, jp.text, r.checked),
      origin: 'index',
    });
  }

  const indexIds = new Set(indexLines.map((r) => r.id));
  for (const [id, link] of [...newLinks].sort((a, b) => a[0] - b[0])) {
    const jp = tatoeba.japanese.get(id);
    if (!jp || indexIds.has(id)) continue;
    const chosen = chooseEnglish({
      linked: tatoeba.links.get(id) ?? [],
      base: tatoeba.base.get(id) ?? 0,
      english: tatoeba.english,
    });
    if (!chosen) continue;
    stats.newLines += 1;
    stats.newEnglishFrom[chosen.how] += 1;
    lines.push({
      id,
      japanese: jp.text,
      english: chosen.text.trim(),
      tokens: link.words.map(({ wordId, surface }) => ({ word: wordsById.get(wordId), surface })),
      checked: false,
      unknown: link.unknown,
      extra: extraFor(id, jp.text, false),
      origin: 'new',
    });
  }
  return { lines, stats };
}

/** The real export has about 250,000 Japanese lines; far fewer means an empty or broken download. */
const MIN_JAPANESE_SENTENCES = 100000;

function checkJapaneseCount(count, minimum = MIN_JAPANESE_SENTENCES) {
  if (count < minimum) {
    throw new Error(
      `Tatoeba: only ${count} Japanese sentences (expected at least ${minimum}); the cached export is empty or broken. Delete .etl-cache/tatoeba and run db:build again.`,
    );
  }
}

/**
 * Reads the cached exports for the lines that matter (`indexLines` and the ids of `newLinks`): current texts, the links
 * of every Japanese line, the English lines those need, `base`, tags, native speakers and reviews (streamed: 99 MB).
 */
async function loadTatoeba(cacheDir, { indexLines, newLinks }) {
  const japanese = new Map(parseJapaneseSentences(readTatoebaText(cacheDir, 'sentences')).map((s) => [s.id, s]));
  checkJapaneseCount(japanese.size);
  const links = linksByJapanese(parseLinks(readTatoebaText(cacheDir, 'links')));
  const base = parseBase(readTatoebaText(cacheDir, 'base'));
  const needed = new Set([...indexLines.map((r) => r.id), ...newLinks.keys()]);
  const wanted = new Set();
  for (const id of needed) {
    for (const eng of links.get(id) ?? []) wanted.add(eng);
    if ((base.get(id) ?? 0) > 0) wanted.add(base.get(id));
  }
  const english = parseEnglishSentences(readTatoebaText(cacheDir, 'english'), wanted);
  const tags = parseTags(readTatoebaText(cacheDir, 'tags'));
  const natives = nativeUsers(parseSkillLevels(readTatoebaText(cacheDir, 'skills')));
  const reviews = await readReviews(tatoebaFile(cacheDir, 'reviews'), needed);
  return { japanese, english, links, base, tags, natives, reviews };
}

/** The figures of docs/tatoeba.md 5 for a store result: { sentences, fromNew, links, words, easyWords (common words of own level N5-N4), easyWith8, under60, meanQuality }. */
function storeFigures({ sentences, sentenceWords, newIds }, words) {
  const perWord = new Map();
  for (const sw of sentenceWords) perWord.set(sw.wordId, (perWord.get(sw.wordId) ?? 0) + 1);
  const easy = words.filter((w) => w.common && EASY_LEVELS.has(w.vocabJlpt));
  return {
    sentences: sentences.length,
    fromNew: newIds.size,
    links: sentenceWords.length,
    words: perWord.size,
    easyWords: easy.length,
    easyWith8: easy.filter((w) => (perWord.get(w.id) ?? 0) >= 8).length,
    under60: sentences.filter((s) => s.quality < 60).length,
    meanQuality: sentences.length ? sentences.reduce((sum, s) => sum + s.quality, 0) / sentences.length : 0,
  };
}

const fmt = (n) => n.toLocaleString('en-US');

/** One line for the figures of `storeFigures`. */
function formatFigures(f) {
  return (
    `${fmt(f.sentences)} sentences (${fmt(f.fromNew)} new), ${fmt(f.links)} links, ${fmt(f.words)} words with a sentence, ` +
    `N5-N4 words with 8+ sentences ${fmt(f.easyWith8)} of ${fmt(f.easyWords)}, quality under 60: ${fmt(f.under60)}, mean ${f.meanQuality.toFixed(1)}`
  );
}

/**
 * The lines db:build prints for the store (docs/tatoeba.md 5): what changed on the index lines and the signals, then
 * the figures of the three stores: the index as it was (`before`), the index lines with Tatoeba's text and the signals
 * (`indexOnly`) and everything (`stored`, what goes into dict.db).
 */
function describeStore(stats, { before, indexOnly, stored, sameAsBefore }) {
  return [
    `    Tatoeba: ${fmt(stats.index)} index lines, ${stats.deleted} deleted there (not stored), ${stats.corrected} with corrected text, ${fmt(stats.englishChanged)} with other English`,
    `    English from: ${fmt(stats.englishFrom.index)} the index's id, ${fmt(stats.englishFrom.base)} base, ${fmt(stats.englishFrom.lowest)} lowest linked, ${stats.englishFrom.kept} the index's own text`,
    `    ${fmt(stats.newLines)} new lines assembled (English: ${fmt(stats.newEnglishFrom.base)} base, ${fmt(stats.newEnglishFrom.lowest)} lowest linked); signals: ${Object.entries(stats.signals).map(([k, v]) => `${k} ${fmt(v)}`).join(', ')}`,
    `    before (index only, as Tanaka has it): ${formatFigures(before)}`,
    `    index lines with Tatoeba text and signals: ${formatFigures(indexOnly)}; ${fmt(sameAsBefore)} of its sentences were stored before`,
    `    stored (with the new lines): ${formatFigures(stored)}`,
  ].join('\n');
}

module.exports = { MIN_JAPANESE_SENTENCES, assembleLines, checkJapaneseCount, chooseEnglish, describeStore, formatFigures, loadTatoeba, storeFigures };
