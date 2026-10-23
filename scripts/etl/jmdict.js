'use strict';

const { parseXmlSync, replaceDtdEntities, textOf, xmlBlocks } = require('./xml');

// JMdict priority tags that mark a word as "common" (the P marker in EDICT).
const COMMON_PRIORITY_TAGS = new Set(['news1', 'ichi1', 'spec1', 'spec2', 'gai1']);
const MAX_SENSES = 6;
/** Spelling index of a kana-only word (kanji spellings use 0, 1, ...). */
const KANA_SPELLING_INDEX = 99;

/**
 * Part-of-speech codes that decide how a word conjugates, most specific first: a word that is both a
 * noun and a na-adjective (元気) or a na-adjective and a する noun (心配) is listed by its first match.
 */
const CONJUGATION_CODES = [
  /^v5/, // godan (v5k, v5r, ... and the irregular v5k-s 行く, v5r-i ある, v5aru 下さる, v5u-s 問う)
  /^v1(-s)?$/, // ichidan (v1-s: くれる)
  /^vk$/, // 来る
  /^vs-[is]$/, // する verbs (愛する, 損する)
  /^vz$/, // ずる verbs (信ずる)
  /^adj-ix?$/, // i-adjectives (adj-ix: いい / よい)
  /^adj-na$/,
  /^vs$/, // nouns that take する (勉強)
];

/**
 * Grammar pieces (そう, らしい, である) are kept for the sentence breakdown but get no conjugation class,
 * so the Words tab, which lists words that conjugate, leaves them out.
 */
const GRAMMAR_CODES = /^(aux|suf|pref|exp|cop)/;

/** Lower is more frequent. nfXX = rank bucket of 500 words in newspaper frequency (01-48). */
function priorityRank(tags) {
  const nf = tags.map((t) => /^nf(\d\d)$/.exec(t)).find(Boolean);
  if (nf) return Number(nf[1]);
  if (tags.includes('ichi1') || tags.includes('spec1') || tags.includes('news1')) return 30;
  return 45;
}

/**
 * The JMdict code that decides how the word conjugates (from its first sense), or null. A noun whose
 * な-adjective use comes in a later sense (暇: "spare time", then "free") counts as a な-adjective, as
 * textbooks teach it; adverbs (未だ, 余り) don't.
 */
function conjugationCode(senses) {
  const pos = senses[0]?.pos ?? [];
  for (const pattern of CONJUGATION_CODES) {
    const code = pos.find((p) => pattern.test(p));
    if (code) return code;
  }
  if (pos.some((p) => p.startsWith('adv'))) return null;
  return senses.slice(1).some((s) => s.pos.includes('adj-na')) ? 'adj-na' : null;
}

const isCommon = (tags) => tags.some((t) => COMMON_PRIORITY_TAGS.has(t));

/**
 * Common JMdict words written with at least one kanji accepted by `isWantedKanji`.
 * One record per (common kanji spelling, preferred reading). Common words without a common kanji
 * spelling (する, とても, この, テレビ) get one kana-only record, for the sentence breakdown.
 *
 * Word ids are `ent_seq * 100 + spelling index` (KANA_SPELLING_INDEX for kana-only words): JMdict
 * sequence numbers are permanent, so ids survive rebuilds and can be referenced from user data.
 */
function parseJmdictWords(xml, isWantedKanji) {
  const words = [];
  for (const rawBlock of xmlBlocks(xml, 'entry')) {
    // Only entries with a prioritized spelling or reading.
    if (!rawBlock.includes('<ke_pri>') && !rawBlock.includes('<re_pri>')) continue;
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
        stagr: (sense.stagr ?? []).map(textOf),
      };
    });
    const sensesFor = (accepts) =>
      senses
        .filter((s) => s.glosses.length > 0 && accepts(s))
        .slice(0, MAX_SENSES)
        .map(({ pos, glosses, misc }) => ({ pos, glosses, misc }));

    const before = words.length;
    (entry.k_ele ?? []).forEach((kEle, index) => {
      const word = textOf(kEle.keb[0]);
      const kanjiPriority = (kEle.ke_pri ?? []).map(textOf);
      if (!isCommon(kanjiPriority)) return;
      if (!Array.from(word).some(isWantedKanji)) return;

      const candidates = (entry.r_ele ?? []).filter((r) => {
        if (r.re_nokanji) return false;
        const restrictions = (r.re_restr ?? []).map(textOf);
        return restrictions.length === 0 || restrictions.includes(word);
      });
      const best = candidates.find((r) => isCommon((r.re_pri ?? []).map(textOf))) ?? candidates[0];
      if (!best) return;

      const applicable = sensesFor((s) => s.stagk.length === 0 || s.stagk.includes(word));
      if (applicable.length === 0) return;

      words.push({
        id: entSeq * 100 + index,
        entSeq,
        word,
        reading: textOf(best.reb[0]),
        senses: applicable,
        conjugation: conjugationCode(applicable),
        rank: priorityRank(kanjiPriority),
      });
    });
    if (words.length > before) continue;

    // No common kanji spelling: a common word written in kana (or with no kanji at all).
    const kana = (entry.r_ele ?? []).find(
      (r) => isCommon((r.re_pri ?? []).map(textOf)) && /^[ぁ-ゖァ-ヺー]+$/.test(textOf(r.reb[0])),
    );
    if (!kana) continue;
    const reading = textOf(kana.reb[0]);
    const applicable = sensesFor((s) => s.stagk.length === 0 && (s.stagr.length === 0 || s.stagr.includes(reading)));
    if (applicable.length === 0) continue;
    // An entry with kanji spellings counts only when it is usually written in kana.
    if (entry.k_ele && !applicable[0].misc.includes('uk')) continue;
    const grammar = applicable[0].pos.some((p) => GRAMMAR_CODES.test(p));
    const conjugation = grammar ? null : conjugationCode(applicable);
    words.push({
      id: entSeq * 100 + KANA_SPELLING_INDEX,
      entSeq,
      word: reading,
      reading,
      senses: applicable,
      conjugation,
      rank: priorityRank((kana.re_pri ?? []).map(textOf)),
      // The example corpus tags kana words by their (rare) kanji spelling: いる as 居る.
      otherSpellings: (entry.k_ele ?? []).map((k) => textOf(k.keb[0])),
    });
  }
  return words;
}

module.exports = { parseJmdictWords, priorityRank, conjugationCode, KANA_SPELLING_INDEX };
