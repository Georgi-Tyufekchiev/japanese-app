'use strict';

/**
 * The words of an English text that carry meaning, without their endings. A copy of the idea (and the lists) of
 * utils/fittingGloss.ts, which a plain Node script cannot import.
 */

const EMPTY = new Set(
  'a an the to be is am are was were of in on at by for with and or not no it its one ones oneself someone somebody something somewhere sb sth do does did have has had get got go come make take up out off as from that this so very my your his her our their i you he she we they me him us them ok okay'.split(' ').concat(
    // Beyond fittingGloss's list: asking words and "into" matched unrelated glosses (あれ "what?", 堕す "to lapse into").
    'what which who how when where why into'.split(' '),
  ),
);

/** Verbs and nouns whose forms no rule gives. */
const IRREGULAR = {
  rang: 'ring', rung: 'ring', saw: 'see', seen: 'see', fell: 'fall', fallen: 'fall', felt: 'feel', knew: 'know', known: 'know', thought: 'think', told: 'tell', said: 'say',
  sang: 'sing', sung: 'sing', ran: 'run', began: 'begin', begun: 'begin', broke: 'break', broken: 'break', held: 'hold', kept: 'keep', left: 'leave', lost: 'lose', met: 'meet',
  found: 'find', forgot: 'forget', forgotten: 'forget', heard: 'hear', shone: 'shine', slept: 'sleep', stood: 'stand', woke: 'wake', woken: 'wake', wrote: 'write', written: 'write',
  gave: 'give', given: 'give', chose: 'choose', chosen: 'choose', caught: 'catch', drew: 'draw', drawn: 'draw', flew: 'fly', flown: 'fly', hid: 'hide', hidden: 'hide', eyes: 'eye',
  feet: 'foot', children: 'child', men: 'man', women: 'woman', lives: 'life', dying: 'die', lying: 'lie',
};

/** One English word without its ending, so "rings", "ringing" and "ring" are the same. */
function stem(word) {
  const w = Object.hasOwn(IRREGULAR, word) ? IRREGULAR[word] : word;
  if (w.length <= 3) return w;
  const cut = w.replace(/(?:'s|ies|ied)$/, (end) => (end === "'s" ? '' : 'y')).replace(/(?:ing|ed|es|s)$/, '');
  const base = cut.length >= 3 ? cut : w;
  return base.replace(/([b-df-hj-km-np-tv-z])\1$/, '$1').replace(/e$/, '');
}

const stems = (text) =>
  (text.toLowerCase().replace(/[’`]/g, "'").match(/[a-z][a-z']*/g) ?? []).filter((w) => !EMPTY.has(w)).map(stem);

/** A gloss without its bracketed notes. */
const plain = (gloss) => gloss.replace(/\([^)]*\)/g, ' ');

module.exports = { stem, stems, plain };
