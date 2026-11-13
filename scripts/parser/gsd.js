'use strict';
/**
 * UD Japanese-GSD (.etl-cache/parser/, `npm run parser:fetch`) read for training and scoring the phrase parser
 * (docs/breakdown.md 6.6): sentences with their words, and the gold phrases (bunsetsu) with the phrase each depends on.
 *
 * UD gives dependencies between words and marks phrase starts (BunsetuBILabel). A phrase's head is the phrase that holds
 * the head of its one word attached from outside; UD points some arcs left (a conjunct to the one before it, `conj`,
 * `appos`), which a Japanese phrase parser cannot (everything attaches rightwards), so those arcs are turned the way
 * corpora for CaboCha do it: in AとB, A attaches to B and B takes A's old head. Sentences that still cross or have no
 * single root are left out of training and counted.
 */
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../.etl-cache/parser');
// `pud` is UD Japanese-PUD (evaluation only, never trained on): same format, one file.
const gsdFile = (split) => path.join(DIR, split === 'pud' ? 'ja_pud-ud-test.conllu' : `ja_gsd-ud-${split}.conllu`);

/** [{ text, tokens: [{ form, lemma, upos, xpos, head, deprel, phraseStart }] }]; tokens have no ranges (1-3) in them. */
function readGsd(split) {
  const sentences = [];
  let tokens = [];
  for (const line of fs.readFileSync(gsdFile(split), 'utf8').replace(/\r\n/g, '\n').split('\n')) {
    if (line.trim() === '') {
      if (tokens.length) sentences.push({ tokens });
      tokens = [];
    } else if (!line.startsWith('#')) {
      const f = line.split('\t');
      if (!/^\d+$/.test(f[0])) continue;
      tokens.push({ form: f[1], lemma: f[2], upos: f[3], xpos: f[4], head: Number(f[6]), deprel: f[7], phraseStart: /BunsetuBILabel=B/.test(f[9]) });
    }
  }
  if (tokens.length) sentences.push({ tokens });
  return sentences;
}

/**
 * The gold phrases of a sentence: { text, phrases: [{ start, end, head }] } with character offsets in the tokens joined,
 * `head` the index of the phrase it depends on (-1 for the root), or `problem` says why it can't be used.
 */
function goldPhrases(sentence) {
  const { tokens } = sentence;
  const text = tokens.map((t) => t.form).join('');
  const offsets = [0];
  for (const t of tokens) offsets.push(offsets[offsets.length - 1] + t.form.length);
  const phraseOf = [];
  const spans = [];
  tokens.forEach((t, i) => {
    if (t.phraseStart || spans.length === 0) spans.push({ first: i, last: i });
    else spans[spans.length - 1].last = i;
    phraseOf.push(spans.length - 1);
  });
  const heads = spans.map((span) => {
    const outside = [];
    for (let i = span.first; i <= span.last; i += 1) {
      const h = tokens[i].head;
      if (h === 0 || phraseOf[h - 1] !== phraseOf[i]) outside.push(i);
    }
    const content = outside.filter((i) => tokens[i].upos !== 'PUNCT');
    const pick = (content.length > 0 ? content : outside).at(-1);
    return pick === undefined ? null : tokens[pick].head === 0 ? -1 : phraseOf[tokens[pick].head - 1];
  });
  const result = { text, phrases: spans.map((s, k) => ({ start: offsets[s.first], end: offsets[s.last + 1], head: heads[k] ?? -2 })) };
  if (heads.some((h) => h === null)) return { ...result, problem: 'a phrase with no head' };
  return result;
}

/** Turn arcs that point left around (see the header); returns the number turned. */
function turnLeftArcs(phrases) {
  let turned = 0;
  for (let guard = 0; guard < phrases.length * 4; guard += 1) {
    const d = phrases.findIndex((p, i) => p.head >= 0 && p.head < i);
    if (d < 0) return turned;
    const h = phrases[d].head;
    phrases[d].head = phrases[h].head;
    phrases[h].head = d;
    turned += 1;
  }
  return turned;
}

/** Why these phrases can't be a right-headed projective tree, or null. */
function treeProblem(phrases) {
  const roots = phrases.filter((p) => p.head === -1).length;
  if (roots !== 1) return `${roots} roots`;
  for (let i = 0; i < phrases.length; i += 1) {
    const h = phrases[i].head;
    if (h >= 0 && h <= i) return 'an arc points left';
    if (h < 0) continue;
    for (let j = i + 1; j < h; j += 1) {
      const g = phrases[j].head;
      if (g > h || g < 0) return 'arcs cross';
    }
  }
  return null;
}

/** Gold phrases ready for training, or `problem`. `turned` counts the left arcs turned around. */
function usablePhrases(sentence) {
  const gold = goldPhrases(sentence);
  if (gold.problem) return gold;
  const phrases = gold.phrases.map((p) => ({ ...p }));
  const leftArcs = phrases.filter((p, i) => p.head >= 0 && p.head < i).length;
  const turned = turnLeftArcs(phrases);
  const problem = treeProblem(phrases);
  return { text: gold.text, phrases, leftArcs, turned, problem };
}

module.exports = { readGsd, goldPhrases, usablePhrases, gsdFile, DIR };
