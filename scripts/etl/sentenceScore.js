'use strict';

/**
 * The example-sentence quality score (docs/example-sentences.md 3): one number per corpus line, 0-100, that says how
 * good a line is to show a learner, plus a bit per reason (`flags`) and a hard filter for violence and sex.
 * Pure: no learner data, no randomness, nothing specific to the Tanaka B lines (a Tatoeba sentence scores the same way,
 * with the owner, tags and reviews added through `extra`).
 *
 *   quality = clamp(base + checked - signal points - hardWord * min(3, hard words), 0, 100)
 *
 * Harsh lines and proverbs are ranked lower, never removed (the learner's decision, 19 November 2026); only violence
 * and sex are dropped. Casual commands (行ってくれ, 起きろ) keep a small penalty: they come up in videos.
 */
const SENTENCE_SCORE = {
  base: 70,
  /** A line with a checked (~) word in the corpus. */
  checked: 5,
  /** Each hard word, at most `hardWordsMax`: linked words outside the most used `hardRank`, words and kanji the dictionary lacks. */
  hardWord: 8,
  hardWordsMax: 3,
  hardRank: 5000,
  fragment: 30,
  noPredicate: 25,
  jmdictProverb: 35,
  englishSaying: 15,
  classical: 10,
  englishTooLong: 15,
  /** The English counts as too long above this many characters per Japanese character, on a line this short. */
  englishLongRatio: 6,
  englishLongMaxLength: 12,
  noGloss: { short: 15, long: 5, shortMaxLength: 12 },
  insult: 25,
  mild: 8,
  /** 〜てくれ, 〜ろ: kept (the learner hears them in videos), only a little lower. */
  command: 5,
  twoSentences: 15,
  dialogue: 15,
  latin: 15,
  englishTooShort: 10,
  englishShortRatio: 0.9,
  name: 5,
  /** Over `over` characters: `base` plus 1 a character beyond, up to `cap`; from `near` characters: `nearPenalty`. */
  long: { over: 30, base: 10, cap: 25, near: 24, nearPenalty: 3 },
  /**
   * Tatoeba signals (docs/tatoeba.md 5), passed in `extra` by `tatoebaExtra` with the same scale. The proverb tag counts
   * as much as the JMdict proverb rule (`jmdictProverb`) and only when that rule did not fire.
   */
  tatoeba: {
    /** The line's owner is a native speaker of Japanese (bonus; not on top of a checked word). */
    nativeOwner: 5,
    /** At least one "ok" review and no "not ok" (bonus). */
    reviewedOk: 5,
    /** A "not ok" review from anyone: ranked lower, never dropped (the learner's decision, 19 November 2026). */
    reviewedBad: 20,
    /** A tag that asks for a check or a change (`CHECK_TAGS`). */
    needsCheck: 10,
    /**
     * A learner's own Japanese: the owner is known and not a native speaker, the line is an original (`base` 0), and no
     * one has reviewed it "ok" (T4: such lines read a little stiffer than translations made by native speakers).
     */
    learnerOriginal: 5,
    /** A tag that says the line is not a modern everyday sentence (`ODD_TAGS`: not a sentence, old kana, the Bible...). */
    oddTag: 15,
    /** A line about Tatoeba itself (タトエバ, Tatoeba): the site's in-jokes and contributor notes. */
    aboutTatoeba: 20,
  },
};

/** Tatoeba tags (lower case, as `parseTags` gives them) that mark a proverb or saying; "idiom" is not one. */
const PROVERB_TAGS = new Set(['proverb', 'translated proverb', 'translated-proverb', 'saying']);
/** Tags that ask for a check or a change of the sentence. */
const CHECK_TAGS = new Set(['@needs native check', '@check translation', '@change', '@check']);
/** Tags for lines that are not a modern everyday sentence ("old-fashioned" is not one: those lines read fine). */
const ODD_TAGS = new Set([
  'not a sentence',
  'non-sentence',
  'incomplete sentence',
  'possibly unnatural',
  'extra-long sentence',
  'old kana',
  'classical japanese (bungo)',
  'archaic',
  'from the bible',
  'bible',
  'haiku',
  'poetry',
]);
const ABOUT_TATOEBA = /タトエバ|tatoeba/i;

/** The length band the selection uses, in characters, and the length it prefers inside it. */
const BAND = { min: 8, max: 30, target: 16 };

/** Sentences kept per word: N5-N4 words (the word's own `vocab_jlpt`) get more. */
const SENTENCES_PER_WORD = { easy: 12, other: 4 };
const EASY_LEVELS = new Set([4, 5]);

/**
 * `flags` bits, one per reason. Violence and sex never reach the table. `ai` (256) is not a score reason: it marks a line
 * written by an AI for a word with no corpus sentence (`scripts/etl/aiSentences.js`; the app's `FLAG_AI`,
 * utils/exampleRanking.ts), shown only as that word's example.
 */
const FLAGS = { proverb: 1, insult: 2, command: 4, fragment: 8, twoSentences: 16, doubtfulEnglish: 32, name: 64, latin: 128, ai: 256 };

/** The longest line stored, in characters (code points, `Array.from(text).length`; SQLite's `length()` agrees). */
const MAX_STORED_LENGTH = 100;

const KANJI = /\p{Script=Han}/u;
const KATA = /[ァ-ヺー]/;
const FINAL_PARTICLES = ['かしら', 'かな', 'よね', 'わよ', 'のよ', 'よ', 'ね', 'な', 'わ', 'ぞ', 'ぜ', 'さ', 'の', 'か'];
const PREDICATE_POS = /^(v|adj-i|adj-ix|cop|aux-v|aux-adj)/;
const FUNCTION_POS = /^(prt|aux|aux-v|cop|conj|pn|exp)$/;

// The hard filter, with the known false friends removed first.
const VIOLENCE_JA_OK = /殺到|殺菌|殺虫|忙殺|息を殺|相殺|黙殺|笑殺|悩殺/g;
const VIOLENCE_JA = /殺|処刑|拷問|強姦|撃たれ|射殺|銃撃|襲撃|虐待|暴行|刺し殺|首を絞め|首吊り/;
const VIOLENCE_EN_OK = /kill(ing|ed)? time|dressed to kill|kill two birds|painkill|insecticide|pesticide/gi;
const VIOLENCE_EN =
  /\b(kill\w*|murder\w*|assassinat\w*|suicide|stab(bed|bing)?|shot (him|her|me|them|dead|himself)|tortur\w*|execut(ed|ion)|strangl\w*|massacre\w*|slaughter\w*|behead\w*|corpse|rape\w*)\b/i;
const SEX_JA = /セックス|エッチ|エロ|売春|娼婦|性交|屍姦|セクシ|ヌード|童貞|処女|中出し|初体験|愛をかわ|ノーパン|ポルノ|乳房|(?<!\p{Script=Han})性的/u;
const SEX_EN =
  /\b(sex|sexual\w*|sexy|make love|making love|erotic|porn\w*|prostitut\w*|whore\w*|virgin\w*|orgasm\w*|nude|intercourse|ejaculat\w*|condom\w*|lust\w*|necrophil\w*)\b/i;

// Register: insults and rude words (奴 but not 奴隷), milder ones, and plain commands.
const INSULT_JA = /奴(?!隷)|馬鹿(?!げ)|ばか(?!げ|り)|バカ|阿呆|あほ|アホ|てめえ|てめぇ|貴様|クソ|畜生|ちくしょう|黙れ|間抜け|野郎|陰険|卑屈|うせろ|くたばれ/;
const MILD_JA = /馬鹿げ|ばかげ|お前|おまえ|ざます|おくれ$/;
const COMMAND_OK = /(これ|それ|あれ|どれ|だけ|っけ|まえ|ええ|いえ|うえ|かれ|だれ|誰)$/;
const COMMAND = /(ろ|くれ|[けげせべめれえ])$/;
const CLASSICAL = /(かな|けり|なり|べし|ざる|ぬ|得る|得ない|あり|たり)$/;
// English that reads like a saying rather than a translation.
const SAYING_EN =
  /\b(is better than|as the saying goes|they say|many a|he who|every \w+ has|no \w+ without|is the mother of|makes perfect|is thicker than|one man's|the early bird|a fox|kills? a cat|is known by|a spade|sinking ship|happy is|blessed is|better late than|out of sight|first come|birds of a feather|too many cooks|a stitch in time|haste makes|look before you leap|where there'?s a will|actions speak|the pen is mightier|easy come|a rolling stone|all that glitters|every cloud|a bird in the hand|honesty is the best|time is money)\b/i;

const NOT_A_SENTENCE_END = /(ように|ために|のに|ないと|けど|ので)$/;
const END_PUNCTUATION = /[。！？!?…]+$/;

/** Text for comparing lines and proverbs: width folded, punctuation and spaces gone. */
const fold = (text) => text.normalize('NFKC').replace(/[。、！？!?.,「」『』\s…・]/g, '');

/**
 * Two lines with the same key are one sentence for the learner (誰かいる？ and 誰かいるの？): NFKC, punctuation and
 * spaces removed, final よね かな よ ね の わ な ぞ さ removed.
 */
function nearDuplicateKey(japanese) {
  return japanese
    .normalize('NFKC')
    .replace(/[。、！？!?「」『』\s・…]/g, '')
    .replace(/(よね|かな|よ|ね|の|わ|な|ぞ|さ)+$/, '');
}

/** A spelling indexed by its first four UTF-16 units, so a line is checked at each position, not against every one. */
function spellingIndex(spellings) {
  const index = new Map();
  for (const spelling of spellings) {
    const text = fold(spelling);
    if (Array.from(text).length < 4) continue;
    const key = text.slice(0, 4);
    if (!index.has(key)) index.set(key, new Set());
    index.get(key).add(text);
  }
  return index;
}

/**
 * JMdict's proverbs (4 or more characters, folded) and idioms: a line is marked when it contains a proverb, or when an
 * idiom is most of it (`IDIOM_COVERAGE`; many idioms are everyday phrases that sit inside good sentences).
 */
function proverbIndex(proverbs, idioms = []) {
  return { proverbs: spellingIndex(proverbs), idioms: spellingIndex(idioms) };
}

/** The share of a line an idiom has to make up for the line to count as that idiom. */
const IDIOM_COVERAGE = 0.6;

function containsSpelling(text, index, minCoverage) {
  for (let i = 0; i + 4 <= text.length; i += 1) {
    const found = index.get(text.slice(i, i + 4));
    if (found) for (const spelling of found) if (text.startsWith(spelling, i) && spelling.length >= minCoverage * text.length) return true;
  }
  return false;
}

function containsProverb(japanese, index) {
  if (!index) return false;
  const text = fold(japanese);
  return containsSpelling(text, index.proverbs, 0) || containsSpelling(text, index.idioms, IDIOM_COVERAGE);
}

const stem = (word) => {
  const letters = word.toLowerCase().replace(/[^a-z]/g, '');
  const match = /^(.{3,}?)(ing|ed|es|s)$/.exec(letters);
  return match ? match[1] : letters;
};
const GLOSS_STOP = new Set(['to', 'be', 'the', 'a', 'an', 'of', 'in', 'on', 'one', 'someth', 'someone', 'do', 'make', 'get', 'have', 'take', 'go', 'esp', 'etc', 'eg', 'e', 'g', 'usu', 'oneself', 'up', 'out', 'with', 'for', 'at', 'by', 'or', 'and', 'is', 'thing']);

/** The crude word stems of a word's JMdict glosses (`senses` as the ETL keeps them), for matching the English. */
function glossStems(senses) {
  const out = new Set();
  for (const sense of senses) {
    for (const gloss of sense.glosses) {
      for (const piece of gloss.replace(/\([^)]*\)/g, ' ').split(/[\s\-/,;]+/)) {
        const s = stem(piece);
        if (s.length >= 3 && !GLOSS_STOP.has(s)) out.add(s);
      }
    }
  }
  return out;
}

/** Final particles taken off the end, and what is left. */
function stripEnd(text) {
  let core = text.normalize('NFKC').replace(/[。！？!?…」]+$/u, '');
  let stripped = '';
  for (let changed = true; changed; ) {
    changed = false;
    for (const particle of FINAL_PARTICLES) {
      if (core.length > particle.length + 1 && core.endsWith(particle)) {
        stripped = particle + stripped;
        core = core.slice(0, -particle.length);
        changed = true;
        break;
      }
    }
  }
  return { core, stripped };
}

function violenceOrSex(japanese, english) {
  const reasons = [];
  if (VIOLENCE_JA.test(japanese.replace(VIOLENCE_JA_OK, '')) || VIOLENCE_EN.test(english.replace(VIOLENCE_EN_OK, ''))) {
    reasons.push('violence');
  }
  if (SEX_JA.test(japanese) || SEX_EN.test(english.replace(/naked eye/gi, ''))) reasons.push('sex');
  return reasons;
}

/**
 * Scores one sentence.
 *
 * `sentence`: { japanese, english, words: [{ surface, usageRank, pos, glosses }], unknownWords, checked, extra }
 *   `usageRank`: the word's place among the corpus's used words (1 = most used; undefined = never used);
 *   `pos`: JMdict codes; `glosses`: Set of gloss stems (`glossStems`); `unknownWords`: words and kanji the dictionary
 *   lacks; `extra`: { points, flags } from a source with more to say (Tatoeba tags and reviews).
 * `context`: { proverbs } from `proverbIndex`.
 *
 * Returns { quality, flags, filtered, reasons }: `filtered` when violence or sex (the line is not stored).
 */
function scoreSentence(sentence, context = {}) {
  const W = SENTENCE_SCORE;
  const { japanese, english, words = [], unknownWords = 0, checked = false, extra = {} } = sentence;
  const length = Array.from(japanese).length;
  let points = 0;
  let flags = extra.flags ?? 0;

  const reasons = violenceOrSex(japanese, english);

  // Shape: a line that is not a sentence.
  const { core, stripped } = stripEnd(japanese);
  const question = /[？?]$/.test(japanese);
  const last = core.slice(-1);
  const hasPredicate = words.some((w) => (w.pos ?? []).some((p) => PREDICATE_POS.test(p)));
  const nominalEnd = KANJI.test(last) || KATA.test(last) || /[0-9０-９]/.test(last);
  const particleEnd =
    /(に|で|を|へ|より|まで|と|が|は|から)$/.test(core) &&
    (/までに$/.test(core) || /[\p{Script=Han}ァ-ヺー0-9]/u.test(core.slice(-2, -1)) || /(を|より)$/.test(core));
  if (!question && particleEnd && !NOT_A_SENTENCE_END.test(core)) {
    points += W.fragment;
    flags |= FLAGS.fragment;
  } else if (!question && nominalEnd && !hasPredicate && !/[よねさ]/.test(stripped)) {
    points += W.noPredicate;
    flags |= FLAGS.fragment;
  }
  if (/[。！？!?].+/.test(japanese.replace(END_PUNCTUATION, ''))) {
    points += W.twoSentences;
    flags |= FLAGS.twoSentences;
  }
  if (/[「『]/.test(japanese)) {
    points += W.dialogue;
    flags |= FLAGS.twoSentences;
  }
  if (/[A-Za-zＡ-Ｚａ-ｚ]/.test(japanese) || /・・|…/.test(japanese)) {
    points += W.latin;
    flags |= FLAGS.latin;
  }

  // Proverbs and sayings.
  if (containsProverb(japanese, context.proverbs)) {
    points += W.jmdictProverb;
    flags |= FLAGS.proverb;
  }
  if (SAYING_EN.test(english)) {
    points += W.englishSaying;
    flags |= FLAGS.proverb;
  }
  if (CLASSICAL.test(core)) {
    points += W.classical;
    flags |= FLAGS.proverb;
  }

  // Register.
  if (INSULT_JA.test(japanese)) {
    points += W.insult;
    flags |= FLAGS.insult;
  } else if (MILD_JA.test(core) || MILD_JA.test(japanese)) {
    points += W.mild;
  }
  if (COMMAND.test(core) && !COMMAND_OK.test(core) && !question) {
    points += W.command;
    flags |= FLAGS.command;
  }

  // The translation: does it say what the words say?
  const englishStems = new Set(english.split(/[\s\-,.;:!?"'()]+/).map(stem).filter(Boolean));
  const checkable = words.filter((w) => !(w.pos ?? []).every((p) => FUNCTION_POS.test(p)) && (w.glosses?.size ?? 0) > 0);
  const hits = checkable.filter((w) =>
    [...w.glosses].some(
      (g) => englishStems.has(g) || [...englishStems].some((e) => Math.min(e.length, g.length) >= 4 && (e.startsWith(g) || g.startsWith(e))),
    ),
  ).length;
  if (checkable.length >= 2 && hits === 0) {
    points += length <= W.noGloss.shortMaxLength ? W.noGloss.short : W.noGloss.long;
    flags |= FLAGS.doubtfulEnglish;
  }
  const ratio = english.length / Math.max(1, length);
  if (ratio > W.englishLongRatio && length <= W.englishLongMaxLength) {
    points += W.englishTooLong;
    flags |= FLAGS.doubtfulEnglish;
  }
  if (ratio < W.englishShortRatio) {
    points += W.englishTooShort;
    flags |= FLAGS.doubtfulEnglish;
  }

  // Names: a katakana run that no linked word covers (Tanaka's Tom, Meg, Jones).
  const covered = words.map((w) => w.surface).join(' ');
  if ((japanese.match(/[ァ-ヺ][ァ-ヺー]+/g) ?? []).some((run) => !covered.includes(run))) {
    points += W.name;
    flags |= FLAGS.name;
  }

  // Length: best inside the band; a long line costs more the longer it is.
  if (length > W.long.over) points += W.long.base + Math.min(W.long.cap - W.long.base, length - W.long.over);
  else if (length > W.long.near) points += W.long.nearPenalty;

  // Level: words outside the most used, or the dictionary lacks.
  const hard = unknownWords + words.filter((w) => !w.usageRank || w.usageRank > W.hardRank).length;
  points += W.hardWord * Math.min(W.hardWordsMax, hard);

  const quality = Math.max(0, Math.min(100, Math.round(W.base + (checked ? W.checked : 0) - points - (extra.points ?? 0))));
  return { quality, flags, filtered: reasons.length > 0, reasons };
}

/**
 * The Tatoeba signals of one line as `scoreSentence`'s `extra` ({ points, flags }; points are subtracted from the
 * score, so a bonus is negative). `signals`: { tags: [lower-case tags], nativeOwner, learnerOwner (the owner is known
 * and not a native speaker), original (`base` 0), checked (a ~ word in the index), review: { up, down } | undefined,
 * japanese }. `context`: { proverbs } as for `scoreSentence`.
 */
function tatoebaExtra(signals, context = {}) {
  const W = SENTENCE_SCORE.tatoeba;
  const { tags = [], nativeOwner = false, learnerOwner = false, original = false, checked = false, review, japanese } = signals;
  let points = 0;
  let flags = 0;
  if (tags.some((t) => PROVERB_TAGS.has(t)) && !containsProverb(japanese, context.proverbs)) {
    points += SENTENCE_SCORE.jmdictProverb;
    flags |= FLAGS.proverb;
  }
  if (nativeOwner && !checked) points -= W.nativeOwner;
  if (review && review.down > 0) points += W.reviewedBad;
  else if (review && review.up > 0) points -= W.reviewedOk;
  if (tags.some((t) => CHECK_TAGS.has(t))) points += W.needsCheck;
  if (learnerOwner && original && !(review?.up > 0)) points += W.learnerOriginal;
  if (tags.some((t) => ODD_TAGS.has(t))) points += W.oddTag;
  if (ABOUT_TATOEBA.test(japanese ?? '')) points += W.aboutTatoeba;
  return { points, flags };
}

module.exports = {
  SENTENCE_SCORE,
  PROVERB_TAGS,
  CHECK_TAGS,
  ODD_TAGS,
  tatoebaExtra,
  containsProverb,
  BAND,
  MAX_STORED_LENGTH,
  SENTENCES_PER_WORD,
  EASY_LEVELS,
  FLAGS,
  scoreSentence,
  nearDuplicateKey,
  proverbIndex,
  glossStems,
  fold,
};
