'use strict';

const MAX_SENTENCES_PER_WORD = 4;

// B-line token: headword(reading or #entseq)[sense]{form in sentence}~   (~ = checked good example)
const TOKEN_PATTERN = /^([^()[\]{}~]+)(?:\(([^)]*)\))?(?:\[(\d+)\])*(?:\{([^}]*)\})?(~)?$/;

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

/** Every EVAL_EVERY-th indexed sentence is held out for `npm run breakdown:eval`: word pairs never learn from it. */
const EVAL_EVERY = 50;
/** Word pairs seen fewer times than this are left out of word_bigrams (they are mostly noise). */
const MIN_PAIR_COUNT = 2;

/**
 * Example sentences from the Tanaka corpus (examples.utf), linked to words.
 * Each word keeps up to MAX_SENTENCES_PER_WORD sentences, preferring checked examples and shorter
 * sentences. A link is kept only when the word's surface form occurs verbatim in the sentence,
 * so it can be blanked out for cloze drills.
 * Also counts how often each word occurs in the whole corpus (`usage`): how common it is in everyday
 * sentences, which the sentence breakdown uses to choose between words with the same reading.
 * And counts which word follows which (`bigrams`), over every sentence but the held-out ones, keyed as the
 * breakdown's pieces are: a word id, or "g:" + text for a grammar-table piece.
 */
function parseTanakaCorpus(text, words, grammarTexts = new Set()) {
  const byHeadword = new Map();
  for (const w of words) {
    // The corpus tags kana-only words by their kanji spelling (いる as 居る).
    for (const spelling of new Set([w.word, ...(w.otherSpellings ?? [])])) {
      if (!byHeadword.has(spelling)) byHeadword.set(spelling, []);
      byHeadword.get(spelling).push(w);
    }
  }
  const usage = new Map();
  const pairs = new Map();
  let indexed = 0;

  const candidatesByWord = new Map();
  const sentences = new Map();
  const lines = text.split('\n');
  for (let i = 0; i < lines.length - 1; i += 1) {
    // Counted exactly as the eval counts its sentences, so the held-out sample is the same one.
    const indexedLine = /^A: (.*?)\t/.test(lines[i]) && lines[i + 1].startsWith('B: ');
    const heldOut = indexedLine ? indexed++ % EVAL_EVERY === 0 : true;
    // #ID=x_y: x numbers the English line and is shared by every Japanese sentence translated the same way (about
    // 6,500 repeats); y belongs to the sentence alone. Only y can be its id: sentence_words points at it.
    const a = /^A: (.*?)\t(.*?)#ID=\d+_(\d+)$/.exec(lines[i]);
    if (!a || !lines[i + 1].startsWith('B: ')) continue;
    const [, japanese, english, id] = a;
    const sentence = { id: Number(id), japanese, english };
    let previous = null;

    for (const token of lines[i + 1].slice(3).split(' ')) {
      const parsed = parseIndexToken(token);
      if (!parsed) {
        previous = null;
        continue;
      }
      let matches = byHeadword.get(parsed.headword) ?? [];
      if (parsed.entSeq !== null) matches = matches.filter((w) => w.entSeq === parsed.entSeq);
      else if (parsed.reading !== null) matches = matches.filter((w) => w.reading === parsed.reading);
      const word = matches.length > 0 ? matches.reduce((best, w) => (w.rank < best.rank ? w : best)) : null;
      if (word) usage.set(word.id, (usage.get(word.id) ?? 0) + 1);
      // The pair key as the breakdown will see the piece: grammar-table text first, else the word.
      const key = grammarTexts.has(parsed.surface) ? `g:${parsed.surface}` : word ? String(word.id) : null;
      if (key && previous && !heldOut) pairs.set(`${previous} ${key}`, (pairs.get(`${previous} ${key}`) ?? 0) + 1);
      previous = key;
      if (!word || !japanese.includes(parsed.surface)) continue;

      if (!candidatesByWord.has(word.id)) candidatesByWord.set(word.id, []);
      candidatesByWord.get(word.id).push({ sentence, surface: parsed.surface, checked: parsed.checked });
    }
    i += 1;
  }

  const sentenceWords = [];
  for (const [wordId, candidates] of candidatesByWord) {
    const seen = new Set();
    candidates
      .sort((x, y) => Number(y.checked) - Number(x.checked) || x.sentence.japanese.length - y.sentence.japanese.length)
      .filter((c) => !seen.has(c.sentence.id) && seen.add(c.sentence.id))
      .slice(0, MAX_SENTENCES_PER_WORD)
      .forEach((c) => {
        sentences.set(c.sentence.id, c.sentence);
        sentenceWords.push({ sentenceId: c.sentence.id, wordId, surface: c.surface });
      });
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
  return { sentences: [...sentences.values()], sentenceWords, usage, bigrams };
}

/** The texts of the breakdown's grammar table (utils/grammar.ts), read from its source. */
function grammarTableTexts(source) {
  return new Set([...source.matchAll(/entry\('[a-z]+', '([^']+)'/g)].map((m) => m[1]));
}

module.exports = { countHeadwords, parseTanakaCorpus, parseIndexToken, grammarTableTexts, EVAL_EVERY };
