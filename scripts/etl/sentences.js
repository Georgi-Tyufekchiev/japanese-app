'use strict';

const { BAND, EASY_LEVELS, MAX_STORED_LENGTH, SENTENCES_PER_WORD, glossStems, nearDuplicateKey, scoreSentence } = require('./sentenceScore');

// B-line token: headword(reading or #entseq)[sense]{form in sentence}~   (~ = checked good example)
const TOKEN_PATTERN = /^([^()[\]{}~]+)(?:\(([^)]*)\))?(?:\[(\d+)\])*(?:\{([^}]*)\})?(~)?$/;
const HAN = /\p{Script=Han}/u;

function parseIndexToken(token) {
  const match = TOKEN_PATTERN.exec(token);
  if (!match) return null;
  const [, headword, paren, , surface, checked] = match;
  const entSeq = paren?.startsWith('#') ? Number(paren.slice(1)) : null;
  return {
    headword,
    reading: paren && !paren.startsWith('#') ? paren : null,
    entSeq,
    surface: surface ?? headword,
    checked: Boolean(checked),
  };
}

/** How often each headword is used in the corpus (B lines), before words are chosen. */
function countHeadwords(text) {
  const counts = new Map();
  for (const line of text.split('\n')) {
    if (!line.startsWith('B: ')) continue;
    for (const token of line.slice(3).split(' ')) {
      const parsed = parseIndexToken(token);
      if (parsed) counts.set(parsed.headword, (counts.get(parsed.headword) ?? 0) + 1);
    }
  }
  return counts;
}

/**
 * What comes after a word that tells how it is used (the quality checks' audits test the same: scripts/etl/qualityChecks.js):
 * な before a noun or なの / なん(だ), not ない / なく / なら (verb stems and nouns take those too), なんて / など; の; a form
 * of する.
 */
const NA_NEXT = (s) => s[0] === 'な' && !/^な[らいくかけさしがぜ]/.test(s) && !/^なんて|^など/.test(s);
const NO_NEXT = (s) => s[0] === 'の';
const SURU_NEXT = (s) => /^(する|し[たてまなよ]|さ[せれ]|すれ|しろ|せよ)/.test(s);

/**
 * How often the index's sentences write each form with な, の or する after it (暇{暇な} 時, 普通{普通の}, 別 の,
 * 当然のこと, 心配 為る(する){している}), over the indexed sentences but the held-out ones (EVAL_EVERY), as `countCorpus`
 * counts them. A form starts where a token starts (区別の is no use of 別) and ends anywhere in the token or at its end,
 * so a set phrase counts for its first word; する after a part of a token only when the token is that word, or that
 * word + する (勉強{勉強した}, 愛する{愛して}: not 通す{通して}). Keyed by the written form, then by which word the index
 * means: the token's own entry (`#1578780`, 紅葉(#1578780) こうよう) or reading (`r:もみじ`) when it names one, else
 * the spelling (`h:紅葉`, for `wordUses` in jmdict.js to resolve as `countCorpus` does). A form inside a token that
 * isn't the token's word (当然 of 当然のこと) is only its spelling. `arg`: a whole token followed by が or を, the
 * subject or object a noun is (大人が, 秘密を). `{ na, no, suru, arg }`: Map form -> Map tag -> count.
 */
/** Which word an index token means: its entry, else its reading, else its spelling (see `countWordUses`). */
const ownTagOf = (token) =>
  token.entSeq !== null ? `#${token.entSeq}` : token.reading !== null ? `r:${token.reading}` : `h:${token.headword}`;

function countWordUses(text) {
  const uses = { na: new Map(), no: new Map(), suru: new Map(), arg: new Map() };
  const add = (map, form, tag) => {
    if (!map.has(form)) map.set(form, new Map());
    const tags = map.get(form);
    tags.set(tag, (tags.get(tag) ?? 0) + 1);
  };
  const lines = text.split('\n');
  let indexed = 0;
  for (let i = 0; i < lines.length - 1; i += 1) {
    if (!/^A: (.*?)\t/.test(lines[i]) || !lines[i + 1].startsWith('B: ')) continue;
    if (indexed++ % EVAL_EVERY === 0) continue;
    const tokens = lines[i + 1].slice(3).split(' ').map(parseIndexToken).filter(Boolean);
    tokens.forEach((token, t) => {
      const surface = token.surface;
      const after = tokens
        .slice(t + 1, t + 3)
        .map((next) => next.surface)
        .join('');
      if (tokens[t + 1]?.surface === 'が' || tokens[t + 1]?.surface === 'を') add(uses.arg, surface, ownTagOf(token));
      const ownTag = ownTagOf(token);
      for (let k = 1; k <= surface.length; k += 1) {
        const form = surface.slice(0, k);
        const next = (surface.slice(k) + after).slice(0, 4);
        // The token's own word: all of it, its headword (勉強{勉強した}), or its written form with な / の attached (暇{暇な}).
        const attached = surface !== token.headword && k === surface.length - 1 && /[なの]$/.test(surface);
        const own = k === surface.length || token.headword === form || token.headword === `${form}する` || attached;
        const tag = own ? ownTag : `h:${form}`;
        if (NA_NEXT(next)) add(uses.na, form, tag);
        if (NO_NEXT(next)) add(uses.no, form, tag);
        if (SURU_NEXT(next) && (k === surface.length || token.headword === form || token.headword === `${form}する`)) add(uses.suru, form, tag);
      }
    });
  }
  return uses;
}

/** Every EVAL_EVERY-th indexed sentence is held out for `npm run breakdown:eval`: word pairs never learn from it. */
const EVAL_EVERY = 50;
/** Word pairs seen fewer times than this are left out of word_bigrams (they are mostly noise). */
const MIN_PAIR_COUNT = 2;

/** True when `a` is the better of two lines with the same near-duplicate key: quality, then shorter, then lower id. */
function betterLine(a, b) {
  if (a.quality !== b.quality) return a.quality > b.quality;
  if (a.length !== b.length) return a.length < b.length;
  return a.id < b.id;
}

/**
 * Counts the Tanaka index (examples.utf, the B lines): the pinned file, read once, before anything is stored.
 * - `usage`: how often each word occurs in the whole corpus, which the sentence breakdown uses to choose between
 *   words with the same reading. Counted per entry: a headword that is a spelling of the entry kept as no word of its
 *   own (the index writes 綺麗 as 奇麗) counts for the entry's word;
 * - `kanaUsage`: of a word with a kanji spelling, how many of those occurrences are written without kanji (止む as
 *   やんだ, 構う as かまわない), over every sentence but the held-out ones (EVAL_EVERY): the breakdown takes kana text for
 *   such a word as readily as the corpus writes it so;
 * - `bigrams`: which word follows which, over every sentence but the held-out ones (EVAL_EVERY), keyed as the
 *   breakdown's pieces are: a word id, or "g:" + text for a grammar-table piece.
 * Both depend on nothing a store does (filtering, scoring, the per-word cap, which lines Tatoeba still has), so they
 * never change with it (docs/example-sentences.md 4.2, docs/tatoeba.md 4).
 *
 * A token the per-entry rule links also gets its word in `lines` and its key in `bigrams`.
 *
 * Also returns `lines`, the index's lines for `storeSentences`: { id, englishId, japanese, english, tokens: [{ word,
 * surface }], checked }. `id` is the Tatoeba id of the Japanese line, `englishId` the one of the English line the index
 * paired it with.
 */
function countCorpus(text, words, grammarTexts = new Set(), { perEntry = true } = {}) {
  const byHeadword = new Map();
  for (const w of words) {
    // The corpus tags kana-only words by their kanji spelling (いる as 居る).
    for (const spelling of new Set([w.word, ...(w.otherSpellings ?? [])])) {
      if (!byHeadword.has(spelling)) byHeadword.set(spelling, []);
      byHeadword.get(spelling).push(w);
    }
  }
  // The entry's other kanji spellings (words carry every form of their entry), where no word has them as its own.
  // `perEntry: false` counts as before 30 November 2026, for the check against the frozen copy (legacyTanakaCorpus.js).
  const byEntrySpelling = new Map();
  for (const w of perEntry ? words : []) {
    for (const form of w.forms ?? []) {
      if (!HAN.test(form) || byHeadword.has(form)) continue;
      if (!byEntrySpelling.has(form)) byEntrySpelling.set(form, []);
      if (!byEntrySpelling.get(form).includes(w)) byEntrySpelling.get(form).push(w);
    }
  }
  const usage = new Map();
  const kanaUsage = new Map();
  const pairs = new Map();
  let indexed = 0;

  const records = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length - 1; i += 1) {
    // Counted exactly as the eval counts its sentences, so the held-out sample is the same one.
    const indexedLine = /^A: (.*?)\t/.test(lines[i]) && lines[i + 1].startsWith('B: ');
    const heldOut = indexedLine ? indexed++ % EVAL_EVERY === 0 : true;
    // #ID=x_y: x numbers the English line and is shared by every Japanese sentence translated the same way (about
    // 6,500 repeats); y belongs to the sentence alone. Only y can be its id: sentence_words points at it.
    const a = /^A: (.*?)\t(.*?)#ID=(\d+)_(\d+)$/.exec(lines[i]);
    if (!a || !lines[i + 1].startsWith('B: ')) continue;
    const [, japanese, english, englishId, id] = a;
    const record = { id: Number(id), englishId: Number(englishId), japanese, english: english.trim(), tokens: [], checked: false };
    let previous = null;

    for (const token of lines[i + 1].slice(3).split(' ')) {
      const parsed = parseIndexToken(token);
      if (!parsed) {
        previous = null;
        continue;
      }
      let matches = byHeadword.get(parsed.headword) ?? byEntrySpelling.get(parsed.headword) ?? [];
      if (parsed.entSeq !== null) matches = matches.filter((w) => w.entSeq === parsed.entSeq);
      else if (parsed.reading !== null) matches = matches.filter((w) => w.reading === parsed.reading);
      const word = matches.length > 0 ? matches.reduce((best, w) => (w.rank < best.rank ? w : best)) : null;
      if (word) usage.set(word.id, (usage.get(word.id) ?? 0) + 1);
      if (word && !heldOut && HAN.test(word.word) && !HAN.test(parsed.surface)) kanaUsage.set(word.id, (kanaUsage.get(word.id) ?? 0) + 1);
      // The pair key as the breakdown will see the piece: grammar-table text first, else the word.
      const key = grammarTexts.has(parsed.surface) ? `g:${parsed.surface}` : word ? String(word.id) : null;
      if (key && previous && !heldOut) pairs.set(`${previous} ${key}`, (pairs.get(`${previous} ${key}`) ?? 0) + 1);
      previous = key;
      if (parsed.checked) record.checked = true;
      // `open`: the index names neither reading nor entry, so db:build may settle the word by the English (linkReview.js).
      const open = parsed.entSeq === null && parsed.reading === null;
      record.tokens.push({ word, surface: parsed.surface, ...(open ? { open, headword: parsed.headword } : {}) });
    }
    records.push(record);
    i += 1;
  }

  // How much more often a pair occurs than its two pieces would by chance (pointwise mutual information):
  // その + 間 scores high, "any noun + は" scores near zero, so frequent particles don't win on sheer counts.
  const asPrev = new Map();
  const asNext = new Map();
  let total = 0;
  for (const [pair, count] of pairs) {
    const [prev, next] = pair.split(' ');
    asPrev.set(prev, (asPrev.get(prev) ?? 0) + count);
    asNext.set(next, (asNext.get(next) ?? 0) + count);
    total += count;
  }
  const bigrams = [];
  for (const [pair, count] of pairs) {
    if (count < MIN_PAIR_COUNT) continue;
    const [prev, next] = pair.split(' ');
    const pmi = Math.log2((count * total) / (asPrev.get(prev) * asNext.get(next)));
    if (pmi > 0) bigrams.push({ prev, next, count, pmi: Math.round(pmi * 100) / 100 });
  }
  return { usage, kanaUsage, bigrams, lines: records };
}

/**
 * Scores the lines and chooses the stored sentences.
 *
 * `lines`: { id, japanese, english, tokens: [{ word, surface }], checked, unknown, extra, origin }
 *   - `tokens` with a null `word` are pieces the dictionary lacks; `unknown` counts more of them that have no token (a
 *     line linked by the breakdown keeps only its words);
 *   - `extra`: { points, flags } passed to `scoreSentence` (Tatoeba's tags, owner and reviews, `tatoebaExtra`);
 *   - `origin`: 'index' (default) or 'new', only for the statistics.
 * `usage`: from `countCorpus`.
 *
 * Each line gets its quality score (`sentenceScore.js`). Lines with violence or sex are not stored, nor lines over
 * `maxLength` characters (code points; MAX_STORED_LENGTH, 100), nor near-duplicates of a better line. Each word keeps up to SENTENCES_PER_WORD sentences (12 for a word whose own JLPT
 * level, `vocabJlpt`, is N5-N4, 4 for the rest): the 8-30 character band first, then the higher quality, then the
 * length closest to BAND.target, then the lower id. A link is kept only when the word's surface form occurs verbatim
 * in the sentence, so it can be blanked out for cloze drills.
 *
 * `options`: { proverbs: the index from `proverbIndex`, kanjiLiterals: Set of the kanji the dictionary has, maxLength
 * (default MAX_STORED_LENGTH; Infinity gives the old, uncut store) }.
 * Returns `sentences`, `sentenceWords`, `newIds` (the Set of stored ids whose line has `origin: 'new'`), `lineScores`
 * (Map from a line's Japanese to { quality, flags, filtered, reasons }, every line, for the fixture test) and `stats`.
 */
function storeSentences(records, words, usage, options = {}) {
  const { proverbs = null, kanjiLiterals = null, maxLength = MAX_STORED_LENGTH } = options;
  // Score every line. A word's difficulty is its place among the words the corpus uses at all.
  const usageRank = new Map(
    words
      .filter((w) => (usage.get(w.id) ?? 0) > 0)
      .sort((x, y) => usage.get(y.id) - usage.get(x.id) || x.id - y.id)
      .map((w, index) => [w.id, index + 1]),
  );
  const wordInfo = new Map();
  const infoOf = (w) => {
    if (!wordInfo.has(w.id)) {
      const senses = w.senses ?? [];
      wordInfo.set(w.id, { pos: [...new Set(senses.flatMap((s) => s.pos ?? []))], glosses: glossStems(senses) });
    }
    return wordInfo.get(w.id);
  };
  const context = { proverbs };
  const lineScores = new Map();
  const stats = { lines: records.length, violence: 0, sex: 0, filtered: 0, duplicates: 0, tooLong: 0 };
  for (const r of records) {
    r.length = Array.from(r.japanese).length;
    const linked = r.tokens.filter((t) => t.word);
    const missingKanji = kanjiLiterals
      ? new Set(Array.from(r.japanese).filter((ch) => /\p{Script=Han}/u.test(ch) && !kanjiLiterals.has(ch))).size
      : 0;
    const result = scoreSentence(
      {
        japanese: r.japanese,
        english: r.english,
        words: linked.map((t) => ({ surface: t.surface, usageRank: usageRank.get(t.word.id), ...infoOf(t.word) })),
        unknownWords: r.tokens.length - linked.length + (r.unknown ?? 0) + missingKanji,
        checked: r.checked,
        extra: r.extra,
      },
      context,
    );
    r.quality = result.quality;
    r.flags = result.flags;
    r.filtered = result.filtered;
    if (!lineScores.has(r.japanese)) lineScores.set(r.japanese, result);
    if (result.filtered) {
      stats.filtered += 1;
      for (const reason of result.reasons) stats[reason] += 1;
    }
    r.tooLong = r.length > maxLength;
    if (r.tooLong && !r.filtered) stats.tooLong += 1;
  }

  // One line per near-duplicate key.
  const best = new Map();
  for (const r of records) {
    if (r.filtered || r.tooLong) continue;
    const key = nearDuplicateKey(r.japanese);
    const other = best.get(key);
    if (other) stats.duplicates += 1;
    if (!other || betterLine(r, other)) best.set(key, r);
  }
  const kept = new Set(best.values());

  const candidatesByWord = new Map();
  for (const r of records) {
    if (!kept.has(r)) continue;
    for (const t of r.tokens) {
      if (!t.word || !r.japanese.includes(t.surface)) continue;
      if (!candidatesByWord.has(t.word.id)) candidatesByWord.set(t.word.id, { word: t.word, found: new Map() });
      const entry = candidatesByWord.get(t.word.id);
      if (!entry.found.has(r.id)) entry.found.set(r.id, { record: r, surface: t.surface });
    }
  }
  const inBand = (r) => (r.length >= BAND.min && r.length <= BAND.max ? 1 : 0);
  const byPreference = (x, y) =>
    inBand(y.record) - inBand(x.record) ||
    y.record.quality - x.record.quality ||
    Math.abs(x.record.length - BAND.target) - Math.abs(y.record.length - BAND.target) ||
    x.record.id - y.record.id;

  const sentences = new Map();
  const sentenceWords = [];
  const newIds = new Set();
  for (const [wordId, { word, found }] of candidatesByWord) {
    const limit = EASY_LEVELS.has(word.vocabJlpt) ? SENTENCES_PER_WORD.easy : SENTENCES_PER_WORD.other;
    [...found.values()]
      .sort(byPreference)
      .slice(0, limit)
      .forEach(({ record, surface }) => {
        sentences.set(record.id, {
          id: record.id,
          japanese: record.japanese,
          english: record.english,
          quality: record.quality,
          flags: record.flags,
        });
        if (record.origin === 'new') newIds.add(record.id);
        sentenceWords.push({ sentenceId: record.id, wordId, surface });
      });
  }
  return {
    sentences: [...sentences.values()].sort((x, y) => x.id - y.id),
    sentenceWords,
    newIds,
    lineScores,
    stats,
  };
}

/**
 * Example sentences from the Tanaka corpus as it is, counted and stored in one go (`countCorpus`, then
 * `storeSentences` over the index lines unchanged). db:build stores through `storeSentences` with Tatoeba's lines
 * (docs/tatoeba.md 8.3); this keeps the old entry point for the tests and gives the old answers.
 */
function parseTanakaCorpus(text, words, grammarTexts = new Set(), options = {}) {
  const { usage, bigrams, lines } = countCorpus(text, words, grammarTexts);
  const { sentences, sentenceWords, lineScores, stats } = storeSentences(lines, words, usage, options);
  return { sentences, sentenceWords, usage, bigrams, lineScores, stats };
}

/** The texts of the breakdown's grammar table (utils/grammar.ts), read from its source. */
function grammarTableTexts(source) {
  return new Set([...source.matchAll(/entry\('[a-z]+', '([^']+)'/g)].map((m) => m[1]));
}

module.exports = { countWordUses, NA_NEXT, NO_NEXT, SURU_NEXT, countCorpus, countHeadwords, parseTanakaCorpus, storeSentences, parseIndexToken, grammarTableTexts, EVAL_EVERY };
