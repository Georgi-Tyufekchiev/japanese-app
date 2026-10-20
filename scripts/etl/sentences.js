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

/**
 * Example sentences from the Tanaka corpus (examples.utf), linked to words.
 * Each word keeps up to MAX_SENTENCES_PER_WORD sentences, preferring checked examples and shorter
 * sentences. A link is kept only when the word's surface form occurs verbatim in the sentence,
 * so it can be blanked out for cloze drills.
 */
function parseTanakaCorpus(text, words) {
  const byHeadword = new Map();
  for (const w of words) {
    if (!byHeadword.has(w.word)) byHeadword.set(w.word, []);
    byHeadword.get(w.word).push(w);
  }

  const candidatesByWord = new Map();
  const sentences = new Map();
  const lines = text.split('\n');
  for (let i = 0; i < lines.length - 1; i += 1) {
    const a = /^A: (.*?)\t(.*?)#ID=(\d+)_\d+$/.exec(lines[i]);
    if (!a || !lines[i + 1].startsWith('B: ')) continue;
    const [, japanese, english, id] = a;
    const sentence = { id: Number(id), japanese, english };

    for (const token of lines[i + 1].slice(3).split(' ')) {
      const parsed = parseIndexToken(token);
      if (!parsed) continue;
      let matches = byHeadword.get(parsed.headword) ?? [];
      if (parsed.entSeq !== null) matches = matches.filter((w) => w.entSeq === parsed.entSeq);
      else if (parsed.reading !== null) matches = matches.filter((w) => w.reading === parsed.reading);
      if (matches.length === 0 || !japanese.includes(parsed.surface)) continue;
      const word = matches.reduce((best, w) => (w.rank < best.rank ? w : best));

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
  return { sentences: [...sentences.values()], sentenceWords };
}

module.exports = { parseTanakaCorpus, parseIndexToken };
