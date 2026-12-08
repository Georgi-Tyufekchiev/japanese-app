'use strict';

const { katakanaToHiragana } = require('./text');
const { parseXmlSync, replaceDtdEntities, textOf, xmlBlocks } = require('./xml');

// JMdict priority tags that mark a word as "common" (the P marker in EDICT).
const COMMON_PRIORITY_TAGS = new Set(['news1', 'ichi1', 'spec1', 'spec2', 'gai1']);
const MAX_SENSES = 6;
/** Spelling index of a kana-only word (kanji spellings use 0, 1, ...). */
const KANA_SPELLING_INDEX = 99;
/**
 * Less common words (no common spelling) are added too when JMdict ranks them at all (any priority tag)
 * or the example corpus uses them at least this often, so searches and imports find them. They rank
 * after every common word, and drills, kanji pages and automatic new flashcards leave them out.
 */
const EXTRA_MIN_USAGE = 2;
/**
 * A word only ever written in kana that conjugates (ときめく, ほとばしる, あどけない) is added without a priority tag or
 * corpus count too: the breakdown must deinflect it (ときめき, ときめいて), and songs use many. About 500 words.
 */
const INFLECTING_POS = /<pos>&(?:v1|v5[a-z-]*|vs-i|vs-s|vk|vz|adj-i);<\/pos>/;
const isKanaOnlyInflecting = (block) => !block.includes('<k_ele>') && INFLECTING_POS.test(block);
/**
 * Likewise the adverbs, mimetic words and adjectival nouns written in kana (しっとり, ありきたり, バレバレ: kana-only
 * or usually-kana `uk`): songs, subtitles and manga are full of them, and without an entry the breakdown shatters
 * them into particles. About 2,500 words.
 */
const DESCRIPTIVE_POS = /<pos>&(?:adv|adv-to|adj-na|on-mim);<\/pos>|&on-mim;/;
const isKanaDescriptive = (block) => (!block.includes('<k_ele>') || block.includes('<misc>&uk;</misc>')) && DESCRIPTIVE_POS.test(block);
/**
 * Further less common words, so the breakdown finds what songs and subtitles say (木漏れ日, 振り払う, 一縷, 不甲斐ない,
 * 結界, 術式) though neither JMdict ranks them nor the corpus uses them (docs/breakdown.md 7.6, 7.6.2; about 62,000
 * words, 36 MB of dict.db). An entry with a spelling of a wanted kanji (or usually written in kana) is kept when its first
 * sense
 * - inflects or attaches (verbs, adjectives, adverbs, conjunctions, interjections, affixes): the breakdown shatters these
 *   without an entry;
 * - or is a noun (or the like) that Kanjium's accent list has, a list of the words people say: written with kana in it,
 *   usually in kana, with a kanji the app doesn't have, or (a noun, not archaic, obsolete or rare) in two or more of the
 *   app's kanji (結界, 凌駕, 消耗戦);
 * - or is such a noun of exactly two of the app's kanji, accent or not (術式, 柑橘, 富山), unless usually in kana (柚柑
 *   would be ゆこう, read in ゆこう "let's go").
 * A kanji is often no word on its own (結, 必, 啓) or UniDic reads the pair as one word (術式, 式神), so splitting a
 * two-kanji noun into kanji words fails. Not kept: expressions (several words), entries whose every sense is archaic,
 * obsolete or rare, and nouns of three or more kanji outside the accent list (about 40,000 compound terms, which split
 * into the words they are made of).
 */
const OPEN_POS = /^(?:v1|v1-s|v5[a-z-]*|vk|vs-[is]|vz|adj-ix?|adj-na|adv|adv-to|conj|int|pref|suf|aux|aux-v|aux-adj|prt|cop)$/;
const DROPPED_MISC = new Set(['arch', 'obs', 'obsc', 'rare']);
const droppedSense = (sense) => [...sense.matchAll(/<misc>&([\w-]+);<\/misc>/g)].some((m) => DROPPED_MISC.has(m[1]));
function isOpenEntry(block, isWantedKanji, accentWords) {
  const senses = [...block.matchAll(/<sense>([\s\S]*?)<\/sense>/g)].map((m) => m[1]);
  if (senses.length === 0) return false;
  const kebs = [...block.matchAll(/<keb>([^<]+)<\/keb>/g)].map((m) => m[1]);
  if (kebs.length === 0) return false; // kana-only entries keep their own filters (isKanaOnlyInflecting, isKanaDescriptive, isKanaOnlyOpen)
  const usuallyKana = senses[0].includes('<misc>&uk;</misc>');
  if (!usuallyKana && !kebs.some((k) => Array.from(k).some(isWantedKanji))) return false;
  if (senses.every(droppedSense)) return false;
  const firstPos = [...senses[0].matchAll(/<pos>&([\w-]+);<\/pos>/g)].map((m) => m[1]);
  // An expression (花も実も有る, 気が長い) is several words the breakdown already has.
  if (firstPos.includes('exp')) return false;
  if (firstPos.some((p) => OPEN_POS.test(p))) return true;
  // Nouns and the rest. A noun in the app's kanji: in the accent list from two kanji on, otherwise only of two.
  const kanjiNoun = (maxLength) =>
    !droppedSense(senses[0]) &&
    firstPos.some((p) => /^n(?:-adv|-t)?$/.test(p)) &&
    kebs.some((k) => k.length >= 2 && k.length <= maxLength && /^[\u3400-\u9fff々]+$/.test(k) && Array.from(k).every((ch) => ch === '々' || isWantedKanji(ch)));
  const forms = [...block.matchAll(/<(?:keb|reb)>([^<]+)<\/(?:keb|reb)>/g)].map((m) => m[1]);
  if (!forms.some((f) => accentWords.has(f))) return !usuallyKana && kanjiNoun(2);
  // Written with kana in them (流し目, 木漏れ日) or usually in kana, which the breakdown shatters into a verb stem and
  // particles, or with a kanji the app doesn't have (一縷), which it can't read at all.
  const unreadable = (k) => Array.from(k).some((ch) => /[\u3400-\u9fff]/.test(ch) && !isWantedKanji(ch));
  const hiragana = /<reb>[ぁ-ゖー]+<\/reb>/.test(block);
  return (usuallyKana && hiragana) || kebs.some((k) => /[ぁ-ゖ]/.test(k) || unreadable(k)) || kanjiNoun(Infinity);
}
/**
 * Entries written only in kana that JMdict does not rank, the corpus does not use and that do not inflect (docs/breakdown.md
 * 7.6.6): the loanwords of the gakugo (バケット, ケータリング, ラムネ, ビーツ, プレゼン) and the spoken words subtitles use
 * (よいしょ, ファイティン, うっす, ほな). Without an entry the breakdown cuts them into pieces, or a track shows them as
 * "show words". Kept:
 * - a katakana word of three or more letters whose first sense is a noun (する-nouns and adjectival nouns too) or an
 *   interjection, not an expression and not archaic, obsolete or rare;
 * - an interjection in hiragana of three or more letters (さてさて, いやはや, うっす), unless it starts with ん
 *   (んじゃ would take a piece from そんなんじゃ) or ends like a phrase: a sentence-final particle, past た, です, ます
 *   (もういい, やるな, そうなんです stay the words they are made of); and ほな.
 * Shorter ones stay out: ミ, ド, セ, カブ, これ, それ, つ, ても would swallow pieces of other words. About 31,000 words,
 * 11 MB of dict.db.
 */
const SPOKEN_KANA = new Set(['ほな']);
const PHRASE_END = /(?:[ぞなねよぜわただいしさ]|です|ます)$/;
function isKanaOnlyOpen(block) {
  if (block.includes('<k_ele>')) return false;
  const senses = [...block.matchAll(/<sense>([\s\S]*?)<\/sense>/g)].map((m) => m[1]);
  if (senses.length === 0 || senses.every(droppedSense) || droppedSense(senses[0])) return false;
  const firstPos = [...senses[0].matchAll(/<pos>&([\w-]+);<\/pos>/g)].map((m) => m[1]);
  if (firstPos.includes('exp')) return false;
  const readings = [...block.matchAll(/<reb>([^<]+)<\/reb>/g)].map((m) => m[1]);
  const isInterjection = firstPos.includes('int');
  if (firstPos.some((p) => /^(?:n|n-adv|n-t|vs|adj-na)$/.test(p)) || isInterjection) {
    if (readings.some((r) => r.length >= 3 && /^[ァ-ヶー]+$/.test(r))) return true;
  }
  const spoken = (r) => SPOKEN_KANA.has(r) || (isInterjection && r.length >= 3 && !r.startsWith('ん') && !PHRASE_END.test(r));
  return readings.some((r) => /^[ぁ-ゖー]+$/.test(r) && spoken(r));
}
const EXTRA_RANK = 50;
/** Kanji spellings not to show: irregular, outdated, rare or search-only forms. */
const AVOIDED_SPELLING = new Set(['iK', 'oK', 'rK', 'sK', 'io']);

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
 * Grammar pieces (そう, らしい, である, たがる) are kept for the sentence breakdown but get no conjugation class,
 * so the Words tab, which lists words that conjugate, leaves them out.
 */
const GRAMMAR_CODES = /^(aux|suf|pref|cop)/;

/**
 * An expression is not a grammar piece by being one: とする, となる, ようにする, うまくいく, 事がある conjugate, in kanji
 * or in kana. Only an expression whose first sense is also an auxiliary, suffix, prefix or copula (ざるを得ない) is one.
 * Words that are not expressions keep their class as suffixes and auxiliaries when written in kanji (兼ねる, 飽きる:
 * the breakdown undoes them), and get none when written in kana (がる, たがる, らしい).
 */
const isGrammarPiece = (pos) => pos.some((p) => GRAMMAR_CODES.test(p));

/**
 * Kana expressions that conjugate in JMdict but stay without a class, because the breakdown reads them as the pieces
 * and patterns they are made of: with one, 毎日運動するようにしています is one word (ようにする) and the grammar pattern
 * ようにする is lost, しかねえ is しかない (the sentence card's しか "nothing but" note), and なんとかなんない is one word
 * rather than 何とか + 成る (docs/breakdown.md).
 */
const KANA_EXPRESSIONS_WITHOUT_CLASS = new Set(['ようにする', 'しかない', 'なんとかなる']);

/** Lower is more frequent. nfXX = rank bucket of 500 words in newspaper frequency (01-48). */
function priorityRank(tags) {
  const nf = tags.map((t) => /^nf(\d\d)$/.exec(t)).find(Boolean);
  if (nf) return Number(nf[1]);
  if (tags.includes('ichi1') || tags.includes('spec1') || tags.includes('news1')) return 30;
  return 45;
}

/** Classes an affix doesn't get. Verbs and い-adjectives keep theirs as suffixes (書きかねる, 色づく): the breakdown undoes them. */
const NOT_FOR_AFFIXES = new Set(['adj-na', 'vs']);

const isAffix = (pos) => pos[0] === 'pref' || pos[0] === 'suf';

/**
 * The JMdict code that decides how the word conjugates, from its first sense only, or null. A word whose
 * first sense is a prefix or suffix (大 だい "big-", 的 "-like") is not a な-adjective or する noun even when
 * JMdict also tags that sense so: the Words tab would show 大な.
 */
function conjugationCode(senses) {
  const pos = senses[0]?.pos ?? [];
  if (pos.includes('exp') && isGrammarPiece(pos)) return null;
  for (const pattern of CONJUGATION_CODES) {
    const code = pos.find((p) => pattern.test(p));
    if (code) return isAffix(pos) && NOT_FOR_AFFIXES.has(code) ? null : code;
  }
  return null;
}

/**
 * The corpus decides between the classes JMdict gives a common word (`countWordUses`: how often the example corpus
 * writes it with な, の or する, held-out lines left out; the learner's rules):
 * - a word JMdict makes a な-adjective, the corpus writes with の far more than with な (普通の, 別の, 沢山の), is a
 *   の-adjective: の at least NO_MIN_USES times and NO_OVER_NA times な;
 * - a な-adjective whose first sense is a する noun the corpus uses with する (心配する, 反対する) is a する noun: する at
 *   least SURU_MIN_USES times and SURU_OVER_NA times な; 失礼な, 不自由な stay;
 * - a word whose な-adjective use comes in a later sense (暇: "spare time", then "free") is a な-adjective when the
 *   corpus writes it with な at least NA_MIN_USES times (暇, 健康; 神 "god-tier", 茶 and 骨, never so written, are not);
 *   an adverb first (大変 "very", then "terrible") needs ADVERB_NA_MIN_USES (大変な; 余り, 未だ, 直ぐ are adverbs);
 *   either is a の-adjective by the rule above (別);
 * - only a word JMdict tags adj-no in some sense becomes a の-adjective, and not one the corpus often makes a subject or
 *   object (が / を at least NOUN_MIN_USES times and a third of its の: 大人が, 秘密を): a noun's possessive の (自然の,
 *   大人の) is not an adjective's;
 * - a word whose する use comes in a later sense (直面, はっきり) is a する noun when the corpus uses it with する at
 *   least SURU_MIN_USES times and no less than with の (タイプ, used as a noun, is not).
 */
const NO_MIN_USES = 5;
const NO_OVER_NA = 5;
const SURU_MIN_USES = 5;
const SURU_OVER_NA = 3;
const NA_MIN_USES = 1;
const ADVERB_NA_MIN_USES = 5;
const NOUN_MIN_USES = 5;
const NO_UNDER_NOUN = 3;

const NO_USES = { na: new Map(), no: new Map(), suru: new Map() };
const HAN = /\p{Script=Han}/u;
/** Stands for the class until every word is parsed (`parseJmdictWords` then asks `conjugationWithUse`). */
const CORPUS_CLASS = Symbol('corpus class');

/**
 * Which word the index means by a spelling it gives no reading for, as `countCorpus` links its tokens: of the words
 * written so (kana words also by their kanji spellings: いる as 居る), the most frequent, the first on a tie.
 */
function indexPick(words) {
  const best = new Map();
  for (const w of words) {
    for (const spelling of new Set([w.word, ...(w.otherSpellings ?? [])])) {
      const current = best.get(spelling);
      if (!current || w.rank < current.rank) best.set(spelling, w);
    }
  }
  return (spelling) => best.get(spelling) ?? null;
}

/**
 * The corpus counts of a word (`countWordUses`), as the quality checks count them (scripts/etl/qualityChecks.js
 * `naUseCounts`): な and の over its spelling and, when usually written in kana, its reading; する over its spelling
 * alone. A use counts for the word only when the index means this word: its token names the word's entry (#ent_seq)
 * or its reading, or names neither and `pick` (`indexPick`) gives this word for the spelling. 紅葉 (もみじ) gets
 * none of the する of 紅葉(#1578780) こうよう.
 */
function wordUses(uses, w, pick) {
  const usuallyKana = (w.senses[0]?.misc ?? []).includes('uk');
  const forms = [...new Set([w.word, usuallyKana || w.word === w.reading ? w.reading : null])].filter(
    (f) => f && (f.length >= 2 || HAN.test(f)),
  );
  const reading = katakanaToHiragana(w.reading);
  const means = (tag) => {
    if (tag.startsWith('#')) return Number(tag.slice(1)) === w.entSeq;
    if (tag.startsWith('r:')) return katakanaToHiragana(tag.slice(2)) === reading;
    return pick(tag.slice(2)) === w;
  };
  const sum = (map, of) => {
    let total = 0;
    for (const form of of) for (const [tag, count] of map.get(form) ?? []) if (means(tag)) total += count;
    return total;
  };
  return { na: sum(uses.na, forms), no: sum(uses.no, forms), suru: sum(uses.suru, [w.word]), arg: sum(uses.arg ?? new Map(), forms) };
}

/**
 * The conjugation class: `conjugationCode`, chosen between the dictionary's classes by the corpus counts `{ na, no,
 * suru }` (`wordUses`; see above).
 */
function conjugationWithUse(senses, { na = 0, no = 0, suru = 0, arg = 0 } = {}) {
  const code = conjugationCode(senses);
  const first = senses[0]?.pos ?? [];
  if (isAffix(first) || (code && code !== 'adj-na')) return code;
  // A noun's の is a possessive: a word the corpus often makes a subject or object (大人が, 秘密を) is not a の-adjective.
  const noun = arg >= NOUN_MIN_USES && NO_UNDER_NOUN * arg >= no;
  const takesNo = senses.some((s) => s.pos.includes('adj-no'));
  const usedWithNo = takesNo && !noun && no >= NO_MIN_USES && no >= NO_OVER_NA * na;
  if (code === 'adj-na') {
    if (first.includes('vs') && suru >= SURU_MIN_USES && suru >= SURU_OVER_NA * na) return 'vs';
    return usedWithNo ? 'adj-no' : 'adj-na';
  }
  // An expression first (疎か おろか "not to mention") is not classed by a later sense.
  if (first.includes('exp') || isGrammarPiece(first)) return null;
  const naMin = first.some((p) => p.startsWith('adv')) ? ADVERB_NA_MIN_USES : NA_MIN_USES;
  if (senses.some((s) => s.pos.includes('adj-na')) && na >= naMin) return usedWithNo ? 'adj-no' : 'adj-na';
  if (senses.slice(1).some((s) => s.pos.includes('vs')) && suru >= SURU_MIN_USES && suru >= no) return 'vs';
  return null;
}

const isCommon = (tags) => tags.some((t) => COMMON_PRIORITY_TAGS.has(t));

/**
 * Common JMdict words written with at least one kanji accepted by `isWantedKanji`.
 * One record per (common kanji spelling, preferred reading). Common words without a common kanji
 * spelling (する, とても, この, テレビ) get one kana-only record, for the sentence breakdown.
 *
 * Word ids are `ent_seq * 100 + spelling index` (KANA_SPELLING_INDEX for kana-only words): JMdict
 * sequence numbers are permanent, so ids survive rebuilds and can be referenced from user data.
 *
 * An entry without a common word may still give one less common word (`common: false`): see
 * EXTRA_MIN_USAGE, OPEN_POS (`accentWords`: Kanjium's headwords) and the kana-only filters above (isKanaOnlyOpen: loanwords and interjections). `corpusUsage` counts each headword in the example corpus (`countHeadwords`), `corpusUses`
 * how often each form is written with な, の or する (`countWordUses`, see `conjugationWithUse`).
 * Every word carries `forms`: all spellings and readings of its entry, for matching imported words, and `readings`:
 * which spellings each reading goes with (`readingRules`), for `buildWordForms`.
 */
function parseJmdictWords(xml, isWantedKanji, corpusUsage = new Map(), corpusUses = NO_USES, accentWords = new Set()) {
  const words = [];
  for (const rawBlock of xmlBlocks(xml, 'entry')) {
    const prioritized = rawBlock.includes('<ke_pri>') || rawBlock.includes('<re_pri>');
    const forms = [...rawBlock.matchAll(/<(?:keb|reb)>([^<]+)<\/(?:keb|reb)>/g)].map((m) => m[1]);
    const usageOf = (form) => corpusUsage.get(form) ?? 0;
    if (!prioritized && !forms.some((f) => usageOf(f) >= EXTRA_MIN_USAGE) && !isKanaOnlyInflecting(rawBlock) && !isKanaDescriptive(rawBlock) && !isOpenEntry(rawBlock, isWantedKanji, accentWords) && !isKanaOnlyOpen(rawBlock)) continue;
    const { entry } = parseXmlSync(replaceDtdEntities(rawBlock));
    const entSeq = Number(textOf(entry.ent_seq[0]));
    const readings = readingRules(entry);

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
        conjugation: CORPUS_CLASS,
        rank: priorityRank(kanjiPriority),
        priority: kanjiPriority,
        common: true,
        forms,
        readings,
      });
    });
    if (words.length > before) continue;

    const kanaWord = (kana, rank, common) => {
      const reading = textOf(kana.reb[0]);
      const applicable = sensesFor((s) => s.stagk.length === 0 && (s.stagr.length === 0 || s.stagr.includes(reading)));
      if (applicable.length === 0) return null;
      const grammar = isGrammarPiece(applicable[0].pos) || KANA_EXPRESSIONS_WITHOUT_CLASS.has(reading);
      // The example corpus tags kana words by their (rare) kanji spelling: いる as 居る.
      const otherSpellings = (entry.k_ele ?? []).map((k) => textOf(k.keb[0]));
      const conjugation = common ? CORPUS_CLASS : conjugationCode(applicable);
      return {
        id: entSeq * 100 + KANA_SPELLING_INDEX,
        entSeq,
        word: reading,
        reading,
        senses: applicable,
        conjugation: grammar ? null : conjugation,
        rank,
        priority: (kana.re_pri ?? []).map(textOf),
        common,
        otherSpellings,
        forms,
        readings,
      };
    };

    // No common kanji spelling: a common word written in kana (or with no kanji at all).
    const kana = (entry.r_ele ?? []).find(
      (r) => isCommon((r.re_pri ?? []).map(textOf)) && /^[ぁ-ゖァ-ヺー]+$/.test(textOf(r.reb[0])),
    );
    const common = kana ? kanaWord(kana, priorityRank((kana.re_pri ?? []).map(textOf)), true) : null;
    // No kanji spelling of the entry made it into the words as a common word, so the reading JMdict marks common is the
    // word: every kanji spelling search-only (sK, rK: いけない), one with a kanji the app lacks (嘘), or only uncommon
    // spellings (いらっしゃる). It keeps the id it had as a less common word: the kana-only one, or its best kanji
    // spelling's when it was stored under that (脅える, with its kanji links), so user data pointing at it still does.
    // An entry with a common kanji spelling never gets here (it continued above), so there is no duplicate.
    if (common) {
      const stored = extraWord(entry, entSeq, isWantedKanji, usageOf, sensesFor, kanaWord);
      if (stored && stored.id !== common.id && stored.reading === common.reading) {
        words.push({
          ...stored,
          conjugation: CORPUS_CLASS,
          rank: common.rank,
          common: true,
          forms,
          readings,
        });
      } else {
        words.push(common);
        // Its kanji spelling is read otherwise than the common reading (軟派 なんぱ, ナンパ is the common one): the row it
        // had stays as it was, so its id and kanji links do.
        if (stored && stored.id !== common.id) words.push({ ...stored, forms, readings });
      }
      continue;
    }

    const extra = extraWord(entry, entSeq, isWantedKanji, usageOf, sensesFor, kanaWord);
    if (extra) words.push({ ...extra, forms, readings });
  }
  // The corpus's classes last: a shared spelling's uses go to the word the index means (`wordUses`).
  const pick = indexPick(words);
  for (const w of words) if (w.conjugation === CORPUS_CLASS) w.conjugation = conjugationWithUse(w.senses, wordUses(corpusUses, w, pick));
  return words;
}

/** Each reading of a parsed entry with the spellings it goes with: `restr` (re_restr, empty = all), `nokanji`. */
function readingRules(entry) {
  return (entry.r_ele ?? []).map((r) => ({
    reading: textOf(r.reb[0]),
    restr: (r.re_restr ?? []).map(textOf),
    nokanji: Boolean(r.re_nokanji),
  }));
}

/** Whether JMdict lets `rule` (a reading of the entry, `readingRules`) read `spelling`. */
function readsSpelling(rule, spelling) {
  return !rule.nokanji && (rule.restr.length === 0 || rule.restr.includes(spelling));
}

const VOWEL_ROWS = [
  ['あ', 'あかさたなはまやらわがざだばぱゃ'],
  ['い', 'いきしちにひみりぎじぢびぴ'],
  ['う', 'うくすつぬふむゆるぐずづぶぷゔゅ'],
  ['え', 'えけせてねへめれげぜでべぺ'],
  ['お', 'おこそとのほもよろをごぞどぼぽょ'],
];
const VOWEL_OF = new Map(VOWEL_ROWS.flatMap(([vowel, kana]) => Array.from(kana, (ch) => [ch, vowel])));
const SAME_SOUND = new Map([...Array.from('ぁぃぅぇぉ', (ch, i) => [ch, 'あいうえお'[i]]), ['ぢ', 'じ'], ['づ', 'ず']]);

/**
 * How a reading sounds, for comparing two readings of one entry: in hiragana, small vowels written full size, ぢ and づ
 * as じ and ず, and a long vowel written one way (ー, おう and えい as おお and ええ): ケータイ and けいたい, ビミョー and
 * びみょう, すこしづつ and すこしずつ sound alike.
 */
function readingSound(text) {
  let vowel = null;
  let out = '';
  for (const raw of katakanaToHiragana(text)) {
    let ch = SAME_SOUND.get(raw) ?? raw;
    if (ch === 'ー' && vowel) ch = vowel;
    else if ((ch === 'う' && vowel === 'お') || (ch === 'い' && vowel === 'え')) ch = vowel;
    out += ch;
    vowel = VOWEL_OF.get(ch) ?? (ch === 'ー' ? vowel : null);
  }
  return out;
}

/**
 * Whether the reading `form` may stand for `spelling`: some reading of the entry (`readings`, `readingRules`) that
 * sounds the same (`readingSound`) reads it. ダメ is re_nokanji, but it is だめ in katakana, and だめ reads 駄目
 * (ビミョー, びみょう, 微妙 likewise); が reads only 画 (re_restr), so it never stands for 絵.
 */
function readingFits(readings, form, spelling) {
  const sound = readingSound(form);
  return readings.some((r) => readingSound(r.reading) === sound && readsSpelling(r, spelling));
}

/**
 * The word_forms rows: every spelling and reading of each entry (`forms`), pointing at one word of the entry it can
 * stand for. A form goes to the word it spells. Else a reading goes to the entry's main word (lowest rank), unless
 * JMdict restricts it (re_restr, re_nokanji): then to the first word whose spelling it may stand for (`readingFits`),
 * else to the entry's kana-only word, which any reading may stand for, else nowhere (は reads 羽根's entry only as
 * 羽, so it never points at 羽根). A spelling without a word of its own goes to the main word when they share a
 * reading, else to a word that shares one, else to the main word (a variant spelling, kept for matching imported words).
 */
function buildWordForms(words) {
  const byEntry = new Map();
  for (const w of words) {
    if (!byEntry.has(w.entSeq)) byEntry.set(w.entSeq, []);
    byEntry.get(w.entSeq).push(w);
  }
  const forms = [];
  for (const entryWords of byEntry.values()) {
    const ordered = [...entryWords].sort((a, b) => a.rank - b.rank || a.id - b.id);
    const readings = entryWords.find((w) => w.readings)?.readings ?? [];
    const rules = new Map(readings.map((r) => [r.reading, r]));
    const isKanaWord = (w) => w.id % 100 === KANA_SPELLING_INDEX;
    for (const form of new Set(entryWords.flatMap((w) => w.forms ?? []))) {
      const rule = rules.get(form);
      const target =
        entryWords.find((w) => w.word === form) ??
        (!rule
          ? ordered.find((w) => rules.has(w.reading) && readsSpelling(rules.get(w.reading), form)) ?? ordered[0]
          : rule.nokanji || rule.restr.length > 0
            ? ordered.find((w) => !isKanaWord(w) && readingFits(readings, form, w.word)) ?? ordered.find(isKanaWord)
            : ordered[0]);
      if (target) forms.push({ form, wordId: target.id });
    }
  }
  return forms;
}

/**
 * Every reading of each entry that restricts one (re_restr or re_nokanji), from the raw XML: `{ entSeq, reading,
 * restr, nokanji }`. The build's entry rule `formsRespectRestrictions` (etl/validate.js) checks word_forms against
 * them, apart from `buildWordForms`.
 */
function readingRestrictions(xml) {
  const found = [];
  for (const block of xmlBlocks(xml, 'entry')) {
    if (!block.includes('<re_restr>') && !block.includes('<re_nokanji')) continue;
    const entSeq = Number(/<ent_seq>(\d+)<\/ent_seq>/.exec(block)?.[1]);
    for (const r of block.matchAll(/<r_ele>([^]*?)<\/r_ele>/g)) {
      const reading = /<reb>([^<]+)<\/reb>/.exec(r[1])?.[1];
      const restr = [...r[1].matchAll(/<re_restr>([^<]+)<\/re_restr>/g)].map((m) => m[1]);
      if (reading) found.push({ entSeq, reading, restr, nokanji: r[1].includes('<re_nokanji') });
    }
  }
  return found;
}

/**
 * The one less common word of an entry without a common word: its best kanji spelling (ranked by
 * JMdict first, then the most used), or its kana when usually written in kana or no kanji spelling fits.
 */
function extraWord(entry, entSeq, isWantedKanji, usageOf, sensesFor, kanaWord) {
  const isKana = (r) => /^[ぁ-ゖァ-ヺー]+$/.test(textOf(r.reb[0]));
  const usuallyKana = sensesFor(() => true)[0]?.misc.includes('uk') ?? false;
  const spellings = (entry.k_ele ?? [])
    .map((k, index) => ({
      index,
      word: textOf(k.keb[0]),
      ranked: (k.ke_pri ?? []).length > 0,
      priority: (k.ke_pri ?? []).map(textOf),
      avoided: (k.ke_inf ?? []).map(textOf).some((i) => AVOIDED_SPELLING.has(i)),
    }))
    .filter((k) => !k.avoided && Array.from(k.word).some(isWantedKanji))
    .sort((a, b) => Number(b.ranked) - Number(a.ranked) || usageOf(b.word) - usageOf(a.word) || a.index - b.index);

  if (!usuallyKana) {
    for (const spelling of spellings) {
      const reading = (entry.r_ele ?? []).find((r) => {
        if (r.re_nokanji) return false;
        const restrictions = (r.re_restr ?? []).map(textOf);
        return restrictions.length === 0 || restrictions.includes(spelling.word);
      });
      const senses = sensesFor((s) => s.stagk.length === 0 || s.stagk.includes(spelling.word));
      if (!reading || senses.length === 0) continue;
      return {
        id: entSeq * 100 + spelling.index,
        entSeq,
        word: spelling.word,
        reading: textOf(reading.reb[0]),
        senses,
        conjugation: conjugationCode(senses),
        rank: EXTRA_RANK,
        priority: spelling.priority,
        common: false,
      };
    }
  }
  const kana =
    (entry.r_ele ?? []).find((r) => (r.re_pri ?? []).length > 0 && isKana(r)) ?? (entry.r_ele ?? []).find(isKana);
  return kana ? kanaWord(kana, EXTRA_RANK, false) : null;
}

/**
 * The entries whose reading JMdict marks common and writes in kana: `{ entSeq, reading }`, the reading
 * `parseJmdictWords` makes the entry's common kana word of when no common kanji spelling of it is kept. The build's
 * entry rule (etl/validate.js) checks that every one of them has a common word.
 */
function commonKanaReadings(xml) {
  const found = [];
  for (const block of xmlBlocks(xml, 'entry')) {
    if (!block.includes('<re_pri>')) continue;
    const entSeq = Number(/<ent_seq>(\d+)<\/ent_seq>/.exec(block)?.[1]);
    for (const r of block.matchAll(/<r_ele>([^]*?)<\/r_ele>/g)) {
      const reading = /<reb>([^<]+)<\/reb>/.exec(r[1])?.[1];
      const tags = [...r[1].matchAll(/<re_pri>([^<]+)<\/re_pri>/g)].map((m) => m[1]);
      if (reading && isCommon(tags) && /^[ぁ-ゖァ-ヺー]+$/.test(reading)) {
        found.push({ entSeq, reading });
        break;
      }
    }
  }
  return found;
}

/**
 * The spellings of every JMdict entry with a sense marked as a proverb (kanji and kana) or as an idiomatic expression
 * (kanji only: 鬼に金棒 is one, and many Tatoeba proverbs are filed only as idioms), not only the words the dictionary
 * keeps. The example-sentence score marks a line that is (most of) one (docs/example-sentences.md 3.1).
 */
function proverbSpellings(xml) {
  const proverb = new Set();
  const idiom = new Set();
  for (const block of xmlBlocks(xml, 'entry')) {
    const isProverb = block.includes('<misc>&proverb;</misc>');
    if (!isProverb && !block.includes('<misc>&id;</misc>')) continue;
    for (const m of block.matchAll(/<(keb|reb)>([^<]+)<\/(?:keb|reb)>/g)) {
      if (isProverb) proverb.add(m[2]);
      else if (m[1] === 'keb') idiom.add(m[2]);
    }
  }
  return { proverb, idiom };
}

module.exports = { conjugationWithUse, wordUses, indexPick, buildWordForms, commonKanaReadings, parseJmdictWords, readingFits, readingRestrictions, readingSound, proverbSpellings, priorityRank, conjugationCode, KANA_SPELLING_INDEX, EXTRA_RANK };
