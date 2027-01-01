import type { FuriganaSegment, Word } from '@/types/kanji';
import { saidAfter } from '@/utils/collocations';
import { deinflect, matchesConjugation, OLD_ADVERB, PLACED_SPOKEN } from '@/utils/deinflect';
import { GRAMMAR, GRAMMAR_BY_TEXT, GRAMMAR_MAX_LENGTH, KE_COUNTER, KE_OF, VOLITIONAL_TTO, type GrammarEntry } from '@/utils/grammar';
import { usuallyKana } from '@/utils/grammarNotes';
import {
  copulaAfterPredicate,
  fires,
  FULL_KANA,
  hasKanji,
  isKanji,
  KANSAI_COPULA_FORMS,
  keepsMatch,
  loanwordShaped,
  mayEndSpoken,
  meetsCondition,
  overlaps,
  PUNCTUATION,
  READS_AS_SPEECH,
  roughMae,
  spokenEnding,
  SPAN_PHASES,
  SPEECH_IN_KATAKANA,
  speechContext,
  stressedInside,
  unread,
  vowelOf,
  type FormContext,
} from '@/utils/spokenForms';
import { toHiragana, type Morpheme } from '@/utils/parse/lattice';
import { annotatePieces, type CoarsePos, type ParticleRole } from '@/utils/parse/roles';
import { unidicProperNoun, withUnidicNames } from '@/utils/parse/unidicNames';
import { isSoundShape, markSounds } from '@/utils/sounds';

/**
 * Sentence breakdown: splits Japanese text into dictionary words (conjugations undone), grammar pieces
 * and unknown parts. Every possible split is scored and the best one wins (dynamic programming over
 * character positions): longer pieces beat shorter ones, common words beat rare ones, a word matched
 * by its spelling beats one matched by its reading, and unknown text costs.
 *
 * Two phases so the dictionary can be queried once: `breakdownTerms` lists every term that could
 * matter, then `breakDownSentence` runs with the words found for them.
 */

/** Longest piece considered, in characters. */
const MAX_PIECE = 16;

export interface WordMatch {
  word: Word;
  /** From the dictionary form to the text, e.g. ['Negative', 'Past']. */
  steps: string[];
}

/** A reading the text gave that is not the dictionary's (運命 sung さだめ, usually うんめい); see utils/readingHints.ts. */
export interface SungReading {
  text: string;
  reading: string;
  /** What the dictionary reads it as, in hiragana. */
  usual: string;
}

/**
 * A person's name from the names dictionary (JMnedict, Onigi Reader only; docs/pc-sources.md V11). It is an `unknown`
 * piece that carries this, so everything that treats an unknown piece as "not a dictionary word" still does: a name
 * is not a word to learn, for or against comprehension, and its furigana is a guess.
 */
export interface NameInfo {
  /** Its readings in hiragana, the likeliest first (empty for katakana names). */
  readings: string[];
  /** JMnedict's name types: surname, given, fem, masc, person. */
  kinds: string[];
}

/**
 * What the morphological analysis says about a piece (only with `hybrid`, docs/breakdown.md 6.5): the part of speech of
 * its first morpheme, and for a particle or the copula what it does there (が as subject `case`, が "but" `conj`); and
 * `cut`, which marks a word whose edge falls inside a morpheme (docs/breakdown.md 7.6).
 */
export interface PieceAnalysis {
  pos?: CoarsePos;
  role?: ParticleRole;
  /** A word piece that starts or ends inside a morpheme of the analysis: the two analysers disagree about the split. */
  cut?: true;
}

/** A piece of a broken-down sentence; `start` is where it begins in the text, in UTF-16 units (as `text.slice`). */
export type Piece =
  | ({
      kind: 'word';
      text: string;
      start: number;
      match: WordMatch;
      furigana: FuriganaSegment[];
      /** Other dictionary words that fit exactly the same text, best first. */
      alternatives: WordMatch[];
      /** The words around it say which word and meaning this is (`utils/wordContext.ts`); that meaning is the word's first. */
      settled?: true;
      /** With `settled`: the likeliest word or meaning, which the line does not prove; shown, never asked. */
      doubted?: true;
      /** The kana may as well be cut another way, inside a common word: shown, never asked (`contestedCuts`). */
      contested?: true;
      sung?: SungReading[];
      /** What this word does at the end of the sentence, as the card names it (`utils/endings.ts`: な "don't …!"). */
      ending?: string;
      /** A て-form that asks (見て！), or that a helper goes on from (して|おります): no "… and" (`utils/endings.ts`). */
      teUse?: 'asks' | 'helped' | 'needless' | 'may';
      /** The noun or verb of a set phrase (気になる), with the phrase's meaning (services/db/breakdown.ts). */
      idiom?: string;
    } & PieceAnalysis)
  | ({ kind: 'grammar'; text: string; start: number; grammar: GrammarEntry; furigana: FuriganaSegment[]; sung?: SungReading[] } & PieceAnalysis)
  | ({
      kind: 'unknown';
      text: string;
      start: number;
      furigana: FuriganaSegment[];
      sung?: SungReading[];
      name?: NameInfo;
      /** A sound, not a word: a gasp, grunt, scream or stutter (うっ, んー, ギャアアア, ど… どうして; utils/sounds.ts). */
      sound?: true;
    } & PieceAnalysis)
  | { kind: 'punctuation'; text: string; start: number };

const KATAKANA = /[ァ-ヺー・]/;
/** Kana that only lengthen or cut off the word before (ええっ, まじかー). */
const EMPHASIS = /^[っッー]+$/;
/** Small hiragana vowels that draw out the word before (ちょっとぉ, けどぉ, だぜぇ). */
const DRAWN_OUT = /^[ぁぃぅぇぉ]+[っー]*$/;
/**
 * Small kana that belong to the mora before them in the same run of kana (キャ, レジィ, ちゃ), so no piece starts with one.
 * Small hiragana vowels may: they draw out the word before and are joined to it afterwards (DRAWN_OUT).
 */
const BOUND_KATAKANA = /[ァィゥェォャュョヮ]/;
const BOUND_HIRAGANA = /[ゃゅょゎ]/;
/** Honorifics a nickname comes before (つーちゃん, あもちゃん). */
const HONORIFICS = new Set(['ちゃん', 'くん', 'さん', '君', 'たん', 'っち']);


/** Every substring that could be a word: no punctuation, at most MAX_PIECE characters. */
function* substrings(chars: string[]): Generator<{ start: number; end: number; text: string }> {
  for (let start = 0; start < chars.length; start += 1) {
    if (PUNCTUATION.test(chars[start])) continue;
    let text = '';
    for (let end = start + 1; end <= Math.min(chars.length, start + MAX_PIECE); end += 1) {
      if (PUNCTUATION.test(chars[end - 1])) break;
      text += chars[end - 1];
      yield { start, end, text };
    }
  }
}

/** What the dictionary is asked about a text: a candidate dictionary form, how it inflects, and the noun of a noun + する verb. */
export interface Lookup {
  term: string;
  type: ReturnType<typeof deinflect>[number]['type'];
  steps: string[];
  noun: string | null;
}
/**
 * The lookups of the texts met so far in one go: a text is deinflected once, whichever step asks (the fetch for all the lines, the
 * candidates of each, the second pass over katakana). The caller of both steps passes the same cache and drops it after.
 */
export type LookupCache = Map<string, readonly Lookup[]>;
/**
 * The one list of what the dictionary is asked about a text (a ru-verb's stem can end in kanji: 見 -> 見る): `breakdownTerms`
 * fetches exactly these words, and `breakDownLine` looks exactly these up, so the fetch cannot miss one.
 */
function lookups(text: string, cache: LookupCache): readonly Lookup[] {
  let found = cache.get(text);
  if (!found) {
    found = deinflect(text).map(({ term, type, steps }) => ({ term, type, steps, noun: type === 'vs-i' || type === null ? suruNoun(term) : null }));
    cache.set(text, found);
  }
  return found;
}

/**
 * Katakana used as a style for a word that is usually written in hiragana (トキメキ for ときめき, in songs and ads).
 * Three or more plain katakana: shorter ones are mostly names and sounds (ミキ, ア).
 */
const stylisedKana = (text: string): string | null => (/^[ァ-ヶ]{3,}$/.test(text) ? toHiragana(text) : null);
const isKatakana = (ch: string | undefined) => ch !== undefined && /[ァ-ヶー]/.test(ch);
/**
 * Whether kana text is this reading, or it said with emphasis: drawn out, or with a small っ or ー added (ねー, ねえ, よぉ,
 * とっても for ね, よ, とても). Never with fewer marks than the reading (あ is not あっ), nor a っ in front (ったって).
 */
function drawnOut(text: string, reading: string): boolean {
  const extends_ = (written: string, base: string) => {
    if (!base || !written.startsWith(base)) return false;
    let last = base[base.length - 1];
    for (const ch of written.slice(base.length)) {
      if (!/[ーぁぃぅぇぉっ]/.test(ch) && ch !== vowelOf(last)) return false;
      last = ch === 'ー' ? last : ch;
    }
    return true;
  };
  const plain = (kana: string) => kana.slice(0, 1) + kana.slice(1).replace(/[ーっ]/g, '');
  return extends_(text, reading) || (text.length > reading.length && extends_(plain(text), plain(reading)));
}

const O_ROW = 'おこごそぞとどのほぼぽもよろょ';
const E_ROW = 'えけげせぜてでねへべぺめれ';
/**
 * Text said with emphasis inside a word, as it may be written plainly: a long mark or a small vowel before a vowel, ん or
 * っ dropped (なーい, 危なーい, はぁい, なーんにも, いーっぱい), then a っ as well, not before た, て or と (いっつも; 払えって
 * stays a quote), and a long mark or small vowel after an お- or え-row kana as the う / い it stands for (どーして, どー,
 * せんせー, どぉも). Tried only where the text as written is no word.
 */
function saidWithEmphasis(text: string, closing = false, wave = false, whole = true): string[] {
  const stressed = stressedInside(text);
  // A wave dash read as ー (`withLongMarks`, `wave`): in katakana dropped before a vowel or ン (サプラ～イズ), in hiragana
  // before any kana (で～す, いきま～す). A ー before イ draws out a whole katakana word with or without one (バイバーイ,
  // サプラーイズ; `whole`: not パーイ of カンパーイ).
  if (/^[ァ-ヺー]+$/.test(text)) {
    const plain = wave ? text.replace(/(?<=[ァ-ヺ])ー+(?=[アイウエオン])/g, '') : whole ? text.replace(/(?<=[ァ-ヺ])ー+(?=イ)/g, '') : text;
    return [...new Set([plain, ...stressed])].filter((t) => t !== text && t.length > 0);
  }
  if (!/[ぁ-ゖ][ーっぁぃぅぇぉ]/.test(text)) return stressed;
  // A mark at the end, or before a closing っ, is the emphasis the breakdown joins to the word before (おおーっ).
  const plain = text.replace(new RegExp(`(?<=[ぁ-ゖ])[ーぁぃぅぇぉ]+(?=[あいうえおん]|っ[${FULL_KANA}])`, 'g'), '');
  const unstressed = plain.replace(new RegExp(`(?<=[ぁ-ゖ])っ(?=[${FULL_KANA}])(?![たてと])`, 'g'), '');
  const dropped = wave ? text.replace(new RegExp(`(?<=[ぁ-ゖ])ー+(?=[${FULL_KANA}])`, 'g'), '') : text;
  // Not a long mark that closes the line or comes before a っ: that is a cry drawn out (おおーっ, おおー！). A small ぉ / ぅ
  // after an お-row kana and ぇ / ぃ after an え-row one are that long vowel too (どぉも).
  const long = text.replace(/(?<=[ぁ-ゖ])[ーぁぃぅぇぉ](?!っ)/g, (mark: string, at: number) => {
    if (closing && at === text.length - 1) return mark;
    if (O_ROW.includes(text[at - 1]) && 'ーぉぅ'.includes(mark)) return 'う';
    return E_ROW.includes(text[at - 1]) && 'ーぇぃ'.includes(mark) ? 'い' : mark;
  });
  return [...new Set([plain, unstressed, long, dropped, ...stressed])].filter((t) => t !== text && t.length > 0);
}

/** How a dictionary word was matched: as written, by its reading (or that drawn out), or by another of its readings. */
type MatchedBy = 'spelling' | 'reading' | 'other';

/** The particle たって / だって itself, which the rule replaces after a verb. */
const TATTE_PARTICLES = new Set(['たって', 'だって']);

/** The nouns of noun + する verbs: 勉強する -> 勉強. */
const suruNoun = (term: string) => (term.endsWith('する') && term.length > 2 ? term.slice(0, -2) : null);

const WAVE_DASH = /[～〜]/;
const KANA = /[ぁ-ゖァ-ヺー]/;
/**
 * Subtitles write a long vowel with a wave dash (～ U+FF5E, 〜 U+301C): え～っと, サプラ～イズ, へえ～. Between kana it is
 * matched as ー (`waves`: the characters, for `saidWithEmphasis`); one character for one, so the pieces keep the text as
 * written. After kana before punctuation or the end it is joined to the piece before (`joinClosingWaves`).
 */
function withLongMarks(text: string): { text: string; waves: Set<number> } {
  const chars = Array.from(text);
  const waves = new Set<number>();
  for (let at = 1; at + 1 < chars.length; at += 1) {
    if (!WAVE_DASH.test(chars[at]) || !KANA.test(chars[at - 1])) continue;
    let next = at + 1;
    while (next < chars.length && WAVE_DASH.test(chars[next])) next += 1;
    if (next === chars.length || !KANA.test(chars[next])) continue;
    for (let mark = at; mark < next; mark += 1) {
      chars[mark] = 'ー';
      waves.add(mark);
    }
  }
  return { text: chars.join(''), waves };
}

/** A wave dash after kana, closing a phrase (へえ～, かな～!), joined to the piece before as a long mark is. */
function joinClosingWaves(pieces: Piece[]): Piece[] {
  const out: Piece[] = [];
  for (const piece of pieces) {
    const before = out[out.length - 1];
    if (piece.kind === 'punctuation' && WAVE_DASH.test(piece.text) && before && before.kind !== 'punctuation' && KANA.test(before.text.slice(-1))) {
      out[out.length - 1] = { ...before, text: before.text + piece.text, furigana: [...before.furigana, { text: piece.text }] };
    } else out.push(piece);
  }
  return out;
}

/** Runs of katakana, with where they start and end in UTF-16 units. */
const katakanaRuns = (text: string) => Array.from(text.matchAll(/[ァ-ヺー]+/g), (m) => ({ start: m.index, end: m.index + m[0].length, run: m[0] }));
/** The text with these runs of katakana in hiragana (the same length). */
function runsInHiragana(text: string, runs: readonly { start: number; end: number }[]): string {
  let out = text;
  for (const { start, end } of runs) out = out.slice(0, start) + toHiragana(out.slice(start, end)) + out.slice(end);
  return out;
}

/** Every spelling or reading the dictionary should be asked about for this text. */
export function breakdownTerms(text: string, cache: LookupCache = new Map()): string[] {
  const { text: written, waves } = withLongMarks(text.normalize('NFC'));
  const terms = new Set<string>();
  // Katakana that may be speech written in katakana (`spokenInKatakana`) is also asked about in hiragana: the second pass reads
  // the runs that hold unread text, any choice of the runs that are not loanwords (all of them, and each alone, when many).
  const runs = katakanaRuns(written).filter(({ run }) => !loanwordShaped(run));
  const lines = new Set([written]);
  if (runs.length <= 4) {
    for (let chosen = 1; chosen < 1 << runs.length; chosen += 1) lines.add(runsInHiragana(written, runs.filter((_, at) => chosen & (1 << at))));
  } else {
    lines.add(runsInHiragana(written, runs));
    for (const run of runs) lines.add(runsInHiragana(written, [run]));
  }
  for (const line of lines) addTerms(line, waves, terms, cache);
  return [...terms];
}

const hasWave = (waves: ReadonlySet<number>, start: number, end: number) => [...waves].some((at) => at >= start && at < end);

function addTerms(text: string, waves: ReadonlySet<number>, terms: Set<string>, cache: LookupCache): void {
  const chars = Array.from(text);
  for (const { text: piece, start, end } of substrings(chars)) {
    // A mimetic word cut off with ッ (パッて) is looked up with its と (パッと, ぱっと); っぱ with its なし (つけっぱなし).
    const cutOff = /^[ァ-ヺー]+ッ$/.test(piece) ? mimeticTerms(piece) : [];
    const sources = [piece, stylisedKana(piece), roughMae(piece), ...saidWithEmphasis(piece, false, hasWave(waves, start, end)), ...cutOff];
    if (piece.endsWith('っぱ')) sources.push(`${piece}なし`);
    for (const source of sources) {
      if (source === null) continue;
      for (const { term, noun } of lookups(source, cache)) {
        terms.add(term);
        if (noun) terms.add(noun);
      }
    }
  }
}

/** The dictionary spellings a katakana mimetic cut off with ッ may have, with its と (パッ: パッと, ぱっと). */
const mimeticTerms = (text: string): string[] => [`${text}と`, toHiragana(`${text}と`)];

interface Candidate {
  start: number;
  end: number;
  score: number;
  piece: Piece;
}

/**
 * Less common words (no common JMdict spelling) only stand in for text the common words can't explain, and
 * then a little behind a common word that fits as well.
 */
const UNCOMMON_WEIGHT = 0.75;
/** A name outscores two single-kanji words (花子, 洋子) and is only offered where the dictionary has no word of that spelling. */
const NAME_WEIGHT = 1;

/**
 * Nouns that carry grammar (〜ところだ, 〜ことにする, 〜ものだ, 〜ために, 〜はずだ, 〜わけだ, 〜ように, 〜とき) and are
 * mostly written in kana even though their dictionary spelling has a kanji: in kana they are a full match, so
 * 帰ったところだ is ところ + だ, not と + ころ (頃) + だ.
 */
const FORMAL_NOUNS = new Set(['所', '事', '物', '為', '筈', '訳', '様', '時']);

/** A word that normally comes before or after another (御 as お, 達 as たち): it may be a single kana. */
const isAffix = (word: Word) => word.senses.some((s) => s.pos.includes('pref') || s.pos.includes('suf'));

const isKanaWord = (word: Word) => word.word === word.reading;

/**
 * A word JMdict marks "usually kana" (uk) counts as a full match for kana text in proportion to its kana uses in the corpus:
 * none keeps this share of the weight, `UK_BACKING_USES` or more the whole of it.
 */
const UK_BACKING_FLOOR = 0.4;
const UK_BACKING_USES = 4;
/**
 * Of the words that fit the same kana text, one whose kana uses in the corpus are less than this share of the most used one's
 * keeps `HOMOGRAPH_PENALTY` of its score (要る, 43 uses, beside 行く, 787, and 言う, 1124, for いった). Not higher: 吐く, 18 beside 付く, 158, must still win
 * 嘘をついた, which the counts alone cannot tell from 摂る beside 取る.
 */
const HOMOGRAPH_SHARE = 0.07;
/** The most used word must have this many kana uses for the others to be judged against it (a few uses say little). */
const HOMOGRAPH_MIN_LEADER = 20;
const HOMOGRAPH_PENALTY = 0.5;

/** How often the corpus writes this word as kana (a kana word: all its uses). */
export const kanaTextUse = (word: Pick<Word, 'word' | 'reading' | 'usage' | 'kanaUsage'>): number => (word.word === word.reading ? word.usage : (word.kanaUsage ?? 0));

/** Occurrences a word needs before its kana share counts in full (`kanaShare`): a few uses say little. */
const KANA_SHARE_PRIOR = 5;

/**
 * Of the word's uses in the corpus, the share written without kanji (`kanaUsage`), shrunk towards none for rarely used
 * words. 0 for a kana word.
 */
export function kanaShare(word: Pick<Word, 'usage' | 'kanaUsage'>): number {
  return Math.min(1, (word.kanaUsage ?? 0) / (word.usage + KANA_SHARE_PRIOR));
}

/**
 * お元気ですか, お願いします, 失礼します, お帰りなさい: what one says whole, unlike 雨が降る or 今日は. The dictionary has it as an
 * expression that does not inflect further and ends politely, or begins with the お of politeness.
 */
export const isPoliteFormula = (word: Pick<Word, 'word' | 'senses' | 'conjugation'>): boolean =>
  (word.senses[0]?.pos ?? []).some((tag) => tag === 'exp' || tag === 'int') &&
  !/[をがは]/.test(word.word) &&
  (/(?:ます|ました|ません|ください|下さい|なさい|ですか|でした)$/.test(word.word) || (word.conjugation === null && /^[おご御](?:\p{Script=Han}\p{Script=Hiragana}?)+(?:に|さま|様)$/u.test(word.word)));
/** 男の人, 女の子, 髪の毛: a common noun the dictionary has as one, and its parts say less than it does. */
const isNamedWithNo = (word: Pick<Word, 'word' | 'senses' | 'common' | 'vocabJlpt'>): boolean =>
  word.common !== false && word.vocabJlpt != null && /^\p{Script=Han}の\p{Script=Han}$/u.test(word.word) && (word.senses[0]?.pos ?? []).includes('n');
/** How much surer than its homographs a word is that the noun before it goes with. */
const BACKED = 1.3;

/**
 * How much a common word usually written in kanji counts when it stands in kana (docs/breakdown.md 7.11). Two kana can be
 * anything; three or more in a row that make a common word (あした, こころ, おとうと) are hardly ever chance, so the scraps
 * the same letters hold (あ + した, こ + ころ) must not win. An inflected form is chance more often (で|あった is no 出会った).
 */
const KANA_WORD_USES = 20;

/** What is left of the score of a word where grammar has no place for it. */
const NO_PLACE = 0.2;
/** To be there: these take no object. */
const EXISTS: ReadonlySet<string> = new Set(['いる', '居る', 'ある', '在る', '有る']);
/** Particles that are one word though their first kana alone means nothing. */
const WHOLE_PARTICLES: readonly string[] = ['まで', 'より', 'だけ', 'しか', 'さえ', 'など', 'ばかり', 'くらい', 'ぐらい'];
/** What the counter つ stands after. */
const COUNTS_IN_TSU = /(?:[一二三四五六七八九幾]|いく)$/;
/** What stands only after a noun: たち, a case particle, は and も but for the は of 書きはしない. */
const AFTER_NOUN = /^(?:たち|[がを]|の(?!で|に)|[はも](?![しせ]))/;
function kanaWordWeight(length: number, match: WordMatch, usage: number): number {
  const asItStands = match.steps.length === 0;
  // just as an entry has it, and too long for chance, however rare
  if (length >= 5 && asItStands) return 0.7;
  if (length < 3 || usage < KANA_WORD_USES) return 0.3;
  if (!asItStands) return length === 3 ? 0.4 : 0.5;
  return length === 3 ? 0.65 : 0.7;
}

/** Score of a dictionary match (higher is better). */
function wordScore(length: number, match: WordMatch, written: MatchedBy, backed: boolean, swallows = false): number {
  const { word } = match;
  // A word that the noun before it is said with (お腹が|すきました) is as sure in kana as in its kanji.
  const by: MatchedBy = written === 'reading' && (backed || (match.steps.length === 0 && isPoliteFormula(word))) ? 'spelling' : written;
  const bySpelling = by === 'spelling';
  // かまいません is a formula people say before it is a form of 構う, whatever the dictionary's list of common words has
  const formula = match.steps.length === 0 && word.usage >= KANA_WORD_USES && isPoliteFormula(word);
  let weight = word.common === false && !formula ? UNCOMMON_WEIGHT : 1;
  // Another kana reading of a kana word (まんま for まま) counts as less common, like another spelling (services/db/breakdown.ts).
  if (by === 'other' && isKanaWord(word)) weight *= UNCOMMON_WEIGHT;
  // Kana text matched to a word normally written in kanji (はいる -> 入る) is a weak match.
  // Rare ones (萌芽 for ほうが) even less so. An い-adjective in kana as it stands (よい, うまい) keeps its weight; conjugated
  // it meets verbs (あつかった is 扱った as often as 暑かった). How often the corpus writes the word in kana lifts its own
  // reading back towards a full match (止む as やんだら, 構う as かまいません, 綺麗 as きれい; はいる stays weak): JMdict's
  // "usually kana" note is missing on many of them.
  const plainAdjective = word.conjugation === 'adj-i' && by === 'reading' && match.steps.length === 0;
  const kanaAsUsual = isKanaWord(word) || usuallyKana(word.senses) || FORMAL_NOUNS.has(word.word) || plainAdjective;
  // "Usually kana" is JMdict's note on the word, not what the corpus shows: it counts in full only for a word the corpus does
  // write in kana (蓮 はす, uk, is not the はす of 宿題はすんだ; 摂る, 要る are not the とった, いった of 取った, 行った).
  if (!bySpelling && !isKanaWord(word) && usuallyKana(word.senses) && !FORMAL_NOUNS.has(word.word)) weight *= UK_BACKING_FLOOR + (1 - UK_BACKING_FLOOR) * Math.min(1, (word.kanaUsage ?? 0) / UK_BACKING_USES);
  if (!bySpelling && !kanaAsUsual) {
    const weak = word.usage > 0 ? (by === 'reading' && !swallows ? kanaWordWeight(length, match, word.usage) : 0.3) : 0.15;
    weight *= by === 'reading' ? weak + (1 - weak) * kanaShare(word) : weak;
  }
  // A single kana as a word (な, ね as nouns) is rarely right outside the grammar table.
  if (length === 1 && !hasKanji(word.word)) weight *= 0.3;
  // The old negative on a one-kana verb (いる + ぬ, きる + ぬ) is almost always a word ending in ぬ (いぬ 犬, きぬ 絹).
  if (length <= 2 && match.steps[match.steps.length - 1]?.startsWith('ぬ:')) weight *= 0.2;
  // A bare ます-stem (読み) is usually the noun when there is one.
  if (match.steps[match.steps.length - 1] === 'ます-stem') weight *= 0.8;
  // Set phrases written with kanji (今日は "hello", 雨が降る) only win when nothing else explains the
  // text; in kana (すみません, かもしれない) they are usually meant as the phrase.
  const pos = word.senses[0]?.pos ?? [];
  if ((pos.includes('exp') || pos.includes('int')) && bySpelling && hasKanji(word.word) && !(match.steps.length === 0 && (isPoliteFormula(word) || isNamedWithNo(word)))) weight *= 0.4;
  // Words common in everyday sentences beat rare ones with the same reading (成る over 生る).
  weight *= 1 + 0.05 * Math.log2(1 + word.usage);
  weight *= 0.97 ** match.steps.length;
  return length * length * weight;
}

/**
 * The morphological analysis (utils/parse/lattice.ts) as evidence for the dictionary search, docs/breakdown.md 6.5.
 * Every term is added to a candidate's score, scaled by its length in characters. All are off without morphemes.
 */
export interface HybridWeights {
  /** Both ends of the span are morpheme boundaries. */
  boundary: number;
  /** Per end of the span that cuts through a morpheme. */
  cut: number;
  /** The word's part of speech fits the span's first morpheme. */
  posAgree: number;
  /** It does not. */
  posMismatch: number;
  /** The word's reading is the first morpheme's lemma reading. */
  readingMatch: number;
  /** It is not (kanji spellings only). Off by default: UniDic reads 私 ワタクシ, JMdict わたし. */
  readingMiss: number;
  /** The word's spelling is the first morpheme's lemma (もって: 持つ, not 以て). Only orders words for the same text. */
  lemmaMatch: number;
  /** It is another spelling written with kanji. */
  lemmaMiss: number;
}

/** Tuned on the dev sample of `breakdown:eval` (never the held-out one), docs/breakdown.md 6.3. */
export const DEFAULT_HYBRID_WEIGHTS: HybridWeights = {
  boundary: 1,
  cut: 3,
  posAgree: 0,
  posMismatch: 0.25,
  readingMatch: 0.5,
  readingMiss: 0,
  lemmaMatch: 1,
  lemmaMiss: 0,
};

export interface HybridOptions {
  morphemes: readonly Morpheme[];
  weights?: Partial<HybridWeights>;
  /** The analysis of other text: the line with katakana read as hiragana (`spokenInKatakana`). */
  analyse?: (text: string) => readonly Morpheme[];
}

/** JMdict part-of-speech tags (prefixes) that fit each UniDic top-level part of speech. */
const POS_FITS: Record<string, readonly string[]> = {
  名詞: ['n', 'vs', 'num', 'ctr', 'suf', 'pref', 'adj-no', 'adv'],
  代名詞: ['pn', 'n'],
  動詞: ['v', 'aux-v'],
  形容詞: ['adj-i', 'adj-ix', 'aux-adj'],
  形状詞: ['adj-', 'n', 'adv'],
  副詞: ['adv', 'n', 'conj', 'int'],
  連体詞: ['adj-pn', 'adj-f', 'pn'],
  感動詞: ['int', 'exp'],
  接続詞: ['conj', 'adv', 'int', 'exp'],
  接頭辞: ['pref'],
  接尾辞: ['suf', 'n-suf', 'ctr', 'v', 'adj-'],
  助詞: ['prt', 'conj', 'adv', 'n', 'suf'],
  助動詞: ['aux', 'cop', 'v', 'adj-i', 'prt', 'suf'],
};

/** UniDic spells some verbs the old way (信ずる, 感ずる); JMdict's ones are 信じる, 感じる. */
const modernSpelling = (lemma: string) => lemma.replace(/ずる$/, 'じる');

/**
 * Whether a dictionary word is what a morpheme's lemma names: the same spelling (the ずる / じる variants alike), or a
 * る-verb whose stem is the morpheme itself (切れ is 切れる; UniDic files it under 切る as a potential form).
 */
function namesLemma(morpheme: Morpheme, spelling: string): boolean {
  return (
    morpheme.lemma === spelling ||
    modernSpelling(morpheme.lemma) === modernSpelling(spelling) ||
    (spelling.endsWith('る') && spelling.slice(0, -1) === morpheme.surface)
  );
}

/** Parts of speech that may follow a word's first morpheme and still leave the span "one word" (食べ + なかっ + た). */
const FOLLOWERS = new Set(['助動詞', '助詞', '接尾辞']);

/** Looks up what the morphemes say about a span of characters. */
function morphemeEvidence(morphemes: readonly Morpheme[], toChar: Map<number, number>, weights: HybridWeights) {
  const starts = new Map<number, number>();
  const ends = new Set<number>();
  morphemes.forEach((m, i) => {
    const from = toChar.get(m.start);
    const to = toChar.get(m.start + m.surface.length);
    if (from === undefined || to === undefined) return;
    starts.set(from, i);
    ends.add(to);
    // UniDic's particle たって / だって after a verb is the past and its って to the breakdown (言っ|たって: 言った + って).
    if (/^[ただ]って$/.test(m.surface) && m.pos[0] === '助詞' && i > 0 && morphemes[i - 1].pos[0] === '動詞') {
      starts.set(from + 1, i);
      ends.add(from + 1);
    }
  });
  /** Whether the analysis calls exactly this text a word with this spelling as its lemma (吹き飛ばさ: 吹き飛ばす). */
  const lemmaIs = (start: number, end: number, spelling: string): boolean => {
    const first = starts.get(start);
    return first !== undefined && ends.has(end) && namesLemma(morphemes[first], spelling) && hasKanji(spelling);
  };
  /** Whether the analysis reads exactly this text as one morpheme (さいなら; docs/breakdown.md 7.6.8). */
  const oneMorpheme = (start: number, end: number): boolean => {
    if (!starts.has(start) || !ends.has(end)) return false;
    for (let at = start + 1; at < end; at += 1) if (starts.has(at)) return false;
    return true;
  };
  /** `span` moves the candidate's score; `rank` only orders the words that fit the same text (readings, lemmas). */
  const judge = (start: number, end: number, match: WordMatch | null, bySpelling: boolean): { span: number; rank: number } => {
    const length = end - start;
    const cuts = (starts.has(start) ? 0 : 1) + (ends.has(end) ? 0 : 1);
    if (cuts > 0) return { span: -weights.cut * cuts * length, rank: 0 };
    let bonus = weights.boundary * length;
    let rank = 0;
    const first = starts.get(start);
    if (!match || first === undefined) return { span: bonus, rank };
    // Only judge the word on spans that are one word to the analyser: a head and what follows it.
    const head = morphemes[first];
    if (head.unknown) return { span: bonus, rank };
    let simple = true;
    let followers = 0;
    for (let at = first + 1; at < morphemes.length; at += 1) {
      const to = toChar.get(morphemes[at].start);
      if (to === undefined || to >= end) break;
      followers += 1;
      if (!FOLLOWERS.has(morphemes[at].pos[0]) && morphemes[at].pos[1] !== '非自立可能') simple = false;
    }
    if (!simple) return { span: bonus, rank };
    const fits = POS_FITS[head.pos[0]];
    if (fits) {
      const tags = match.word.senses.flatMap((sense) => sense.pos);
      bonus += (tags.some((tag) => fits.some((fit) => tag.startsWith(fit))) ? weights.posAgree : -weights.posMismatch) * length;
    }
    // The lemma reading is the word's only when the span is that one morpheme or its conjugation: 私 + たち and
    // 誰 + も are other words whose first morpheme reads differently.
    const oneWord = followers === 0 || match.steps.length > 0;
    if (oneWord && head.lemma && hasKanji(match.word.word) && hasKanji(head.lemma)) {
      rank += (namesLemma(head, match.word.word) ? weights.lemmaMatch : -weights.lemmaMiss) * length;
    }
    if (bySpelling && hasKanji(match.word.word) && head.reading && oneWord) {
      // A る-verb that is exactly the morpheme's stem (切れ: 切れる) reads as the morpheme does, though the lemma is another verb.
      const stemIsMorpheme = match.word.word.endsWith('る') && match.word.word.slice(0, -1) === head.surface;
      rank += (stemIsMorpheme || toHiragana(match.word.reading) === head.reading ? weights.readingMatch : -weights.readingMiss) * length;
    }
    return { span: bonus, rank };
  };
  return Object.assign(judge, { lemmaIs, oneMorpheme });
}

const GRAMMAR_WEIGHT = 1.25;
/** What may come before a line's first word: spaces and opening brackets. */
const LINE_OPENING = /^[\s「『（(【〈《“‘]$/u;
/** Table entries that also open a clause (でも "but"), so they may start a line. */
const CLAUSE_OPENERS = new Set(GRAMMAR.filter((g) => g.kind === 'conjunction').map((g) => g.text));
/** Verbs after a ます-stem that the grammar pattern `hajimeru` (utils/grammarPatterns.ts) finds as two pieces. */
const ASPECT_HELPERS = new Set(['始める', '出す', '終わる', '終える', '続ける']);
const UNKNOWN_COST = 2;
/** ヶ (or ケ, ヵ) between kanji, and the characters before it that make it a counter (三ヶ所, 何ヶ国, 3ヶ月). */
const KE = /^[ヶケヵ]$/;
const NUMBER = /^[\p{N}一二三四五六七八九十百千万何数幾]$/u;
/** How much a likely pair adds: CONTEXT_WEIGHT · the pair's PMI in the corpus (word_bigrams). */
const CONTEXT_WEIGHT = 0.3;
/** Dictionary words tried per span, so context can pick another word for the same text (吸う / 擦る). */
const MATCHES_PER_SPAN = 3;

/** The key of a piece in the corpus' word pairs: its word id, or "g:" + a grammar piece's text. */
export function pieceKey(piece: Piece): string | null {
  if (piece.kind === 'word') return String(piece.match.word.id);
  if (piece.kind === 'grammar') return `g:${piece.text}`;
  return null;
}

/**
 * Furigana for a word as it appears: the dictionary word's segments for the part they share, then the
 * conjugated ending (食べる [食:た][べる] -> 食べなかった [食:た][べなかった]).
 */
export function surfaceFurigana(word: Pick<Word, 'word' | 'furigana' | 'conjugation'>, text: string): FuriganaSegment[] {
  if (!hasKanji(text)) return [{ text }];
  if (word.word === text && word.furigana.length > 0) return word.furigana;
  const wordChars = Array.from(word.word);
  const textChars = Array.from(text);
  let shared = 0;
  while (shared < wordChars.length && shared < textChars.length && wordChars[shared] === textChars[shared]) shared += 1;

  const out: FuriganaSegment[] = [];
  let used = 0;
  for (const segment of word.furigana) {
    const length = Array.from(segment.text).length;
    if (used + length > shared) break;
    out.push({ ...segment });
    used += length;
  }
  if (used < textChars.length) out.push({ text: textChars.slice(used).join('') });

  // 来る: the reading of 来 depends on what follows (こない, きます, くれば; 来れる "can come" is これる).
  if (word.conjugation === 'vk') {
    const at = out.findIndex((s) => s.text.endsWith('来'));
    const next = out[at + 1]?.text ?? '';
    if (at >= 0 && out[at].reading) {
      const kana = /^[まてた]/.test(next) ? 'き' : /^(?:る|れば|れりゃ)/.test(next) ? 'く' : 'こ';
      out[at] = { ...out[at], reading: out[at].reading!.slice(0, -1) + kana };
    }
  }
  return out;
}

const A_TO_O: Record<string, string> = { か: 'こ', が: 'ご', さ: 'そ', ざ: 'ぞ', た: 'と', だ: 'ど', な: 'の', は: 'ほ', ば: 'ぼ', ぱ: 'ぽ', ま: 'も', や: 'よ', ら: 'ろ' };
/** An い-adjective's old adverb is read with its あ-row kana turned お-row before the う: 近う ちこう, 早う はよう. */
function oldAdverbFurigana(segments: FuriganaSegment[], steps: readonly string[]): FuriganaSegment[] {
  const at = segments.length - 2;
  const stem = segments[at];
  if (steps[steps.length - 1] !== OLD_ADVERB || !stem?.reading || segments[at + 1].text !== 'う') return segments;
  const turned = A_TO_O[stem.reading.slice(-1)];
  return turned ? [...segments.slice(0, at), { ...stem, reading: stem.reading.slice(0, -1) + turned }, segments[at + 1]] : segments;
}

/** A broken-down line as furigana segments: each piece's readings, any gap between pieces as plain text. */
export function lineFurigana(text: string, pieces: readonly Piece[]): FuriganaSegment[] {
  const out: FuriganaSegment[] = [];
  let at = 0;
  for (const piece of [...pieces].sort((a, b) => a.start - b.start)) {
    if (piece.start < at) continue;
    if (piece.start > at) out.push({ text: text.slice(at, piece.start) });
    if (piece.kind === 'punctuation') out.push({ text: piece.text });
    else out.push(...piece.furigana);
    at = piece.start + piece.text.length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}


/**
 * Speech written in katakana for effect (ナニイッテルンダ, ヲ殺ス, ヲスル): the runs of katakana that hold text the breakdown
 * could not read, unless they are shaped like a loanword (`loanwordShaped`), to be tried in hiragana. Null when there are none.
 */
function spokenInKatakana(text: string, pieces: readonly Piece[]): { text: string; runs: { start: number; end: number }[] } | null {
  const runs = katakanaRuns(text).filter(({ start, run }) =>
    fires(SPEECH_IN_KATAKANA, {
      run,
      charBefore: text[start - 1] ?? '',
      overUnreadText: () => pieces.some((p) => unread(p) && overlaps(p, start, start + run.length)),
    }),
  );
  return runs.length > 0 ? { text: runsInHiragana(text, runs), runs } : null;
}

/**
 * Whether the line read with its katakana runs in hiragana reads them, as a speech and not a loanword (the conditions are in
 * `READS_AS_SPEECH`, utils/spokenForms.ts).
 */
const readsAsSpeech = (as: readonly Piece[], before: readonly Piece[], runs: readonly { start: number; end: number }[], text: string): boolean =>
  fires(READS_AS_SPEECH, speechContext(as, before, runs, text));

/**
 * The pieces with the text `written` has at their places (the same length): the wave dash read as ー and the katakana
 * read as hiragana are shown as written again.
 */
function asWritten(pieces: Piece[], written: string): Piece[] {
  return pieces.map((piece) => {
    const text = written.slice(piece.start, piece.start + piece.text.length);
    if (text === piece.text) return piece;
    if (piece.kind === 'punctuation') return { ...piece, text };
    let at = 0;
    const furigana = piece.furigana.map((segment) => {
      const part = text.slice(at, at + segment.text.length);
      at += segment.text.length;
      return { ...segment, text: part };
    });
    return { ...piece, text, furigana: at === text.length ? furigana : [{ text }] };
  });
}

/**
 * Breaks a sentence into pieces. `lookup` returns the dictionary words whose spelling or reading is
 * exactly the given term; `guessReading` gives a likely reading for a kanji the breakdown could not
 * place in any word (its furigana is then only a guess).
 */
/** The morphemes with each て + ってば at `at` put right. */
function insisting(morphemes: readonly Morpheme[], text: string, at: readonly number[]): Morpheme[] {
  const particle = (surface: string, start: number, kind: string): Morpheme => ({ surface, start, pos: ['助詞', kind], lemma: surface, reading: surface, cType: '', cForm: '', unknown: false });
  const kept = morphemes.filter((m) => !at.some((i) => m.start >= i && m.start <= i + 3));
  return [...kept, ...at.flatMap((i) => [particle(text[i], i, '接続助詞'), particle('ってば', i + 1, '終助詞')])].sort((a, b) => a.start - b.start);
}

export function breakDownSentence(
  input: string,
  lookup: (term: string) => readonly Word[],
  guessReading: (kanji: string) => string | null = () => null,
  pairScore: (prev: string, next: string) => number = () => 0,
  hybrid?: HybridOptions,
  names?: (term: string) => NameInfo | undefined,
  cache: LookupCache = new Map(),
): Piece[] {
  const written = input.normalize('NFC');
  const { text, waves } = withLongMarks(written);
  // やめてってば: the analysis reads てく's てっ there; said again as the て and ってば it is.
  const misread = [...text.matchAll(/[てで]ってば/g)].map((m) => m.index);
  if (hybrid && misread.length > 0) hybrid = { ...hybrid, morphemes: insisting(hybrid.morphemes, text, misread) };
  const pieces = breakDownLine(text, waves, lookup, guessReading, pairScore, hybrid, names, cache);
  // Speech written in katakana, read in hiragana where that reads it (with the analysis of that text, when there is one).
  const spoken = spokenInKatakana(text, pieces);
  if (spoken) {
    const again = hybrid?.analyse ? { ...hybrid, morphemes: hybrid.analyse(spoken.text) } : undefined;
    const as = breakDownLine(spoken.text, waves, lookup, guessReading, pairScore, again, names, cache);
    if (readsAsSpeech(as, pieces, spoken.runs, text)) return joinClosingWaves(asWritten(as, written));
  }
  return joinClosingWaves(text === written ? pieces : asWritten(pieces, written));
}

function breakDownLine(
  input: string,
  waves: ReadonlySet<number>,
  lookup: (term: string) => readonly Word[],
  guessReading: (kanji: string) => string | null,
  pairScore: (prev: string, next: string) => number,
  hybrid: HybridOptions | undefined,
  names: ((term: string) => NameInfo | undefined) | undefined,
  cache: LookupCache,
): Piece[] {
  const chars = Array.from(input);
  // The search goes by character; pieces say where they start in UTF-16 units (𠮟 and emoji are two).
  const offsets = [0];
  for (const ch of chars) offsets.push(offsets[offsets.length - 1] + ch.length);
  const evidence = hybrid
    ? morphemeEvidence(hybrid.morphemes, new Map(offsets.map((offset, at) => [offset, at])), {
        ...DEFAULT_HYBRID_WEIGHTS,
        ...hybrid.weights,
      })
    : null;
  /** Whether the text from start to end is a whole run of katakana, not a piece of a longer one. */
  const standsAlone = (start: number, end: number) => !isKatakana(chars[start - 1]) && !isKatakana(chars[end]);
  const byEnd: Candidate[][] = chars.map(() => []);
  /** Whether no piece may begin at `at`: a small kana bound to the kana before it (レジ|ィ, ど|ゃ). */
  const bound = (at: number) =>
    at > 0 &&
    at < chars.length &&
    ((BOUND_KATAKANA.test(chars[at]) && /[ァ-ヺー]/.test(chars[at - 1])) || (BOUND_HIRAGANA.test(chars[at]) && /[ぁ-ゖ]/.test(chars[at - 1])));
  const add = (candidate: Candidate) => {
    if (!bound(candidate.start) && !bound(candidate.end)) byEnd[candidate.end - 1].push(candidate);
  };
  /** A one-kana suffix (薄刃め "damn …", 私め) right after a kanji or katakana word and closing the phrase. */
  const closingSuffix = (start: number, end: number, word: Word) =>
    start > 0 &&
    /[ぁ-ゖ]/.test(chars[start]) &&
    (isKanji(chars[start - 1]) || isKatakana(chars[start - 1])) &&
    (end === chars.length || PUNCTUATION.test(chars[end])) &&
    word.senses.some((s) => s.pos.includes('suf'));

  // Dictionary words and grammar pieces, first collected per span.
  const spans: {
    start: number;
    end: number;
    text: string;
    matches: { match: WordMatch; bySpelling: boolean; by: MatchedBy }[];
    grammar: GrammarEntry | undefined;
  }[] = [];
  for (const { start, end, text } of substrings(chars)) {
    const length = end - start;
    const matches: { match: WordMatch; bySpelling: boolean; by: MatchedBy }[] = [];
    const seen = new Set<string>();
    const consider = (word: Word, bySpelling: boolean, steps: string[], by: MatchedBy) => {
      // A word once as written or in a standard form, and once in a spoken form kept to some places (書かせ: 書く's causative
      // and 書かす's command), so the spoken one never hides the other.
      const key = `${word.id}${steps.some((step) => PLACED_SPOKEN.has(step)) ? '|spoken' : ''}`;
      if (seen.has(key)) return;
      // A single kana read as a word written in kanji (ら as 等, く as 句) is almost never right, nor is a
      // single kana as a less common word (ト). A single kanji can be one (嘘).
      if (length === 1 && !bySpelling && hasKanji(word.word) && !isAffix(word)) return;
      if (length === 1 && word.common === false && !hasKanji(text) && !closingSuffix(start, end, word)) return;
      seen.add(key);
      matches.push({ match: { word, steps }, bySpelling, by });
    };
    /** `emphasis`: text said with emphasis, read only as a word's own spelling or reading (べー is not 米 read べい). */
    const collect = (source: string, emphasis = false) => {
      for (const { term, type, steps, noun } of lookups(source, cache)) {
        for (const word of lookup(term)) {
          const bySpelling = word.word === term;
          // Text with kanji must match a spelling; kana text may match a reading.
          if (!bySpelling && hasKanji(term)) continue;
          const by = bySpelling ? 'spelling' : drawnOut(term, word.reading) ? 'reading' : 'other';
          if (emphasis && by === 'other') continue;
          // いい has no forms but itself: they are よい's (よく, よかった), and いく is 行く.
          if (word.conjugation === 'adj-ix' && word.reading.endsWith('いい') && steps.length > 0 && !/いい|よ|良/.test(source)) continue;
          // A noun + する that is also a な-adjective in its senses (心配) keeps its だ / じゃない forms.
          const alsoNa = type === 'adj-na' && word.conjugation === 'vs' && word.senses.some((s) => s.pos.includes('adj-na'));
          // A suffix that inflects as an い-adjective though the dictionary gives it no class (っぽく, らしくて).
          const suffixAdjective = type === 'adj-i' && word.conjugation === null && word.senses.some((s) => s.pos.includes('suf') && s.pos.includes('adj-i'));
          if (matchesConjugation(type, word.conjugation) || alsoNa || suffixAdjective) consider(word, bySpelling, steps, by);
        }
        if (noun) {
          for (const word of lookup(noun)) {
            const bySpelling = word.word === noun;
            if (!bySpelling && hasKanji(noun)) continue;
            if (word.conjugation === 'vs' || word.senses.some((s) => s.pos.includes('vs'))) consider(word, bySpelling, steps, bySpelling ? 'spelling' : drawnOut(noun, word.reading) ? 'reading' : 'other');
          }
        }
      }
    };
    collect(text);
    // Only when the katakana is no dictionary word as written (テレビ, ダメ stay what they are).
    // and only a whole run of katakana, or a name's fragment (カタリナ -> かたり + ナ) would turn into a word.
    const hiragana = matches.length === 0 && standsAlone(start, end) ? stylisedKana(text) : null;
    if (hiragana !== null) collect(hiragana);
    // Emphasis inside a word (なーい, はぁい, いっつも, どー), only where the text as written is no word (a spoken form kept to
    // some places, おおっ as 多い's stem cut off, does not count); and the rough めえ of まえ (おめえ, てめー: お前, 手前).
    if (matches.every(({ match: { steps } }) => steps.some((step) => PLACED_SPOKEN.has(step)))) {
      const rough = roughMae(text);
      if (rough) collect(rough, true);
      const closing = end === chars.length || /[\s\p{P}\p{S}っッーぁぃぅぇぉ]/u.test(chars[end]);
      for (const plain of saidWithEmphasis(text, closing, hasWave(waves, start, end), standsAlone(start, end))) collect(plain, true);
      // A katakana word said twice with ッ between is only a mimetic word (コリッコリ: コリコリ; not チャッチャ as チャチャ).
      if (/^([ァ-ヺ]{2,})ッ\1$/.test(text)) {
        for (let k = matches.length - 1; k >= 0; k -= 1) if (!matches[k].match.word.senses.some((sense) => sense.misc.includes('on-mim'))) matches.splice(k, 1);
      }
      // An interjection of two kana or more with a っ or ー of emphasis after it, wherever it stands (おおっ, あらっこんな,
      // いや～っ最高, わあーっ; docs/breakdown.md 7.6.8).
      // っぱなし cut short to っぱ (つけっぱ: つけっぱなし; docs/breakdown.md 7.6.8).
      if (text.endsWith('っぱ') && length >= 3) collect(`${text}なし`, true);
      // A katakana mimetic with its と, as the dictionary writes it in hiragana (フラッと: ふらっと).
      if (/^[ァ-ヺー]+ッと$/.test(text)) collect(toHiragana(text), true);
      const cry = /^([ぁ-ゖァ-ヺ]{2,}?)[っッー]+$/.exec(text);
      if (cry) {
        for (const word of lookup(cry[1])) {
          const bySpelling = word.word === cry[1];
          if ((bySpelling || word.reading === cry[1]) && word.senses.some((s) => s.pos.includes('int'))) consider(word, bySpelling, [], bySpelling ? 'spelling' : 'reading');
        }
      }
    }
    // すみませんでした is the apology said in the past, never 済む's "did not end" (宿題がすみませんでした has its が).
    // Nor is it す + 見る.
    if ((/^すみません/.test(text) && !/[がはも]/.test(chars[start - 1] ?? '')) || (/^みませんでした/.test(text) && chars[start - 1] === 'す')) {
      for (let k = matches.length - 1; k >= 0; k -= 1) if (matches[k].match.steps.length > 0) matches.splice(k, 1);
    }
    // 触るなって: a verb as the dictionary has it takes な and って, never なる straight after (そうなって, 上手くなって do).
    if (text === 'なって' && chars[start - 1] === 'る') matches.length = 0;
    // 早くしてってば: して + ってば, not 照る's てって.
    if (text.endsWith('てって') && chars[end] === 'ば') matches.length = 0;
    // どうかな is どう + かな ("I wonder how"), never どうか "please".
    if (text === 'どうか' && chars[end] === 'な') matches.length = 0;
    // 春になると思う: に + なる + と, not the expression になると before a verb of thinking.
    if (text === 'になると' && /^(?:思|言|考|聞)/.test(chars.slice(end).join(''))) matches.length = 0;
    const grammar = length <= GRAMMAR_MAX_LENGTH ? GRAMMAR_BY_TEXT.get(text) : undefined;
    spans.push({ start, end, text, matches, grammar });
  }

  // Past + って as "even if" only where it is not the past quoted (QUOTED_AFTER) nor a word of its own (至って).
  const ownWordsTo = new Map<number, number[]>();
  for (const span of spans) {
    const own = span.matches.some(
      ({ match: { word, steps } }) => steps.length === 0 && word.common !== false && !TATTE_PARTICLES.has(word.word),
    );
    if (own && span.text.length >= 3 && span.text.endsWith('って')) ownWordsTo.set(span.end, [...(ownWordsTo.get(span.end) ?? []), span.start]);
  }
  const ownWordInside = (start: number, end: number) =>
    (ownWordsTo.get(end) ?? []).some((from) => from >= start && chars.slice(start, from).every((ch) => !hasKanji(ch)));
  /** Whether the text from `start` to `end` reads as a word's command or て-form (入れ: 入る, 笑って: 笑う). */
  const commandOrTeTo = (start: number, end: number) =>
    spans.some(
      (s) => s.start === start && s.end === end && s.matches.some(({ match: { steps } }) => steps.length > 0 && ['Command', 'て-form'].includes(steps[steps.length - 1])),
    );
  // The spoken, casual and old forms a stretch may be read as stand only where their rules say (SPAN_PHASES in
  // utils/spokenForms.ts, docs/breakdown.md 7.6.7): each rule's conditions are data there, each phase sees what the one before left.
  for (const phase of SPAN_PHASES) {
    for (const span of spans) {
      if (!span.matches.some(({ match }) => phase.rules.some((rule) => rule.applies(match.steps)))) continue;
      const matches = span.matches;
      const stretch = {
        text: span.text,
        after: chars.slice(span.end).join(''),
        charBefore: chars[span.start - 1] ?? '',
        charAfter: chars[span.end] ?? '',
        charBeforeTail: (n: number) => chars[span.end - 1 - n] ?? '',
        matches,
        standsAlone: standsAlone(span.start, span.end),
        analysisReadsTeku: () => hybrid?.morphemes.some((m) => m.lemma === 'てく' && m.start >= offsets[span.start] && m.start < offsets[span.end]) ?? false,
        commandOrTeBeforeLast: () => commandOrTeTo(span.start, span.end - 1),
        ownWordInside: () => ownWordInside(span.start, span.end),
      };
      span.matches = matches.filter(({ match: { word, steps } }) => {
        const facts: FormContext['word'] = {
          word: word.word,
          conjugation: word.conjugation ?? '',
          kana: isKanaWord(word),
          get usuallyKana() {
            return usuallyKana(word.senses);
          },
        };
        return keepsMatch(phase.rules, { ...stretch, steps, word: facts });
      });
    }
  }

  // Spans a learner reads as known pieces: a grammar piece, or a common word matched as written (a
  // single-character one only next to grammar: 彼 + の, not 善 + 人). A less common word that these could
  // tile instead (読み終わる = 読み + 終わる, お腹が空く = お腹 + が + 空く, 彼の = 彼 + の) would swallow words
  // the learner knows, so it is left out there. 善人 and 世間体 stay words.
  const GRAMMAR = 1;
  const SINGLE = 2;
  const knownPieces = new Map<number, { end: number; kind: number }[]>();
  for (const span of spans) {
    const length = span.end - span.start;
    const common = span.matches.some(
      ({ match: { word }, by }) => word.common !== false && (by === 'spelling' || (isKanaWord(word) && by === 'reading')),
    );
    const kind = span.grammar !== undefined ? GRAMMAR : common ? (length >= 2 ? 0 : SINGLE) : null;
    if (kind !== null) knownPieces.set(span.start, [...(knownPieces.get(span.start) ?? []), { end: span.end, kind }]);
  }
  const tiledByKnownPieces = (start: number, end: number): boolean => {
    // Positions reached, each with the kinds of piece used on the way (GRAMMAR | SINGLE bits).
    const reached = new Map<number, Set<number>>([[start, new Set([0])]]);
    for (let at = start; at < end; at += 1) {
      for (const used of reached.get(at) ?? []) {
        for (const piece of knownPieces.get(at) ?? []) {
          if (piece.end > end || (at === start && piece.end === end)) continue;
          const next = reached.get(piece.end) ?? new Set<number>();
          next.add(used | piece.kind);
          reached.set(piece.end, next);
        }
      }
    }
    return [...(reached.get(end) ?? [])].some((used) => !(used & SINGLE) || (used & GRAMMAR) !== 0);
  };
  // In hiragana the known pieces tile almost anything with a one-kana piece among them (か + がん + で), so there a less common
  // word written in kana as usual, which the corpus uses, may stand: かがんで (かがむ), かけがえ. Three kana or more, matched
  // as itself, not an expression or interjection (により, としては stay the particles the grammar patterns read; なんだって),
  // and not where longer known pieces tile it (これだけ is これ + だけ).
  const tiledByLongerPieces = (start: number, end: number): boolean => {
    const reached = new Set([start]);
    for (let at = start; at < end; at += 1) {
      if (!reached.has(at)) continue;
      for (const piece of knownPieces.get(at) ?? []) {
        if (piece.end - at >= 2 && piece.end <= end && !(at === start && piece.end === end)) reached.add(piece.end);
      }
    }
    return reached.has(end);
  };
  const kanaAsWritten = (start: number, end: number, text: string, { word }: WordMatch, by: MatchedBy) =>
    /^[ぁ-ゖー]+$/.test(text) &&
    Array.from(text).length >= 3 &&
    word.usage > 0 &&
    by !== 'other' &&
    (isKanaWord(word) || usuallyKana(word.senses)) &&
    !word.senses.some((sense) => sense.pos.some((tag) => /^(exp|int|prt|conj|aux)/.test(tag))) &&
    !tiledByLongerPieces(start, end);
  // One dictionary word where the known pieces only cut it up (docs/breakdown.md 7.6.8), matched as written or by its
  // reading, never as an inflected form: a word said twice (そこそこ, ついつい, どうどう: not そこ + そこ); a loanword of four
  // katakana or more (ワンタン, ミートボール, ルームメート: not ワン + タン); a noun or adjective of four characters or more mixing
  // kanji and kana, written as the dictionary spells it (だし巻き卵, もの悲しい, なし崩し), and not a verb's ます-stem
  // where the verb goes on (閉め出して stays the verb, not the noun 閉め出し + て; 働き過ぎで is the noun). Only a word said twice may be an expression or
  // interjection.
  const stemOfVerb = (start: number, end: number): boolean =>
    spans.some(
      (span) =>
        span.start === start &&
        span.end === end &&
        span.matches.some(({ match: m }) => /^v/.test(m.word.conjugation ?? '') && m.steps.length === 1 && m.steps[0] === 'ます-stem'),
    );
  const verbGoesOn = (start: number, end: number): boolean =>
    spans.some((span) => span.start === start && span.end > end && span.matches.some(({ match: m }) => /^v/.test(m.word.conjugation ?? '')));
  const wholeCompound = (text: string, start: number, end: number, { word, steps }: WordMatch, by: MatchedBy): boolean => {
    if (by === 'other' || steps.length > 0) return false;
    if (/^(.+)\1$/.test(text)) return true;
    if (word.senses.some((sense) => sense.pos.some((tag) => /^(exp|int)/.test(tag)))) return false;
    if (/^[ァ-ヺー]{4,}$/.test(text)) return true;
    // Not a phrase the pieces already say: a noun-modifying form (広々とした, 一風変わった) or nouns joined by の (先週の今日).
    if (word.senses.some((sense) => sense.pos.includes('adj-f')) || /\p{Script=Han}の\p{Script=Han}/u.test(text)) return false;
    return Array.from(text).length >= 4 && hasKanji(text) && /[ぁ-ゖ]/.test(text) && !/^v/.test(word.conjugation ?? '') && by === 'spelling' &&
      !(stemOfVerb(start, end) && verbGoesOn(start, end));
  };
  // A counter right after a number keeps its standing in another spelling (２か月, ３カ月: ヶ月, not か + 月; 7.6.8).
  const counterAfterNumber = (start: number, { word, steps }: WordMatch): boolean =>
    start > 0 && /\p{N}/u.test(chars[start - 1]) && steps.length === 0 && word.senses.some((sense) => sense.pos.includes('ctr'));
  // A less common compound verb (撃ち抜く, 振り払う, 愛し合う in 愛しあう) whose text is exactly a common verb's ます-stem
  // followed by a common verb in the same form, the one its spelling ends with: one dictionary entry for what the two
  // parts say together, so it may stand in for them. Not on する's し (演奏し始めた is 演奏し + 始めた, not 演奏 + し始める), and
  // not with the helpers the grammar pattern 〜始める teaches (ASPECT_HELPERS): 読み終わる stays 読み + 終わる.
  const spanAt = new Map(spans.map((span) => [`${span.start} ${span.end}`, span]));
  const compoundOfParts = (start: number, end: number, { word, steps }: WordMatch): boolean => {
    if (!/^v[15]/.test(word.conjugation ?? '')) return false;
    for (let cut = start + 1; cut < end; cut += 1) {
      const stem = spanAt.get(`${start} ${cut}`);
      const tail = spanAt.get(`${cut} ${end}`);
      if (!stem || !tail || !word.word.startsWith(stem.text)) continue;
      const isStem = stem.matches.some(
        ({ match: m }) =>
          m.word.common !== false &&
          /^v/.test(m.word.conjugation ?? '') &&
          m.word.conjugation !== 'vs-i' &&
          m.steps.length === 1 &&
          m.steps[0] === 'ます-stem',
      );
      const isTail = tail.matches.some(
        ({ match: m }) =>
          m.word.common !== false &&
          !ASPECT_HELPERS.has(m.word.word) &&
          m.word.conjugation === word.conjugation &&
          m.steps.join('|') === steps.join('|') &&
          (word.word.endsWith(m.word.word) || word.word.endsWith(m.word.reading)),
      );
      if (isStem && isTail) return true;
    }
    return false;
  };

  // What a noun is said with (docs/japanese-quality.md 1): 傘を + さす (utils/collocations.ts), or a phrase the dictionary has whole
  // (お腹が空く, 風邪を引く). The phrase itself stays in its parts; its verb is then this verb and no other written the same.
  const backed = new Set<string>();
  /** Of a whole phrase, what its verb gains by it: the phrase in one piece (うそをつく) gains as much, so how it is cut stays. */
  const gains = new Map<string, number>();
  const backKey = (start: number, end: number, { word, steps }: WordMatch) => `${start}:${end}:${word.id}:${steps.join('|')}`;
  for (const { start, end, matches } of spans) {
    for (const { match } of matches) {
      const { word, steps } = match;
      if (!word.conjugation) continue;
      if (start > 0 && saidAfter(chars.slice(Math.max(0, start - 12), start).join(''), word)) backed.add(backKey(start, end, match));
      const [, link, said] = word.senses[0]?.pos.includes('exp') ? (/^[^をがにでと]+([をがにでと])(.+)$/.exec(word.word) ?? []) : [];
      if (!link || !hasKanji(said)) continue;
      for (let at = start + 1; at < end - 1; at += 1) {
        if (chars[at] !== link) continue;
        for (const { match: inner } of spanAt.get(`${at + 1} ${end}`)?.matches ?? []) {
          if (inner.word.word === said && word.reading.endsWith(inner.word.reading) && inner.steps.join('|') === steps.join('|')) {
            backed.add(backKey(at + 1, end, inner));
            const alone = (sure: boolean) => wordScore(end - at - 1, inner, inner.word.word === chars.slice(at + 1, end).join('') || hasKanji(chars[at + 1]) ? 'spelling' : 'reading', sure) * (sure ? BACKED : 1);
            gains.set(backKey(start, end, match), alone(true) - alone(false));
          }
        }
      }
    }
  }

  // 何人も is 何人 (なんにん) + も, not the law's なにびとも: a rare entry that reads a common word and its particle otherwise.
  const misreadsParts = (start: number, end: number, { word, steps }: WordMatch): boolean => {
    if (word.common !== false || steps.length > 0 || end - start < 3 || !hasKanji(word.word) || !/^[もはにでのをがと]$/.test(chars[end - 1])) return false;
    const stems = (spanAt.get(`${start} ${end - 1}`)?.matches ?? []).filter((m) => m.bySpelling && m.match.steps.length === 0 && m.match.word.usage > word.usage * 5);
    return stems.length > 0 && !stems.some((m) => word.reading === m.match.word.reading + chars[end - 1]);
  };
  // つかれました is 疲れました, not the passive of 付く or 吐く: a verb without an object is hardly ever made passive, and a rarer
  // one no sooner than a common verb is said plainly.
  const oddPassive = ({ word, steps }: WordMatch, others: readonly { match: WordMatch }[]): boolean => {
    if (!steps[0]?.startsWith('Passive')) return false;
    const noObject = word.senses.every((sense) => !sense.pos.includes('vt'));
    return others.some(({ match }) => match.word.usage >= Math.max(RIVAL_USES, noObject ? 0 : word.usage * 5) && match.steps.length < steps.length && !match.steps[0]?.startsWith('Passive'));
  };

  // 目に|あう is no 似合う, 時は|やる no 流行る, そう|さ no 操作: the letters are a particle and a word said far more often. After
  // another particle the two rarely meet (部屋に|はいる is 入る).
  const swallowsParticle = (start: number, end: number, { word }: WordMatch): boolean => {
    const often = (from: number, to: number, kana: boolean): boolean =>
      (spanAt.get(`${from} ${to}`)?.matches ?? []).some(({ match: m, by }) => by !== 'other' && (!kana || (isKanaWord(m.word) && m.steps.length === 0)) && m.word.usage >= Math.max(RIVAL_USES, word.usage * 3));
    if (/[はにがでとも]/.test(chars[start]) && start > 0 && !/[にへをがはで、。　 ]/.test(chars[start - 1]) && often(start + 1, end, false)) return true;
    return /[さねよはにもがと]/.test(chars[end - 1]) && often(start, end - 1, true);
  };

  // Where the sentence has no place for a reading of kana, whatever its score (docs/breakdown.md 7.13).
  const fromHere = (at: number): string => chars.slice(at, at + 6).join('');
  /**
   * An object is waiting for its verb at `start`: 本を何冊か|…. Not once a verb has taken it (本を読んで|…, 掃除をする|…), nor after a
   * new が, は or も (仕事をこなす能力が|ある), nor behind a て, where いる and ある only help.
   */
  const objectWaits = (start: number): boolean => {
    let wo = start - 1;
    if (/[てで]/.test(chars[wo] ?? '')) return false;
    while (wo > 0 && chars[wo] !== 'を') {
      if (PUNCTUATION.test(chars[wo]) || /[がはも]/.test(chars[wo])) return false;
      wo -= 1;
    }
    if (wo <= 0) return false;
    const takes = ({ word, steps }: WordMatch): boolean => /^v/.test(word.conjugation ?? '') && (word.conjugation !== 'vs' || steps.length > 0) && word.usage >= RIVAL_USES;
    return !spans.some((s) => s.start > wo && s.end <= start && s.end - s.start >= 2 && (hasKanji(s.text) || s.end >= start - 1) && s.matches.some(({ match: m, by }) => by !== 'other' && takes(m)));
  };
  /** An everyday word is written or read like this stretch. */
  const common = (from: number, to: number): boolean => (spanAt.get(`${from} ${to}`)?.matches ?? []).some(({ match: m, by }) => by !== 'other' && m.word.usage >= RIVAL_USES);
  /**
   * The word begins with the end of a particle whose beginning is then left over as a scrap: 駅|ま|できました is 駅|まで|きました.
   * Not where a word ends before it (くま|できた), or where the beginning is a particle too (か of から).
   */
  const splitsParticle = (start: number, end: number): boolean =>
    WHOLE_PARTICLES.some((particle) => {
      for (let cut = 1; cut < particle.length; cut += 1) {
        const head = start - cut;
        const rest = start + particle.length - cut;
        if (head <= 0 || rest >= end || GRAMMAR_BY_TEXT.has(particle.slice(0, cut)) || chars.slice(head, rest).join('') !== particle) continue;
        const wordBefore = Array.from({ length: head }, (_, from) => from).some((from) => common(from, start));
        if (!wordBefore && common(rest, end)) return true;
      }
      return false;
    });
  /** A noun as it stands, which the bare stem of a verb written the same gives way to before が, の, たち: とげ is 刺, not 研ぐ. */
  const isNounHere = ({ word, steps }: WordMatch): boolean => steps.length === 0 && word.common !== false && word.senses.some((sense) => sense.pos.some((tag) => /^(?:n|pn)$/.test(tag)));
  const text = (from: number, to: number): string => chars.slice(from, to).join('');
  /** A verb's polite past ends here and holds the した: か|いました. */
  const inPolitePast = (start: number, end: number): boolean =>
    spans.some((s) => s.end === end && s.start < start - 1 && s.matches.some(({ match: m, by }) => by !== 'other' && m.steps[m.steps.length - 1] === 'Polite past' && m.word.usage >= RIVAL_USES));
  const hasNoPlace = (start: number, end: number, { word, steps }: WordMatch): boolean => {
    const last = steps[steps.length - 1];
    const exists = EXISTS.has(word.word);
    // nothing is told to exist but in 光あれ: あれは is "that over there", おれ "I"
    if (exists && last === 'Command' && word.word !== 'いる' && !(end === chars.length && start > 0 && isKanji(chars[start - 1]))) return true;
    // 魚を|かいました, not か|いました: to exist takes no object
    if (exists && objectWaits(start)) return true;
    // a command closes its clause: おれ|は is no 居れ
    if (last === 'Command' && AFTER_NOUN.test(fromHere(end))) return true;
    // 三つ|かいました, いくつ|か, not 三|つかいました: the つ after a numeral counts
    if (chars[start] === 'つ' && COUNTS_IN_TSU.test(chars.slice(Math.max(0, start - 2), start).join('')) && common(start + 1, end)) return true;
    // いくつ|かいました, not いま|した: した is no word of its own inside the ました of an everyday verb
    if (text(start, end) === 'した' && chars[start - 1] === 'ま' && inPolitePast(start, end)) return true;
    return splitsParticle(start, end);
  };

  /** The score of the best dictionary word for each span, "start:end". */
  const bestScoreAt = new Map<string, number>();
  for (const { start, end, text, matches: found, grammar } of spans) {
    const length = end - start;
    const all = found.filter(({ match }) => !misreadsParts(start, end, match) && !(match.steps.length > 1 && !hasKanji(text) && oddPassive(match, found)));
    const hasUncommon = all.some(({ match }) => match.word.common === false);
    // The analysis can vouch for a less common word whose spelling is the lemma of the morpheme there.
    const matches =
      hasUncommon && tiledByKnownPieces(start, end)
        ? all.filter(
            ({ match, by }) =>
              match.word.common !== false ||
              evidence?.lemmaIs(start, end, match.word.word) ||
              // or one of three kana or more written as the analysis's one morpheme there, as the dictionary spells it (さいなら,
              // not さ + い + なら).
              (evidence?.oneMorpheme(start, end) && length >= 3 && !hasKanji(text) && by === 'spelling' && match.steps.length === 0) ||
              compoundOfParts(start, end, match) ||
              kanaAsWritten(start, end, text, match, by) ||
              wholeCompound(text, start, end, match, by) ||
              counterAfterNumber(start, match),
          )
        : all;
    // Of the words kana text could be, the one the corpus writes in kana far less than another keeps part of its score.
    // Compared only among the same forms (いった as the past of 要る, 言う, 行く; not their ます-stems or a word of its own).
    const formKey = (steps: string[]) => steps.join('|');
    const mostKanaUse = (steps: string[]) =>
      hasKanji(text) ? 0 : Math.max(0, ...matches.filter(({ match }) => formKey(match.steps) === formKey(steps)).map(({ match }) => kanaTextUse(match.word)));
    const scored = matches
      .map(({ match, bySpelling, by }) => {
        const seen = evidence ? evidence(start, end, match, bySpelling) : { span: 0, rank: 0 };
        const leader = mostKanaUse(match.steps);
        const rareHomograph = leader >= HOMOGRAPH_MIN_LEADER && kanaTextUse(match.word) < HOMOGRAPH_SHARE * leader;
        const isBacked = backed.has(backKey(start, end, match));
        const score = (!hasKanji(text) && hasNoPlace(start, end, match) ? NO_PLACE : 1) * wordScore(length, match, grammar && by === 'other' ? 'reading' : by, isBacked, by === 'reading' && !hasKanji(text) && swallowsParticle(start, end, match)) * (isBacked ? BACKED : rareHomograph ? HOMOGRAPH_PENALTY : 1) + (gains.get(backKey(start, end, match)) ?? 0) + seen.span;
        return { match, score, rank: seen.rank, order: score + seen.rank };
      });
    // The noun takes the stem's place and its score: which word it is changes, not how well the stretch holds together.
    if (!hasKanji(text) && AFTER_NOUN.test(fromHere(end))) {
      const stem = Math.max(0, ...scored.filter((r) => r.match.steps.length === 1 && r.match.steps[0] === 'ます-stem').map((r) => r.score));
      for (const r of scored) {
        if (!isNounHere(r.match) || r.score > stem) continue;
        r.score = stem + 0.01;
        r.order = r.score + r.rank;
      }
    }
    scored.sort((a, b) => b.order - a.order || a.match.steps.length - b.match.steps.length);
    // The words for this text are judged against each other: one that the analysis likes less than another loses
    // the difference, the best-liked keeps its score (so the span as a whole is not favoured over other splits).
    const bestRank = scored.reduce((best, r) => Math.max(best, r.rank), -Infinity);
    for (const r of scored) r.score += r.rank - bestRank;
    bestScoreAt.set(`${start}:${end}`, scored[0]?.score ?? 0);
    // The best few words each get a candidate; the other words for the same text are its alternatives.
    scored.slice(0, MATCHES_PER_SPAN).forEach((chosen, rank) => {
      add({
        start,
        end,
        score: chosen.score,
        piece: {
          kind: 'word',
          text,
          start: offsets[start],
          match: chosen.match,
          furigana: oldAdverbFurigana(surfaceFurigana(chosen.match.word, text), chosen.match.steps),
          alternatives: scored.filter((_, i) => i !== rank).map((r) => r.match),
        },
      });
    });
    if (grammar) {
      // A particle marks the word before it, so at the start of a line it has none and gets only the word's score (the
      // floor): やかんで is やかん + で, not や + かんで. In the Tanaka corpus fewer than 1 in 5,000 particles open a sentence,
      // mostly standing alone (や、 で、 は？), where nothing else fits anyway.
      const nothingBefore =
        grammar.kind === 'particle' && !CLAUSE_OPENERS.has(text) && chars.slice(0, start).every((ch) => LINE_OPENING.test(ch));
      // The grammar table explains particles better than the dictionary does, so on the same text it wins.
      add({
        start,
        end,
        // The analysis's evidence goes into the table entry's own score: the word's score (the floor) already has its own.
        score: Math.max(
          nothingBefore ? -Infinity : length * length * GRAMMAR_WEIGHT + (evidence ? evidence(start, end, null, false).span : 0),
          (scored[0]?.score ?? 0) * 1.01,
        ),
        piece: { kind: 'grammar', text, start: offsets[start], grammar, furigana: [{ text }] },
      });
    }
    // A mimetic word in katakana cut off with ッ before と or て (フラッと, パッて, ガンッて; docs/breakdown.md 7.6.8): the
    // dictionary's word with と when there is one (パッと), else a sound, ahead of the words that would take its letters (ガン).
    if (/^[ァ-ヺー]+ッ$/.test(text) && length >= 2 && standsAlone(start, end) && /[とて]/.test(chars[end] ?? '') && scored.length === 0) {
      const mimetic = mimeticTerms(text).flatMap((term) => lookup(term).filter((w) => w.word === term && w.senses.some((s) => s.pos.includes('adv'))));
      const piece: Piece = mimetic[0]
        ? { kind: 'word', text, start: offsets[start], match: { word: mimetic[0], steps: [] }, furigana: [{ text }], alternatives: mimetic.slice(1).map((word) => ({ word, steps: [] })) }
        : { kind: 'unknown', text, start: offsets[start], furigana: [{ text }], sound: true };
      add({ start, end, score: length * length * 0.5, piece });
    }
    // A person's name (Onigi Reader's names dictionary): behind any dictionary word that fits, ahead of single kanji
    // and unknown runs. Katakana names must be a whole run (マユ|コ is not マユコ).
    const name = names && length >= 2 && (!isKatakana(text[0]) || standsAlone(start, end)) ? names(text) : undefined;
    if (name) {
      // A whole katakana run that is a name and only a less common word (ペリー, アラン) stays a name.
      const onlyLessCommon = isKatakana(text[0]) && scored.length > 0 && scored.every((r) => r.match.word.common === false);
      add({
        start,
        end,
        score: Math.max(
          length * length * NAME_WEIGHT + (evidence ? Math.min(0, evidence(start, end, null, false).span) : 0),
          onlyLessCommon ? scored[0].score + 0.01 : -Infinity,
        ),
        piece: { kind: 'unknown', text, start: offsets[start], furigana: name.readings[0] ? [{ text, reading: name.readings[0] }] : [{ text }], name },
      });
    }
  }

  // ヶ between kanji (霞ヶ関, 亀ヶ谷, 三ヶ所): "of" in names, the counter after a number. Behind any word that holds it.
  for (let at = 1; at + 1 < chars.length; at += 1) {
    if (!KE.test(chars[at]) || !(isKanji(chars[at - 1]) || /\p{N}/u.test(chars[at - 1])) || !isKanji(chars[at + 1])) continue;
    const grammar = { ...(NUMBER.test(chars[at - 1]) ? KE_COUNTER : KE_OF), text: chars[at] };
    add({ start: at, end: at + 1, score: GRAMMAR_WEIGHT, piece: { kind: 'grammar', text: chars[at], start: offsets[at], grammar, furigana: [{ text: chars[at] }] } });
  }

  // The quoting って with its っ written as the ッ that cuts off the katakana before it (ガンッて, スンッて; docs/breakdown.md
  // 7.6.8): て alone, with no evidence against it (UniDic's ッて starts a character earlier).
  const quote = GRAMMAR_BY_TEXT.get('って');
  for (let at = 2; quote && at < chars.length; at += 1) {
    if (chars[at] !== 'て' || chars[at - 1] !== 'ッ' || !isKatakana(chars[at - 2])) continue;
    add({ start: at, end: at + 1, score: GRAMMAR_WEIGHT, piece: { kind: 'grammar', text: 'て', start: offsets[at], grammar: { ...quote, text: 'て' }, furigana: [{ text: 'て' }] } });
  }

  // っと after a volitional's う (行こうっと, 帰ろうっと), deciding to oneself (7.6.8).
  for (let at = 1; at + 1 < chars.length; at += 1) {
    if (chars[at] !== 'っ' || chars[at + 1] !== 'と' || chars[at - 1] !== 'う') continue;
    add({ start: at, end: at + 2, score: 4 * GRAMMAR_WEIGHT * 1.01, piece: { kind: 'grammar', text: 'っと', start: offsets[at], grammar: VOLITIONAL_TTO, furigana: [{ text: 'っと' }] } });
  }

  // 早くしてってば: after a て-form, ってば closing the line is the insisting one, not し + て + ってば cut anywhere else.
  const insisting = GRAMMAR_BY_TEXT.get('ってば');
  for (let at = 2; insisting && at + 3 <= chars.length; at += 1) {
    if (chars.slice(at, at + 3).join('') !== 'ってば' || !/[てで]/.test(chars[at - 1]) || !/^[。！!、…ー〜～]*$/.test(chars.slice(at + 3).join(''))) continue;
    add({ start: at, end: at + 3, score: 25 * GRAMMAR_WEIGHT, piece: { kind: 'grammar', text: 'ってば', start: offsets[at], grammar: insisting, furigana: [{ text: 'ってば' }] } });
  }

  // Spoken endings (docs/breakdown.md 7.6.7), each scored as a one-character table piece just ahead of the table's own, so a
  // word that holds the kana still wins: ん for の after a verb's or adjective's last kana, the past or な (怒るん？, 傷つくんだったら,
  // そんなん, 好きなん), or after a kanji before 中 / とこ / ち (頭ん中, 俺んち); Kansai や for だ closing a phrase or before a
  // sentence-final particle (誰選ぶんや, 嫌やな; not after い: いいや, しょうがないや); わ and the eastern べ closing a sentence
  // (行くわ, そうやわ; いいべ, 分かんねえべ, after a verb's or adjective's last kana or だ: not 指べ). ん not before だから or じゃないか (言うんだから is んだ + から); や not after な
  // (生まれるやいなや) nor before しない (できやしない: は said や); や, わ, べ not after one kana opening the line (ぐわ!!).
  for (let at = 1; at < chars.length; at += 1) {
    if (!mayEndSpoken(chars[at])) continue;
    const grammar = spokenEnding(chars[at], {
      before: chars[at - 1],
      rest: chars.slice(at + 1, at + 7).join(''),
      next: chars[at + 1] ?? '',
      opensTheLine: at === 1 || PUNCTUATION.test(chars[at - 2]),
    });
    if (grammar) {
      add({ start: at, end: at + 1, score: GRAMMAR_WEIGHT * 1.01 + (evidence ? evidence(at, at + 1, null, false).span : 0), piece: { kind: 'grammar', text: chars[at], start: offsets[at], grammar, furigana: [{ text: chars[at] }] } });
    }
  }

  // The Kansai だった (やった, やったら, やったり; utils/spokenForms.ts): only after a word said before だ and never after an
  // object's を, so やった stays やる's in 宿題をやった, よくやった, 見てやった, 宿題やった.
  for (const form of KANSAI_COPULA_FORMS) {
    const formChars = Array.from(form.entry.text);
    for (let at = 1; at + formChars.length <= chars.length; at += 1) {
      if (!formChars.every((ch, k) => chars[at + k] === ch)) continue;
      const end = at + formChars.length;
      const before = chars.slice(0, at).join('');
      const adjectivalNoun = spans.some(
        (s) =>
          s.end === at &&
          (s.text.length >= 2 || hasKanji(s.text)) &&
          s.matches.some(({ match: { word, steps }, by }) => steps.length === 0 && (by === 'spelling' || isKanaWord(word)) && word.senses.some((sense) => sense.pos.includes('adj-na'))),
      );
      if (!copulaAfterPredicate(before, adjectivalNoun) || !meetsCondition(form.condition, before, chars.slice(end).join(''))) continue;
      const score = Math.max(formChars.length ** 2 * GRAMMAR_WEIGHT, (bestScoreAt.get(`${at}:${end}`) ?? 0) * 1.01) + (evidence ? evidence(at, end, null, false).span : 0);
      add({ start: at, end, score, piece: { kind: 'grammar', text: form.entry.text, start: offsets[at], grammar: form.entry, furigana: [{ text: form.entry.text }] } });
    }
  }

  // Fallbacks so every position can be passed: punctuation, unknown runs of katakana or Latin text,
  // and single unknown characters.
  for (let start = 0; start < chars.length; start += 1) {
    const ch = chars[start];
    if (PUNCTUATION.test(ch)) {
      add({ start, end: start + 1, score: 0, piece: { kind: 'punctuation', text: ch, start: offsets[start] } });
      continue;
    }
    let end = start + 1;
    const sameRun = KATAKANA.test(ch) ? KATAKANA : /[\p{Script=Latin}\p{N}]/u.test(ch) ? /[\p{Script=Latin}\p{N}]/u : null;
    if (sameRun) while (end < chars.length && sameRun.test(chars[end])) end += 1;
    // A character keeps the small kana bound to it (キャ, りゃ), at the cost of one unknown character each, as before: ジャ
    // must not be cheaper than the whole run ジャネット.
    let one = start + 1;
    while (bound(one)) one += 1;
    for (const stop of new Set([one, end])) {
      const text = chars.slice(start, stop).join('');
      const furigana = Array.from(text).map((c): FuriganaSegment => {
        const reading = isKanji(c) ? guessReading(c) : null;
        return reading ? { text: c, reading } : { text: c };
      });
      add({
        start,
        end: stop,
        score: -UNKNOWN_COST * (stop === end ? 1 : stop - start),
        piece: { kind: 'unknown', text, start: offsets[start], furigana },
      });
    }
  }

  // The best path through the sentence (Viterbi): for each candidate, the best way to reach it, counting
  // its score plus how often the corpus puts it right after the piece before (context). Ties go to fewer pieces.
  const startPath: Path = { score: 0, pieces: 0, via: null, key: null, previous: null };
  const endingAt: Path[][] = chars.map(() => []);
  for (let end = 1; end <= chars.length; end += 1) {
    for (const candidate of byEnd[end - 1]) {
      const before = candidate.start === 0 ? [startPath] : endingAt[candidate.start - 1];
      const key = pieceKey(candidate.piece);
      let chosen: Path | null = null;
      for (const path of before) {
        if (path.score === -Infinity) continue;
        const pair = path.key && key ? pairScore(path.key, key) : 0;
        const score = path.score + candidate.score + CONTEXT_WEIGHT * pair;
        const pieces = path.pieces + 1;
        if (!chosen || score > chosen.score + 1e-9 || (Math.abs(score - chosen.score) <= 1e-9 && pieces < chosen.pieces)) {
          chosen = { score, pieces, via: candidate, key, previous: path };
        }
      }
      if (chosen) endingAt[end - 1].push(chosen);
    }
  }
  let last: Path | null = null;
  for (const path of chars.length > 0 ? endingAt[chars.length - 1] : []) {
    if (!last || path.score > last.score + 1e-9 || (Math.abs(path.score - last.score) <= 1e-9 && path.pieces < last.pieces)) {
      last = path;
    }
  }
  const pieces: Piece[] = [];
  const inDoubt = last ? contestedCuts(last, endingAt, pairScore) : () => false;
  for (let path = last; path?.via; path = path.previous) {
    const { piece } = path.via;
    pieces.unshift(piece.kind === 'word' && inDoubt(path.via) ? { ...piece, contested: true } : piece);
  }
  // Adjacent unknown characters read better as one piece, but a sound stays apart from the kanji after it (はっ|薄刃).
  let merged = pieces.reduce<Piece[]>((out, piece) => {
    const last = out[out.length - 1];
    if (
      piece.kind === 'unknown' &&
      last?.kind === 'unknown' &&
      !piece.name &&
      !last.name &&
      !(isKanji(Array.from(piece.text)[0]) && isSoundShape(last.text))
    ) {
      out[out.length - 1] = { ...last, text: last.text + piece.text, furigana: [...last.furigana, ...piece.furigana] };
    } else out.push(piece);
    return out;
  }, []);
  // A whole run of katakana that the words tile only by leaving one kana unknown (アイ + ン + シュタイン), or that is laughter
  // the words cut (ハハハ + ハハ), stays one unknown piece: a name or a sound, not a wrong split.
  // Laughter in hiragana standing alone, which words cut (はは + は: ははは), too.
  for (let i = 0; i < merged.length; i += 1) {
    if (merged[i].kind === 'punctuation' || (i > 0 && merged[i - 1].kind !== 'punctuation')) continue;
    let j = i;
    while (j + 1 < merged.length && merged[j + 1].kind !== 'punctuation') j += 1;
    const run = merged.slice(i, j + 1);
    const text = run.map((p) => p.text).join('');
    // A cry standing alone that UniDic reads as one interjection with a sound's shape, which the words leave partly unread
    // (う + おっ: うおっ, へ + えー: へえ～; docs/breakdown.md 7.6.8), is one piece too: a sound.
    const end = run[run.length - 1].start + run[run.length - 1].text.length;
    const cry =
      hybrid !== undefined &&
      // Not where only a mark of emphasis is unread (うわ + ぁ stays うわぁ), unless the words are single kana (お + ぉ).
      run.some((p) => p.kind === 'unknown' && !p.name && (!(DRAWN_OUT.test(p.text) || EMPHASIS.test(p.text)) || run.every((q) => q.kind === 'unknown' || Array.from(q.text).length === 1))) &&
      // A cry of two kana before a closing ～ (へえ～, おわ～) has a sound's shape once drawn out.
      (isSoundShape(text) || /^[ぁ-ゖ][あいうえおわぁぃぅぇぉゃゅょゎ]$/.test(text)) &&
      oneInterjection(hybrid.morphemes, run[0].start, end);
    if (run.length >= 2 && (/^([はひふへほ])\1+[っー]*$/.test(text) || cry)) merged.splice(i, run.length, { kind: 'unknown', text, start: run[0].start, furigana: [{ text }] });
  }
  for (let i = 0; i < merged.length; i += 1) {
    if (!/^[ァ-ヺー]+$/.test(merged[i].text) || (i > 0 && /[ァ-ヺー]$/.test(merged[i - 1].text))) continue;
    let j = i;
    while (j + 1 < merged.length && /^[ァ-ヺー]+$/.test(merged[j + 1].text) && merged[j + 1].kind !== 'punctuation') j += 1;
    const run = merged.slice(i, j + 1);
    const text = run.map((p) => p.text).join('');
    // One kana, not an emphasis ッ / ー (クルマッ), beside less common words only (ウダウダ, チン + チャ: チンチャ).
    const loneKana = run.some(
      (p) => p.kind === 'unknown' && !p.name && !/^[ッー]+$/.test(p.text) && Array.from(p.text).filter((c) => !BOUND_KATAKANA.test(c)).length === 1,
    );
    const lessCommon = run.every((p) => p.kind !== 'word' || p.match.word.common === false);
    if (run.length >= 2 && run.some((p) => p.kind === 'word') && ((loneKana && lessCommon) || isSoundShape(text)) && run.every((p) => p.kind !== 'unknown' || !p.name)) {
      merged.splice(i, run.length, { kind: 'unknown', text, start: run[0].start, furigana: [{ text }] });
    }
  }
  // Emphasis: a small っ or a long ー after a word, before punctuation or the end (ええっ, すごいっ, 行くぞっ, まじかー),
  // belongs to the word before it and is shown as written, never as an unknown piece. A ー after hiragana is that piece's
  // long vowel wherever it stands (つっつー, ひーの中で).
  for (let i = merged.length - 1; i > 0; i -= 1) {
    const piece = merged[i];
    const before = merged[i - 1];
    const next = merged[i + 1];
    if (piece.kind !== 'unknown' || piece.name) continue;
    if (before.kind !== 'word' && before.kind !== 'grammar') continue;
    // A small vowel after hiragana draws the word out wherever it stands (ちょっとぉ, がぁああ); never a piece of its own.
    // So does the word's last vowel said again, drawn out (もう～う～っ; docs/breakdown.md 7.6.8).
    const again = /^[ー～〜]*([あいうえお])(?:[ー～〜]|\1)*っ*$/.exec(piece.text);
    // A one-kanji word of one mora says its own vowel drawn out (気い, 目え: Kansai; 7.6.8).
    const oneMora = before.kind === 'word' && /^\p{Script=Han}$/u.test(before.text) && /^[ぁ-ゖ]$/.test(before.match.word.reading);
    const lastKana = oneMora && before.kind === 'word' ? before.match.word.reading : before.text.replace(/[ー～〜っ]+$/, '').slice(-1);
    const drawnOut =
      ((DRAWN_OUT.test(piece.text) || /^ー+$/.test(piece.text)) && /[ぁ-ゖ]/.test(before.text.slice(-1))) ||
      (again !== null && before.kind === 'word' && (oneMora || /[ー～〜っ]/.test(piece.text)) && /[ぁ-ゖ]/.test(lastKana) && again[1] === vowelOf(lastKana));
    if (!drawnOut && !EMPHASIS.test(piece.text)) continue;
    if (!drawnOut && next !== undefined && next.kind !== 'punctuation') continue;
    // After katakana a ー is the word's own long vowel (ハリー, メアリー), which the dictionary did not have.
    if (piece.text.startsWith('ー') && isKatakana(before.text.slice(-1))) continue;
    merged.splice(i - 1, 2, { ...before, text: before.text + piece.text, furigana: [...before.furigana, { text: piece.text }] });
  }
  if (hybrid) merged = withUnidicNames(merged, hybrid.morphemes);
  merged = joinSplitNames(merged, names, hybrid?.morphemes);
  // A nickname before an honorific (つーちゃん, あもちゃん): right before ちゃん, くん, さん, 君, たん or っち, a stretch of at
  // most four kana the breakdown can't read (from its first unknown piece) or reads only as two one-kana pieces, not
  // both grammar, is a name. A word of two characters or more stops it, so お母さん, 赤ちゃん and 皆さん stay words; a kanji
  // stops it too (泣くん, where the analysis reads 泣 + くん; kanji names are the names dictionary's).
  for (let h = 1; h < merged.length; h += 1) {
    if (!HONORIFICS.has(merged[h].text) || merged[h].kind === 'punctuation') continue;
    let from = h;
    let length = 0;
    while (from > 0) {
      const p = merged[from - 1];
      const one = (p.kind === 'word' || p.kind === 'grammar') && /^[ぁ-ゖァ-ヺ]$/.test(p.text);
      const unread = p.kind === 'unknown' && !p.name && /^[ぁ-ゖァ-ヺー]+$/.test(p.text);
      if ((!one && !unread) || length + Array.from(p.text).length > 4) break;
      length += Array.from(p.text).length;
      from -= 1;
    }
    // From the first unread piece; of one-kana pieces only the last two (で + あも: あも).
    const firstUnread = merged.slice(from, h).findIndex((p) => p.kind === 'unknown');
    from = firstUnread >= 0 ? from + firstUnread : Math.max(from, h - 2);
    const stretch = merged.slice(from, h);
    const unread = firstUnread >= 0;
    if (!(unread || (stretch.length >= 2 && stretch.some((p) => p.kind !== 'grammar')))) continue;
    const text = stretch.map((p) => p.text).join('');
    merged.splice(from, stretch.length, { kind: 'unknown', text, start: stretch[0].start, furigana: stretch.flatMap((p) => (p.kind === 'punctuation' ? [] : p.furigana)), name: { readings: [], kinds: [] } });
    h = from + 1;
  }
  const marked = markSounds(merged, hybrid?.morphemes);
  if (!hybrid) return marked;
  // An honorific after a name is no cut word, wherever the analysis puts the name's edge (あも|ちゃん, UniDic もちゃん).
  return annotatePieces(marked, hybrid.morphemes, (m, inside) => splitAgrees(m, inside, lookup)).map((piece, at, all) => {
    const before = all[at - 1];
    if (piece.kind !== 'word' || !piece.cut || !NAME_HONORIFICS.has(piece.text) || before?.kind !== 'unknown' || !before.name) return piece;
    const { cut: _cut, ...rest } = piece;
    return rest;
  });
}

/** A way through the line up to a candidate (`breakDownLine`). */
interface Path {
  score: number;
  pieces: number;
  via: Candidate | null;
  key: string | null;
  previous: Path | null;
}

/** A cut this much better than the next one is sure (docs/breakdown.md 7.12: chosen on corpus sentences put in kana). */
const SURE_CUT = 6;
const RIVAL_USES = 20;
/**
 * Whether the line may as well be cut so that a common word runs over a word in kana (お|した in ピアノをおした, 押した): the
 * best way through the line with that word is hardly worse than the one taken. Such a word may be a scrap of the other, so
 * no exercise may ask it. Kanji settle their own cut, and a rare word or a stray kana is no serious rival.
 */
function contestedCuts(best: Path, endingAt: readonly (readonly Path[])[], pairScore: (prev: string, next: string) => number): (chosen: Candidate) => boolean {
  const inKana = (c: Candidate): boolean => c.piece.kind === 'word' && /^[ぁ-ゖー]+$/.test(c.piece.text);
  let any = false;
  for (let path: Path | null = best; path?.via; path = path.previous) any ||= inKana(path.via);
  if (!any) return () => false;
  const startingAt: Path[][] = endingAt.map(() => []);
  for (const paths of endingAt) for (const path of paths) if (path.via) startingAt[path.via.start].push(path);
  // What the best way on from each candidate adds, from the end of the line back.
  const onward = new Map<Path, number>();
  for (let end = endingAt.length; end >= 1; end -= 1) {
    for (const path of endingAt[end - 1]) {
      let most = end === endingAt.length ? 0 : -Infinity;
      for (const next of startingAt[end] ?? []) {
        const pair = path.key && next.key ? pairScore(path.key, next.key) : 0;
        most = Math.max(most, (next.via as Candidate).score + CONTEXT_WEIGHT * pair + (onward.get(next) ?? -Infinity));
      }
      onward.set(path, most);
    }
  }
  /** A particle of several kana that ends inside the word, and a common word after it: まで|きました beside ま|できました. */
  const afterParticle = (path: Path, chosen: Candidate): boolean => {
    const particle = path.previous?.via;
    return particle?.piece.kind === 'grammar' && particle.end - particle.start >= 2 && particle.start < chosen.start && particle.end > chosen.start && particle.end < chosen.end;
  };
  const through = (path: Path): number => best.score - path.score - (onward.get(path) ?? -Infinity);
  return (chosen) => {
    if (!inKana(chosen) || chosen.piece.kind !== 'word') return false;
    const { id: own, word } = chosen.piece.match.word;
    return endingAt.some((paths) =>
      paths.some((path) => {
        const { via, previous } = path;
        if (via?.piece.kind !== 'word' || via.piece.match.word.usage < RIVAL_USES) return false;
        // 日本 or に + 本: a particle, then a common word that takes the rest of this one, or more
        if (via.start > chosen.start && via.start < chosen.end) return via.end >= chosen.end && previous?.via?.piece.kind === 'grammar' && (previous.via.start === chosen.start || afterParticle(path, chosen)) && through(path) < SURE_CUT;
        if (via.start > chosen.start || via.end <= chosen.start) return false;
        // あと of あとで is the same 後
        const over = via.start < chosen.start || (via.end > chosen.end && via.piece.match.word.id !== own && !via.piece.match.word.word.startsWith(word));
        return over && through(path) < SURE_CUT;
      }),
    );
  };
}

/** Whether UniDic reads the text from `start` to `end` as one interjection, perhaps drawn out with ～ (うおっ, へえ～). */
function oneInterjection(morphemes: readonly Morpheme[], start: number, end: number): boolean {
  const inside = morphemes.filter((m) => m.start < end && m.start + m.surface.length > start);
  return (
    inside.length > 0 &&
    inside[0].start === start &&
    inside[inside.length - 1].start + inside[inside.length - 1].surface.length === end &&
    inside[0].pos[0] === '感動詞' &&
    inside.slice(1).every((m) => m.pos[0] === '補助記号' && /^[～〜ー]+$/.test(m.surface))
  );
}

/** Honorifics after a name, kanji names included (礼史さん, 真柴様). */
const NAME_HONORIFICS = new Set([...HONORIFICS, '様', 'さま', '氏']);
const ALL_KANJI_TEXT = /^[\p{Script=Han}々]+$/u;

/**
 * Kanji names the words split into single kanji (docs/breakdown.md 7.6.8). A piece of the split is a one-kanji word as
 * written, an unknown run of kanji, or a name. Where one proper noun of UniDic's (a person or a place, two kanji or more)
 * covers two or more such pieces exactly, they are that name (那須 + 塩原: 那須塩原, 崎 + 陽: 崎陽). Where the names
 * dictionary has two to four kanji of single-kanji pieces as a name, they are one when an honorific follows (礼 + 史 +
 * さん), when a name comes just before (小林 + 礼 + 史: a given name after the surname), or when one of them is unread.
 */
function joinSplitNames(pieces: Piece[], names: ((term: string) => NameInfo | undefined) | undefined, morphemes: readonly Morpheme[] | undefined): Piece[] {
  const bit = (p: Piece | undefined) =>
    p !== undefined &&
    !NAME_HONORIFICS.has(p.text) &&
    ((p.kind === 'word' && Array.from(p.text).length === 1 && ALL_KANJI_TEXT.test(p.text) && p.match.steps.length === 0) ||
      (p.kind === 'unknown' && !p.sound && ALL_KANJI_TEXT.test(p.text)));
  const named = (p: Piece | undefined) => p?.kind === 'unknown' && p.name !== undefined;
  const nameOf = (from: number, to: number, name: NameInfo): Piece => {
    const text = pieces.slice(from, to).map((p) => p.text).join('');
    return { kind: 'unknown', text, start: pieces[from].start, furigana: name.readings[0] ? [{ text, reading: name.readings[0] }] : [{ text }], name };
  };
  const out: Piece[] = [];
  for (let i = 0; i < pieces.length; ) {
    if (!bit(pieces[i])) {
      out.push(pieces[i]);
      i += 1;
      continue;
    }
    let j = i;
    while (bit(pieces[j + 1])) j += 1;
    // The longest stretch of whole pieces (two or more) that is a name, by UniDic's proper nouns, then by the names dictionary.
    let found: { from: number; to: number; name: NameInfo } | null = null;
    for (let from = i; from <= j && !found; from += 1) {
      for (let to = j + 1; to >= from + 2 && !found; to -= 1) {
        const text = pieces.slice(from, to).map((p) => p.text).join('');
        const start = pieces[from].start;
        const proper = morphemes ? unidicProperNoun(start, start + text.length, morphemes) : undefined;
        if (proper) {
          found = { from, to, name: names?.(text) ?? proper };
          continue;
        }
        const length = Array.from(text).length;
        const name = length <= 4 && pieces.slice(from, to).every((p) => !named(p)) ? names?.(text) : undefined;
        if (!name) continue;
        const honorific = to === j + 1 && NAME_HONORIFICS.has(pieces[to]?.text ?? '') && pieces[to].kind !== 'punctuation';
        const afterName = named(pieces[from - 1]);
        const unread = pieces.slice(from, to).some((p) => p.kind === 'unknown' && !p.name);
        if (honorific || afterName || unread) found = { from, to, name };
      }
    }
    if (!found) {
      out.push(...pieces.slice(i, j + 1));
      i = j + 1;
      continue;
    }
    out.push(...pieces.slice(i, found.from), nameOf(found.from, found.to, found.name));
    i = found.to;
  }
  return out;
}

/**
 * Whether the breakdown's pieces inside a morpheme are a right split of it, so its words are not `cut` (docs/breakdown.md
 * 7.6.4): a proper noun (新崎); a compound UniDic has as one word and the dictionary hasn't, split into dictionary words
 * (仕事 + 帰り, ゴミ + 捨てて; 褒め + 言葉, filed under 誉め言葉), the last word perhaps running on with its ending; a command with its よ (頑張れよ: 頑張れ + よ); the past
 * and the って after it (分かっ|たって: 分かった + って).
 */
function splitAgrees(m: Morpheme, inside: readonly Piece[], lookup: (term: string) => readonly Word[]): boolean {
  if (m.pos[1] === '固有名詞') return true;
  // A word said twice, which the dictionary lacks as one (ちょっ + ちょっ, なあ + なあ: docs/breakdown.md 7.6.8).
  if (inside.length === 2 && inside[0].kind === 'word' && inside[1].kind === 'word' && inside[0].text === inside[1].text && inside[0].match.word.id === inside[1].match.word.id) return true;
  const end = m.start + m.surface.length;
  const last = (piece: Piece | undefined) => (piece?.kind === 'word' ? piece.match.steps[piece.match.steps.length - 1] : undefined);
  // The last word may run on with its own ending (ゴミ捨て + て: ゴミ + 捨てて; 結び直し + ます).
  const ending = inside.every((p, at) => p.start >= m.start && (p.start + p.text.length <= end || (at === inside.length - 1 && last(p) !== undefined)));
  // Each word as the dictionary spells it or a form of it (not あん + かけ read as あの + かく).
  const asSpelled = (p: Piece) => p.kind === 'word' && (p.match.steps.length > 0 || p.text === p.match.word.word);
  if (ending && inside.length >= 2 && inside.every(asSpelled)) {
    const lemma = m.lemma.split('-')[0];
    if (!lemma || !lookup(lemma).some((w) => modernSpelling(w.word) === modernSpelling(lemma))) return true;
  }
  // The command may start before the morpheme (持っていけ + よ: UniDic's いけよ; docs/breakdown.md 7.6.8).
  const endsWithin = inside.every((p) => p.start + p.text.length <= end);
  if (endsWithin && inside.length === 2 && m.cForm.startsWith('命令形') && last(inside[0]) === 'Command' && inside[1].text === 'よ') return true;
  return (
    m.pos[0] === '助詞' &&
    /^[ただ]って$/.test(m.surface) &&
    inside.length === 2 &&
    last(inside[0]) === 'Past' &&
    inside[1].start === m.start + 1 &&
    inside[1].text === 'って'
  );
}
