'use strict';

const { parseXmlSync, replaceDtdEntities, textOf, xmlBlocks } = require('./xml');

// JMdict priority tags that mark a word as "common" (the P marker in EDICT).
const COMMON_PRIORITY_TAGS = new Set(['news1', 'ichi1', 'spec1', 'spec2', 'gai1']);
const MAX_SENSES = 6;

/** Lower is more frequent. nfXX = rank bucket of 500 words in newspaper frequency (01-48). */
function priorityRank(tags) {
  const nf = tags.map((t) => /^nf(\d\d)$/.exec(t)).find(Boolean);
  if (nf) return Number(nf[1]);
  if (tags.includes('ichi1') || tags.includes('spec1') || tags.includes('news1')) return 30;
  return 45;
}

/**
 * Common JMdict words written with at least one kanji accepted by `isWantedKanji`.
 * One record per (common kanji spelling, preferred reading).
 *
 * Word ids are `ent_seq * 100 + spelling index`: JMdict sequence numbers are permanent,
 * so ids survive rebuilds and can be referenced from user data.
 */
function parseJmdictWords(xml, isWantedKanji) {
  const words = [];
  for (const rawBlock of xmlBlocks(xml, 'entry')) {
    if (!rawBlock.includes('<ke_pri>')) continue; // only entries with a prioritized kanji spelling
    const { entry } = parseXmlSync(replaceDtdEntities(rawBlock));
    const entSeq = Number(textOf(entry.ent_seq[0]));

    // A sense without <pos> inherits the part of speech of the previous sense.
    let previousPos = [];
    const senses = (entry.sense ?? []).map((sense) => {
      const ownPos = (sense.pos ?? []).map(textOf);
      if (ownPos.length > 0) previousPos = ownPos;
      return {
        pos: previousPos,
        glosses: (sense.gloss ?? []).map(textOf),
        misc: (sense.misc ?? []).map(textOf),
        stagk: (sense.stagk ?? []).map(textOf),
      };
    });

    (entry.k_ele ?? []).forEach((kEle, index) => {
      const word = textOf(kEle.keb[0]);
      const kanjiPriority = (kEle.ke_pri ?? []).map(textOf);
      if (!kanjiPriority.some((t) => COMMON_PRIORITY_TAGS.has(t))) return;
      if (!Array.from(word).some(isWantedKanji)) return;

      const candidates = (entry.r_ele ?? []).filter((r) => {
        if (r.re_nokanji) return false;
        const restrictions = (r.re_restr ?? []).map(textOf);
        return restrictions.length === 0 || restrictions.includes(word);
      });
      const best =
        candidates.find((r) => (r.re_pri ?? []).map(textOf).some((t) => COMMON_PRIORITY_TAGS.has(t))) ??
        candidates[0];
      if (!best) return;

      const applicable = senses
        .filter((s) => s.glosses.length > 0 && (s.stagk.length === 0 || s.stagk.includes(word)))
        .slice(0, MAX_SENSES)
        .map(({ pos, glosses, misc }) => ({ pos, glosses, misc }));
      if (applicable.length === 0) return;

      words.push({
        id: entSeq * 100 + index,
        entSeq,
        word,
        reading: textOf(best.reb[0]),
        senses: applicable,
        rank: priorityRank(kanjiPriority),
      });
    });
  }
  return words;
}

module.exports = { parseJmdictWords, priorityRank };
