import type { Word } from '@/types/kanji';
import { adverbPartner } from '@/utils/adverbs';
import { BA_SAID_FAST, OLD_ADVERB, RANUKI, ZARU } from '@/utils/deinflect';
import { DOER, ASKING_NOT, asksWithTe, complainsWithTe, FORBIDS } from '@/utils/endings';
import { baseGloss, englishForm, isSuruUse, suruForm } from '@/utils/formEnglish';
import { chunk, englishByRole, type Chunk } from '@/utils/chipEnglish';
import { GRAMMAR_BY_TEXT, MONKA, NO_WAY, PLEASE_DONT, SUBJECT_NO, WITH_LEFT } from '@/utils/grammar';
import { findPattern, GRAMMAR_PATTERNS, insideSetPhrase, saidWithTo } from '@/utils/grammarPatterns';
import { nameLabel } from '@/utils/names';
import type { SentencePhrase } from '@/utils/parse/dependency';
import { QUESTION_WORDS } from '@/utils/questions';
import { stripRuby } from '@/utils/ruby';
import { isPoliteFormula, type Piece } from '@/utils/sentence';

/**
 * The code-made parts of the sentence card (docs/breakdown.md 4): the breakdown's pieces grouped into
 * phrases with their role in the sentence (topic, object, …), what describes what (言われた → こと), forms in
 * plain English, what kind of sentence it is (an apology · polite) and notes from rules. Deterministic and
 * pure, so KanjiApp's breakdown screen and Onigi Reader show the same card. Translation and meaning come
 * from elsewhere (a real subtitle track, or the PC's local AI).
 */

export type PhraseRole =
  | 'topic'
  | 'subject'
  | 'object'
  | 'case'
  | 'of'
  | 'adverb'
  | 'predicate'
  | 'describes'
  | 'connector'
  | 'condition'
  | 'ending'
  | 'loose'
  | 'other';

export interface Phrase {
  /** Index of the first piece (in the breakdown's pieces, punctuation included). */
  first: number;
  text: string;
  /** The content piece (a word or an unknown part); null for a grammar-only phrase. */
  head: ContentPiece | null;
  role: PhraseRole;
  /** Learner label: "topic", "object", "to / at / by", "describes こと", "if / when …". */
  label: string;
  /** The head in plain English: a form ("couldn't eat") or the word's first gloss ("teacher"). */
  english: string | null;
  /** The phrase this one describes (a clause or word before a noun). */
  describes: number | null;
  /** For a describing predicate: the first phrase of its clause (先生に言われた → 先生に). */
  clauseStart: number | null;
  /** A comma (or other punctuation) follows: a clause boundary. */
  pauseAfter: boolean;
  /** With a parse: the phrase (index in the card's phrases) this one depends on, or null for the one that ends the sentence. */
  dependsOn?: number | null;
  /** With a parse: which of the parse's phrases this one is in. The card cuts finer (すたれ and ない are two here, one there). */
  unit?: number;
}

export type SentenceKind =
  | 'statement'
  | 'question'
  | 'wondering'
  | 'request'
  | 'apology'
  | 'thanks'
  | 'invitation'
  | 'command'
  | 'prohibition'
  | 'wish'
  | 'obligation'
  | 'guess'
  | 'explanation'
  | 'pointing out'
  | 'declaration'
  | 'denial';

export type Politeness = 'polite' | 'plain' | 'casual' | 'rough';

export interface SentenceType {
  kind: SentenceKind;
  politeness: Politeness;
  /** "An apology · polite". */
  label: string;
}

/** One of the line's key grammar points, for the card's meaning line: "忘れてきた: 〜てくる = do … and come (here)". */
export interface CardPoint {
  /** The grammar pattern (utils/grammarPatterns.ts), or null for a grammar-table entry (utils/grammar.ts). */
  pattern: string | null;
  text: string;
}

export interface SentenceCard {
  type: SentenceType;
  phrases: Phrase[];
  notes: string[];
  /** At most 3, the least basic chosen first, shown in sentence order. */
  points: CardPoint[];
}

type WordPiece = Extract<Piece, { kind: 'word' }>;
type GrammarPiece = Extract<Piece, { kind: 'grammar' }>;
type ContentPiece = Extract<Piece, { kind: 'word' | 'unknown' }>;

const isVerbClass = (c: string | null) => c !== null && c.startsWith('v') && c !== 'vs';
const isAdjectiveClass = (c: string | null) => c === 'adj-i' || c === 'adj-ix' || c === 'adj-na';
const pos = (word: Word) => word.senses[0]?.pos ?? [];

/** An adjective made into a noun (寒さ): a noun, whatever its class says. */
const isNessNoun = (piece: WordPiece) => piece.match.steps[piece.match.steps.length - 1] === 'さ: …ness (noun)';

/** A noun written with its する (電話する: the breakdown folds する into the noun). */
function withSuru(piece: WordPiece): boolean {
  const word = piece.match.word;
  const suru = word.conjugation === 'vs' || word.senses.some((s) => s.pos.includes('vs'));
  return suru && piece.text.length > word.word.length && piece.text.startsWith(word.word);
}

/** A word that works as a predicate here: a verb or adjective, or a noun + する with its conjugation. */
function isPredicate(piece: Piece | null): boolean {
  if (!piece || piece.kind !== 'word' || isNessNoun(piece)) return false;
  const c = piece.match.word.conjugation;
  if (isVerbClass(c)) return true;
  if (c === 'adj-i' || c === 'adj-ix') return true;
  // A suffix that inflects as an い-adjective though the dictionary gives it no class, when inflected (らしいです, っぽくて).
  if (c === null && piece.match.steps.length > 0 && piece.match.word.senses.some((s) => s.pos.includes('adj-i'))) return true;
  // な-adjectives and nouns + する only when conjugated (静かだ, 勉強した): bare, they are like nouns.
  if ((c === 'adj-na' || c === 'adj-no' || c === 'vs') && piece.match.steps.length > 0) return true;
  return withSuru(piece);
}

/** Sentence-final particles and endings: they set the tone, so they form their own phrase. */
const FINAL = new Set([
  'ね', 'よ', 'よね', 'よな', 'か', 'かな', 'の', 'ぞ', 'ぜ', 'さ', 'っけ', 'じゃん', 'じゃないか',
  'んだ', 'んです', 'のだ', 'のです', 'もん', 'でしょう', 'だろう', 'もんか', 'ってば', 'たまるか',
  // Spoken and Kansai endings (docs/breakdown.md 7.6.7).
  'わ', 'べ', 'っしょ', 'やん', 'やんか', 'やんな', 'やろ', 'やで', 'やねん', 'ねん', 'んや', 'んやろ', 'せやな', 'せやろ', 'そやな', 'そやろ',
]);

/** A particle or ending that sets the tone, as the grammar table has it or as a word read that way (utils/endings.ts). */
const isFinal = (p: Piece) => (p.kind === 'grammar' && FINAL.has(p.grammar.text)) || (p.kind === 'word' && p.ending !== undefined);

const saidAs = (p: Piece) => (p.kind === 'word' ? p.match.word.word : p.text);
const posOf = (p: ContentPiece): string[] => (p.kind === 'word' ? p.match.word.senses[0]?.pos ?? [] : []);
const PREFIXES = new Set(['お', 'ご', '御', '高']);
/** Verbs that only help the て-form before them (教えて|いただけます, 外して|おります). */
const TE_AIDS = new Set(['居る', 'おる', '頂く', '頂ける', '貰う', '貰える', '下さる', '呉れる']);
/** Counters the dictionary lists as plain nouns (円, 分). */
const COUNTERS = new Set(['円', '分', '秒', '時', '時間', '日', '週間', '月', '年', '歳', '人', '本', '枚', '個', '匹', '回', '台', '冊', '杯', '度', '階', '番', '点']);
/** A noun that can be half of a compound: no adverb of time (今日), no pronoun (私). */
const isPlainNoun = (p: ContentPiece) =>
  p.kind === 'word' && posOf(p)[0] === 'n' && !p.match.word.senses.some((s) => s.pos.some((t) => t === 'adv' || t === 'n-adv' || t === 'n-t' || t === 'pn'));

/** Is this piece one phrase with the bare word before it: a prefix's word, a number's counter, a compound, a helper? */
function joins(before: ContentPiece, piece: ContentPiece): boolean {
  if (before.kind !== 'word' || piece.kind !== 'word') return false;
  const a = posOf(before);
  const b = posOf(piece);
  if (a.includes('pref') && PREFIXES.has(before.text)) return true;
  const any = (p: WordPiece, tag: string) => p.match.word.senses.some((s) => s.pos.includes(tag));
  if (a.includes('num') && (any(piece, 'ctr') || b.includes('num') || COUNTERS.has(piece.text))) return true;
  if (/^(?:さん|様|ちゃん|くん)$/.test(piece.text) && (isPlainNoun(before) || a.includes('suf'))) return true;
  if (/^(?:なのに|なので|なのです|なのだ)$/.test(piece.text) && a[0] === 'n') return true;
  if ((isPlainNoun(before) || a.includes('ctr')) && (b[0] === 'suf' || b[0] === 'n-suf')) return true;
  // チャンネル登録, 百円玉: nouns written with no kana between them.
  if ((isPlainNoun(before) || a[0] === 'ctr') && isPlainNoun(piece) && /^[\p{Script=Han}ァ-ヺー]+$/u.test(before.text + piece.text)) return true;
  const last = before.match.steps[before.match.steps.length - 1];
  if (last === 'て-form' && TE_AIDS.has(piece.match.word.word)) return true;
  // 終わり次第, 到着次第
  return piece.match.word.word === '次第' && (last === 'ます-stem' || a.includes('vs'));
}

/** Is the group お or ご with a verb's stem or a する noun, which `verb` (する, いたす) then does humbly? */
function humble(group: { pieces: readonly Piece[]; head: ContentPiece | null }, verb: ContentPiece): boolean {
  const noun = group.head;
  if (noun?.kind !== 'word' || verb.kind !== 'word') return false;
  const marked = /^[おご御]/.test(noun.text) || (group.pieces.length > 1 && /^[おご御]$/.test(group.pieces[0].text));
  return noun.match.word.word === '失礼' || marked && (noun.match.steps.includes('ます-stem') || noun.match.word.conjugation === 'vs' || noun.text.startsWith('ご'));
}

/** The words after which と quotes, whatever stands before it. */
const QUOTING_VERBS = new Set(['思う', '言う', '分かる', '聞く', '考える', '知る', '気付く', '書く', '信じる', '感じる', '答える', '叫ぶ', '呼ぶ', '願う', '祈る', '決める']);
/** After a noun only these quote or name: 友達と聞いた may be "heard with a friend". */
const QUOTING_AFTER_NOUN = new Set(['思う', '言う', '呼ぶ', '書く']);
/** The past of the copula, plain, polite and Kansai (utils/spokenForms.ts): their phrase says "was". */
const PAST_COPULA = new Set(['だった', 'でした', 'やった']);

/** A conjugation step or grammar meaning that marks spoken speech. */
const SPOKEN_STEP = /\((casual|rough|Kansai)/;

/** Parts of speech that are never a whole phrase alone: a part of a compound, a number, a particle. */
const NOT_A_NOUN_ALONE = new Set(['pref', 'suf', 'n-suf', 'n-pref', 'ctr', 'num', 'cop', 'prt', 'aux', 'aux-v', 'aux-adj', 'n-adv', 'n-t']);

/** Parts of speech "ends the sentence (… is …)" is true of, and those it never is (まい, らしい, なのに). */
const CAN_BE_IS = new Set(['n', 'pn', 'num', 'ctr', 'adj-na', 'adj-no']);
const NEVER_IS = new Set(['prt', 'aux', 'aux-v', 'aux-adj', 'suf', 'cop']);
/** Words with such a part of speech that do say "is". */
const COPULA_WORDS = new Set(['なのだ', 'なんだ', 'なんです', 'なのです', 'である', 'で御座います']);

/** Particles whose grammar meaning says more than is true at the end of a phrase (今でも is not "but"). */
const END_PARTICLES: Record<string, string> = {
  でも: 'even …',
  のに: 'although …',
  なのに: 'although …',
  けど: 'but …',
  なんだけど: 'but …',
  ください: 'please …',
};

/** A number as written (２日, 三年). */
const STARTS_WITH_NUMBER = /^[0-9０-９一二三四五六七八九十百千万]/;

/** Nouns that tie a clause to the next (地震の後, 知る限り, 予報通り): they are never a dropped-は topic. */
const RELATIONAL_NOUNS = new Set(['後', '前', '通り', '限り', '以来', '結果', '中', '間', '内', '上', '下', '際', '末', '頃', '時', '為', '度', '分', 'こと', '事', 'もの', '物', 'ところ', '所', 'ほう', '方', '夕べ', '留守中', '今日', '昨日', '明日', '今', '毎日', '毎朝', '最近', '今朝', '昨夜', '今夜']);

/** Labels for particles that mean something else at the very end. */
const FINAL_LABELS: Record<string, string> = {
  の: 'soft question / explanation',
  か: 'question',
};

/** Particles that give the phrase its role, with the learner label. */
const CASE: Record<string, [PhraseRole, string]> = {
  は: ['topic', 'topic (as for …)'],
  も: ['topic', 'also / even'],
  が: ['subject', 'subject'],
  を: ['object', 'object'],
  に: ['case', 'to / at / in'],
  で: ['case', 'at / by / with'],
  へ: ['case', 'towards'],
  と: ['case', 'with / and'],
  から: ['case', 'from'],
  まで: ['case', 'until / as far as'],
  までに: ['case', 'by (deadline)'],
  より: ['case', 'than'],
  の: ['of', "describes the next noun ('s / of)"],
  には: ['topic', 'to / in (as for)'],
  では: ['topic', 'at / in (as for)'],
  にも: ['topic', 'to … too'],
  とは: ['topic', 'as for'],
  って: ['topic', 'topic (casual)'],
};

/** Particles after a verb or adjective that link clauses. */
const LINKS: Record<string, string> = {
  から: 'because …',
  ので: 'because … (so)',
  けど: 'but …',
  けれど: 'but …',
  けれども: 'but …',
  が: 'but …',
  のに: 'although …',
  し: 'and also …',
  と: 'when / if … (or a quote)',
  って: 'quote: "…," (someone) says',
  ても: 'even if …',
  でも: 'even if …',
};

/** Particles after a verb that link it to what follows, in speech especially: [role, label]. か only inside the sentence. */
const VERB_LINKS: Record<string, [PhraseRole, string]> = {
  なら: ['condition', 'if (that is so) …'],
  か: ['connector', 'a question inside the sentence (whether / what …)'],
};

/** って last in the sentence: insisting (わかってるって), or passing on what someone said (休むって). */
const QUOTE_AT_END = 'って at the end: insisting, or passing on what was said';

/** だから and its kin as one piece after a noun (雨だから). */
const BECAUSE = new Set(['だから', 'ですから', 'んだから', 'なんだから', 'のだから']);
/** から after these is "because" (雨だから when the breakdown splits it, 好きなんだから). */
const COPULA_BEFORE_KARA = new Set(['だ', 'です', 'んだ', 'んです', 'のだ', 'のです', 'なんだ', 'だった', 'でした']);

/** Steps that make an adjective an adverb. */
const ADVERB_STEPS = new Set(['Adverb (く)', 'に: adverb', OLD_ADVERB]);

/** Steps that make a verb a condition or a link to what follows. */
const CONDITION_STEPS: Record<string, string> = {
  'たら: if / when': 'if / when …',
  'ば: if': 'if …',
  'なら: if': 'if it is …',
  'ても: even if …': 'even if …',
  'ちゃ: if … (casual ては)': 'if …',
  'たって: even if … (casual ても)': 'even if …',
  ...Object.fromEntries(BA_SAID_FAST.map((step) => [step, 'if …'])),
  'ながら: while …ing': 'while …',
  'ずに: without …ing': 'without …',
};

const firstGloss = (word: Word, verb: boolean) => {
  const gloss = word.senses[0]?.glosses[0];
  return gloss ? baseGloss(gloss, verb) : null;
};

function headEnglish(piece: WordPiece): string | null {
  const { word, steps } = piece.match;
  const verb = isVerbClass(word.conjugation);
  const meaningful = steps.filter((s) => s !== 'Polite' && s !== 'ます-stem');
  if (isSuruUse(word, piece.text) && steps.length > 0) {
    const done = suruForm(word.word, word.senses[0]?.glosses[0] ?? '', steps);
    return done ?? firstGloss(word, false);
  }
  if (meaningful.length > 0 && (verb || isAdjectiveClass(word.conjugation))) {
    const gloss = word.senses[0]?.glosses[0];
    // No English rather than the bare gloss when the form has no template (怒られちゃう isn't "get angry").
    return gloss ? englishForm(gloss, steps, verb, word.word) : null;
  }
  return firstGloss(word, verb);
}

const textOf = (pieces: readonly Piece[]) => pieces.map((p) => p.text).join('');

/**
 * Groups the pieces into phrases and works out each phrase's role. `parse` (the breakdown's `phrases`, Onigi Reader
 * only) says which phrase each depends on: then what a phrase describes is the phrase it really depends on, and its
 * clause is everything that depends on it, instead of the next noun after it.
 */
export function sentenceStructure(pieces: readonly Piece[], parse?: readonly SentencePhrase[]): Phrase[] {
  // 1. Phrases: a content piece with the grammar after it; final particles and endings on their own.
  const groups: { first: number; pieces: Piece[]; head: ContentPiece | null; pauseAfter: boolean; final: boolean; compound?: true; aid?: WordPiece; idiom?: true; humble?: WordPiece; said?: Chunk }[] = [];
  const content = (p: Piece): p is ContentPiece => (p.kind === 'word' && p.ending === undefined) || p.kind === 'unknown';
  const onlyFinalFrom = (index: number) => {
    for (let i = index; i < pieces.length; i += 1) {
      const p = pieces[i];
      if (p.kind === 'punctuation') return true;
      if (!isFinal(p)) return false;
    }
    return true;
  };
  pieces.forEach((piece, index) => {
    const last = groups[groups.length - 1];
    if (piece.kind === 'punctuation') {
      if (last) last.pauseAfter = true;
      return;
    }
    // もう一回, 飲み忘れた, 人気のある: one thing said, one phrase.
    const one = last && !last.pauseAfter ? chunk(last.pieces, piece, pieces.slice(index + 1)) : null;
    if (one && last) {
      // what is before the last word is part of it, no particle of the phrase
      last.idiom = last.pieces.some((p) => p.kind === 'grammar') ? true : last.idiom;
      last.compound = true;
      last.said = one;
      last.pieces.push(piece);
      last.head = piece as ContentPiece;
      return;
    }
    // ないでくれ, ないでください: one request with the verb.
    if (last && ASKING_NOT.test(piece.text) && piece.text !== 'ね' && last.pieces.some((p) => p.kind === 'grammar' && p.grammar === PLEASE_DONT)) {
      last.pieces.push(piece);
      return;
    }
    // 気になる, 気をつけて: a set phrase is one phrase, named by its verb's part in the sentence.
    if (piece.kind === 'word' && piece.idiom !== undefined && last?.head?.kind === 'word' && last.head.idiom === piece.idiom && !last.pauseAfter) {
      last.pieces.push(piece);
      last.head = piece;
      last.idiom = true;
      return;
    }
    // お持ちします, ご連絡いたします: one humble verb.
    if (piece.kind === 'word' && /^(?:為る|する|致す)$/.test(piece.match.word.word) && last?.head?.kind === 'word' && last.pieces[last.pieces.length - 1] === last.head && !last.pauseAfter && humble(last, piece)) {
      last.humble = last.head;
      last.head = piece;
      last.pieces.push(piece);
      return;
    }
    if (content(piece) && last?.head && last.pieces[last.pieces.length - 1] === last.head && !last.pauseAfter && joins(last.head, piece)) {
      // A helper, 次第 and なのに leave the word before them the head; otherwise the later word says what the phrase is.
      if (piece.kind === 'word' && TE_AIDS.has(piece.match.word.word)) last.aid = piece;
      else if (!/^(?:次第|な.*)$/.test(piece.text)) {
        last.head = piece;
        if (!posOf(last.pieces[0] as ContentPiece).includes('pref')) last.compound = true;
      }
      last.pieces.push(piece);
      return;
    }
    const startsPhrase =
      content(piece) ||
      !last ||
      last.pauseAfter ||
      last.final ||
      (isFinal(piece) && onlyFinalFrom(index));
    if (startsPhrase) {
      const final = isFinal(piece) && onlyFinalFrom(index);
      groups.push({ first: index, pieces: [piece], head: content(piece) ? piece : null, pauseAfter: false, final });
    } else {
      last.pieces.push(piece);
    }
  });

  // With a parse: the group each group depends on (the first group with a content piece in the head phrase), or null.
  // A set phrase hangs on the parse by its verb (背の高い人: 高い describes 人, not 背).
  const at = (g: number) => (groups[g].idiom ? groups[g].head! : pieces[groups[g].first]).start;
  const parseOf = (g: number) => (parse ? parse.findIndex((p) => at(g) >= p.start && at(g) < p.end) : -1);
  const parseHeadGroup = (g: number): number | null => {
    const mine = parseOf(g);
    const head = mine >= 0 ? parse![mine].head : -1;
    if (head < 0) return null;
    const inHead = groups.map((_, i) => i).filter((i) => parseOf(i) === head);
    return inHead.find((i) => groups[i].head) ?? null;
  };
  const contentHeads = groups.map((g) => g.head);
  const lastContent = contentHeads.reduce((at, head, i) => (head ? i : at), -1);
  const nextContent = (from: number) => {
    for (let i = from + 1; i < groups.length; i += 1) if (groups[i].head) return i;
    return null;
  };
  const isNounHead = (head: ContentPiece | null) =>
    head !== null &&
    (head.kind === 'unknown' ||
      (head.kind === 'word' && !isPredicate(head) && !['adv', 'adv-to', 'conj', 'adj-pn', 'int', 'prt'].includes(pos(head.match.word)[0] ?? '') &&
        (pos(head.match.word)[0] !== 'exp' || pos(head.match.word).includes('n')))); // 女の子: a phrase that is a noun

  /** 泣くな, 短気だな: the な after it closes the clause. */
  const closedByNa = (g: { pieces: Piece[] } | undefined) => g?.pieces[0].kind === 'word' && g.pieces[0].ending !== undefined;
  /** What is described: in a set phrase it is the noun (苦い describes 味 in 味がする). */
  const nounOf = (g: number): ContentPiece => {
    const { head, pieces: own } = groups[g];
    return head?.kind === 'word' && head.idiom !== undefined ? (own[0] as ContentPiece) : head!;
  };
  const isThatWord = (head: ContentPiece | null | undefined) => head?.kind === 'word' && pos(head.match.word).includes('adj-pn');

  // A line the code already reads as spoken: a casual, rough or Kansai form, or a sentence-final particle or ？.
  const spokenLine =
    pieces.some((p) =>
      p.kind === 'word'
        ? p.match.steps.some((s) => SPOKEN_STEP.test(s))
        : p.kind === 'grammar'
          ? SPOKEN_STEP.test(p.grammar.meaning) || FINAL.has(p.grammar.text)
          : p.kind === 'punctuation' && /[?？]/.test(p.text),
    );
  /**
   * The label of a phrase with no particle and no other role. A particle is only said to be left out in a spoken line,
   * for one standalone noun: before a verb or adjective (は/が/を dropped), or before a pause (は dropped). Everything
   * else the parts of a compound (文法|形式), a prefix, suffix or number, a time or relational noun, a する-noun before
   * its する, a noun before a postposition (について): gets no label.
   */
  const droppedParticleLabel = (index: number): string => {
    const group = groups[index];
    const head = group.head;
    if (!spokenLine || !head || head.kind !== 'word' || group.pieces.length !== 1) return '';
    const word = head.match.word;
    const allPos = word.senses.flatMap((s) => s.pos);
    const first = pos(word)[0] ?? '';
    if (first !== 'n' && first !== 'pn') return '';
    if (allPos.some((p) => NOT_A_NOUN_ALONE.has(p)) || RELATIONAL_NOUNS.has(word.word)) return '';
    const before = groups[index - 1];
    if (before && !before.pauseAfter && before.pieces.length === 1 && isNounHead(before.head)) return ''; // a chain of nouns: a compound
    const after = groups[index + 1];
    if (!after?.head || after.head.kind !== 'word') return '';
    if (group.pauseAfter) return isNounHead(after.head) && after.pieces.length === 1 && after.pauseAfter ? '' : 'topic (は left out)';
    if (!isPredicate(after.head)) return '';
    const afterPos = after.head.match.word.senses.flatMap((s) => s.pos);
    if (afterPos.some((p) => p.startsWith('vs')) && (afterPos.includes('vs-i') || afterPos.includes('vs-s') || allPos.includes('vs'))) return ''; // 湿布|しなさい
    if (/^(では|じゃ)/.test(after.head.text)) return ''; // 私|ではなく: the negative of だ, not a verb
    return '(particle left out)';
  };

  // 2. Roles.
  /** The analysis says copula; else, "A は … で、B は …" at a sentence that ends in "is". */
  const isCopulaDe = (particle: GrammarPiece, from: number) => {
    if (particle.role === 'copula') return true;
    const topic = (p: Piece) => p.kind === 'grammar' && p.grammar.text === 'は';
    const end = [...pieces].reverse().find((p) => p.kind !== 'punctuation' && !isFinal(p));
    return pieces.slice(0, from).some(topic) && pieces.slice(from + 1).some(topic) && end?.kind === 'grammar' && end.grammar.kind === 'copula';
  };

  /** な-adjectives with something between them and their noun: what is before them is not said to be their clause. */
  const setApart = new Set<number>();
  const phrases: Phrase[] = groups.map((group, index) => {
    const head = group.head;
    // A set phrase's own particle (気に) is no case of the phrase.
    const own = group.idiom ? group.pieces.slice(group.pieces.indexOf(head!) + 1) : group.pieces;
    const particles = own.filter((p): p is GrammarPiece => p.kind === 'grammar');
    const phrase: Phrase = {
      first: group.first,
      text: textOf(group.pieces),
      head,
      role: 'other',
      label: '',
      english: group.said ? group.said.english : group.humble ? headEnglish(group.humble) : group.idiom && head?.kind === 'word' ? head.idiom! : head?.kind === 'word' && !group.compound ? headEnglish(head) : null,
      describes: null,
      clauseStart: null,
      pauseAfter: group.pauseAfter,
    };
    if (!head) {
      const first = group.pieces[0];
      if (first.kind === 'word') {
        phrase.role = 'ending';
        phrase.label = first.ending!;
        return phrase;
      }
      const g = particles[0] ?? (group.pieces[0] as GrammarPiece);
      phrase.role = group.final ? 'ending' : g.grammar.kind === 'conjunction' ? 'connector' : 'other';
      phrase.label = (group.final && FINAL_LABELS[g.grammar.text]) || stripRuby(g.grammar.meaning);
      phrase.english = null;
      return phrase;
    }
    if (head.kind === 'unknown') {
      phrase.role = 'other';
      phrase.label = head.name ? `name · ${nameLabel(head.name.kinds)}` : head.sound ? 'sound' : 'not in the dictionary (a name?)';
      return phrase;
    }
    const word = head.match.word;
    const lastParticle = particles[particles.length - 1]?.grammar.text;
    const limit = particles.find((p) => ['だけ', 'しか', 'ばかり', 'ほど', 'くらい', 'ぐらい', 'など', 'とか', 'ずつ'].includes(p.grammar.text));
    const withLimit = (label: string) => (limit ? `${label} · ${stripRuby(limit.grammar.meaning)}` : label);
    const nextVerb = groups[index + 1]?.head;
    const nextSaid = nextVerb ? saidAs(nextVerb) : '';
    if (lastParticle === 'と' && (QUOTING_AFTER_NOUN.has(nextSaid) || (QUOTING_VERBS.has(nextSaid) && (isPredicate(head) || particles.some((p) => p.grammar.kind === 'copula'))))) {
      phrase.role = 'connector';
      phrase.label = 'quote: what is said or thought';
      return phrase;
    }
    if (group.pieces.some((p) => p !== head && /^なのに$/.test(p.text))) {
      phrase.role = 'connector';
      phrase.label = 'although …';
      return phrase;
    }
    if (group.pieces.some((p) => p !== head && p.text === 'なので')) {
      phrase.role = 'connector';
      phrase.label = 'because …';
      return phrase;
    }
    if (group.pieces.some((p) => p !== head && p.kind === 'word' && p.match.word.word === '次第')) {
      phrase.role = 'connector';
      phrase.label = 'as soon as …';
      return phrase;
    }
    // 医者で、母は…: the で of "is", which carries the sentence on.
    const particle = particles[particles.length - 1];
    if (lastParticle === 'で' && group.pauseAfter && index < lastContent && !isPredicate(head) && isCopulaDe(particle, group.first)) {
      phrase.role = 'predicate';
      phrase.label = 'predicate (… is, and)';
      return phrase;
    }
    // ございませんが, ですが: after something already said whole, が is "but".
    if (lastParticle === 'が' && !isPredicate(head) && /(?:ます|ません|ました|です)が$/.test(phrase.text)) {
      phrase.role = 'connector';
      phrase.label = 'but …';
      return phrase;
    }

    // 推しが, 私の推し: a stem that a particle or の makes a noun.
    // さんさんと, 堂々と: the と is how it is done, no "with" or "and".
    if (lastParticle === 'と' && saidWithTo(head)) {
      phrase.role = 'adverb';
      phrase.label = 'adverb (how)';
      return phrase;
    }

    const stemNoun =
      head.match.steps.join() === 'ます-stem' &&
      (/^[がはをもの]$/.test(lastParticle ?? '') || groups[index - 1]?.pieces.some((p) => p.text === 'の') === true);

    if (isPredicate(head) && !stemNoun) {
      const verbSteps = (group.aid ?? head).match.steps;
      const lastStep = verbSteps[verbSteps.length - 1] ?? '';
      const spokenLink = lastParticle ? VERB_LINKS[lastParticle] : undefined;
      const nextHead = groups[index + 1]?.head;
      const nextWord = nextHead?.kind === 'word' ? nextHead.match.word.word : null;
      const nominal = particles.some((p) => p.grammar.text === 'の') && lastParticle !== undefined && lastParticle !== 'の' && CASE[lastParticle];
      if (particles.some((p) => p.grammar === WITH_LEFT)) {
        phrase.role = 'connector';
        phrase.label = 'with it left so';
      } else if (head.teUse === 'may') {
        phrase.role = 'predicate';
        phrase.label = 'may …? (asking leave)';
      } else if (particles.some((p) => p.grammar === PLEASE_DONT)) {
        phrase.role = 'predicate';
        phrase.label = 'please don’t …';
      } else if (nominal) {
        // 諦めるのは, 回想するのが: the verb made into a noun ("giving up"), before が or と read as links.
        const [role, label] = CASE[lastParticle!];
        phrase.role = role;
        phrase.label = `${label}: the act of …`;
      } else if (!lastParticle && ADVERB_STEPS.has(lastStep) && nextWord !== '違い' && nextWord !== 'ちがい') {
        // 早く, 別に, ほんとに: an adjective made into an adverb.
        phrase.role = 'adverb';
        phrase.label = 'adverb (how)';
      } else if (lastParticle === 'って' && index === lastContent) {
        phrase.role = 'predicate';
        phrase.label = QUOTE_AT_END;
      } else if (lastParticle && CASE[lastParticle] && lastStep === 'に: adverb' && word.conjugation === 'adj-no') {
        phrase.role = 'predicate'; // 永遠には: no verb, and no case of one
      } else if (lastParticle === 'とは') {
        phrase.role = 'connector';
        phrase.label =
          nextWord === '限る' ? 'not necessarily … (〜とは限らない)' : nextWord === '思う' ? 'that … (〜とは思わなかった: often a surprise)' : 'that … (とは: what is said or thought)';
      } else if (spokenLink && (lastParticle !== 'か' || index !== lastContent)) {
        [phrase.role, phrase.label] = spokenLink;
      } else if (lastParticle === 'しか' || limit?.grammar.text === 'しか') {
        phrase.role = 'connector';
        phrase.label = 'nothing but … (with a negative: no choice but to …)';
      } else if (lastStep === 'ます-stem' && lastParticle === 'に') {
        phrase.role = 'connector';
        phrase.label = 'in order to … (with a verb of going or coming)';
      } else if (lastStep === 'て-form' && lastParticle === 'から') {
        phrase.role = 'connector';
        phrase.label = 'after …';
      } else if (lastParticle && LINKS[lastParticle] && !(lastParticle === 'の')) {
        phrase.role = 'connector';
        phrase.label = LINKS[lastParticle];
      } else if (particles.some((p) => p.grammar.text === 'の') && lastParticle && CASE[lastParticle]) {
        // 諦めるのは: the verb made into a noun ("giving up").
        const [role, label] = CASE[lastParticle];
        phrase.role = role;
        phrase.label = `${label}: the act of …`;
      } else if (CONDITION_STEPS[lastStep]) {
        phrase.role = 'condition';
        phrase.label = CONDITION_STEPS[lastStep];
      } else if (index === lastContent && asksWithTe(pieces, pieces.indexOf(head))) {
        phrase.role = 'predicate';
        phrase.label = 'ends in the て-form: a casual request';
      } else if (lastStep === 'て-form' || lastStep === 'で: … and') {
        phrase.role = index === lastContent ? 'predicate' : 'connector';
        const told = pieces.slice(0, group.first).some((p) => p.kind === 'grammar' && (p.grammar.text === 'が' || p.grammar.text === 'は'));
        const open = told || complainsWithTe(pieces, pieces.indexOf(head)) ? 'ends in the て-form: left open' : 'ends in the て-form: a casual request, or left open';
        phrase.label = index === lastContent ? open : 'and then … / and …';
      } else {
        const next = parse ? parseHeadGroup(index) : nextContent(index);
        const plain = !verbSteps.some((s) => s.startsWith('Polite') || s.startsWith("Let's"));
        // 静かなその朝, 静かな town, 静かな、…: a な-adjective before its noun, with something in between.
        const after = groups[index + 1];
        const apart =
          lastStep === 'な: before a noun' &&
          group.pieces.length === 1 &&
          (!after || after.head !== null) &&
          (group.pauseAfter || isThatWord(after?.head) || (after?.head?.kind === 'unknown' && /^[A-Za-z]/.test(after.head.text)));
        // 泣くな、男だろ: the な closes the clause, so 泣く describes nothing
        // So does the musing な: 寒いな今日は
        const mused = group.pieces.some((p) => p.kind === 'word' && p.ending !== undefined);
        if (next !== null && !lastParticle && !mused && plain && !group.pauseAfter && !closedByNa(groups[index + 1]) && isNounHead(nounOf(next))) {
          phrase.role = 'describes';
          phrase.describes = next;
          phrase.label = `describes ${textOf([nounOf(next)])}`;
        } else if (apart) {
          let noun = parse ? next : null;
          if (noun === null || !isNounHead(groups[noun].head)) {
            noun = index + 1;
            while (isThatWord(groups[noun]?.head)) noun += 1;
          }
          phrase.role = 'describes';
          setApart.add(index);
          // An English word is not named: it may be no noun (きれいな In the end).
          const target = groups[noun]?.head ?? null;
          phrase.describes = target?.kind === 'word' && isNounHead(target) ? noun : null;
          phrase.label = phrase.describes !== null ? `describes ${textOf([target!])}` : 'describes the next noun';
        } else {
          phrase.role = 'predicate';
          // 当然だ: an adj-no word is no verb.
          const verb = word.conjugation !== 'adj-no' || withSuru(head);
          phrase.label = index === lastContent ? (verb ? 'main verb' : 'main predicate') : verb ? 'verb' : 'predicate';
          if (isAdjectiveClass(word.conjugation) || (word.conjugation === null && word.senses.some((s) => s.pos.includes('adj-i')))) phrase.label = index === lastContent ? 'main predicate' : 'predicate';
        }
      }
      return phrase;
    }

    if (lastParticle && BECAUSE.has(lastParticle)) {
      phrase.role = 'connector';
      phrase.label = 'because …';
      return phrase;
    }
    if (lastParticle === 'から' && (COPULA_BEFORE_KARA.has(particles[particles.length - 2]?.grammar.text ?? '') || /ない$/.test(head.text))) {
      // わけじゃないんだから, 雨だから: "because", not "from".
      phrase.role = 'connector';
      phrase.label = 'because …';
      return phrase;
    }
    if (lastParticle === 'だって' && index === lastContent) {
      phrase.role = 'predicate';
      // いつだって, 何度だって: "even", not something heard.
      const asked = isQuestionWord(head) || word.word.startsWith('何') || pos(word).includes('num') || STARTS_WITH_NUMBER.test(head.text);
      phrase.label = asked ? 'even …' : '…, I heard (だって: passing on what was said)';
      return phrase;
    }
    if (lastParticle === 'って' && index === lastContent) {
      phrase.role = 'predicate';
      phrase.label = QUOTE_AT_END;
      return phrase;
    }
    if (particles.some((p) => p.grammar === SUBJECT_NO)) {
      phrase.role = 'subject';
      phrase.label = 'subject (inside the description)';
      return phrase;
    }
    if (lastParticle && CASE[lastParticle]) {
      const [role, label] = CASE[lastParticle];
      phrase.role = role;
      phrase.label = withLimit(label);
      if (role === 'of') {
        const next = parse ? parseHeadGroup(index) : nextContent(index);
        if (next !== null && (!parse || isNounHead(nounOf(next)))) {
          phrase.describes = next;
          phrase.label = withLimit(`describes ${textOf([nounOf(next)])} ('s / of)`);
        }
      }
      return phrase;
    }
    const copula = particles.find((p) => p.grammar.kind === 'copula');
    if (copula && copula.grammar.text === 'なら') {
      // 明日なら: "if it's …", no "is"
      phrase.role = 'condition';
      phrase.label = 'if it’s … / as for …';
      return phrase;
    }
    if (copula) {
      phrase.role = 'predicate';
      const be = PAST_COPULA.has(copula.grammar.text) ? 'was' : 'is';
      phrase.label = index === lastContent ? `main predicate (… ${be})` : `predicate (… ${be})`;
      return phrase;
    }
    const wordPos = pos(word);
    // ねえ、聞いて: calling to someone, not the ending particle.
    if (index === 0 && !lastParticle && word.word === 'ね' && /^ね[えぇ]/.test(head.text)) {
      phrase.role = 'adverb';
      phrase.label = 'exclamation / set phrase';
      return phrase;
    }
    // 私なんか: said of the word before it, and playing it down.
    const prior = groups[index - 1];
    if (!lastParticle && word.word === 'なんか' && prior && !prior.pauseAfter && isNounHead(prior.head)) {
      phrase.role = 'adverb';
      phrase.label = 'the likes of … (playing it down)';
      return phrase;
    }
    // マジで: "seriously", not "is serious and …".
    if (!lastParticle && ADVERB_DE.has(word.word) && head.match.steps.some((s) => s.startsWith('で'))) {
      phrase.role = 'adverb';
      phrase.label = 'adverb (how)';
      phrase.english = null;
      return phrase;
    }
    // おかえり、: the greeting itself
    if (index === 0 && !lastParticle && word.word === 'お帰り') {
      phrase.role = 'adverb';
      phrase.label = 'set expression';
      return phrase;
    }
    // 履いたまま: left as it is
    if (word.word === 'まま' && !lastParticle) {
      phrase.role = 'adverb';
      phrase.label = 'left as it is';
      return phrase;
    }
    const timed = ['時', 'とき', '頃', 'ころ', '間', 'うち', '瞬間', '途端'].includes(word.word);
    if (!lastParticle && timed && wordPos[0] !== 'suf') {
      phrase.role = 'adverb';
      phrase.label = 'when (time)';
      return phrase;
    }
    if (wordPos[0] === 'int') {
      phrase.role = index === lastContent ? 'predicate' : 'adverb';
      // In the middle, not one that runs on from what is before it. At the end it is one, but for a そうです of hearsay
      // (亡くなったそうです), a ごらん after a て-form (見てごらん) and a verb after its が (穴があいた).
      const before = groups[index - 1];
      const beforeHead = before?.head?.kind === 'word' ? before.head : null;
      const lastBefore = before?.pieces[before.pieces.length - 1];
      const runsOn =
        index === lastContent
          ? (word.word === 'そうです' && index > 0) ||
            (word.word === 'ご覧' && beforeHead?.match.steps[beforeHead.match.steps.length - 1] === 'て-form') ||
            (lastBefore?.kind === 'grammar' && lastBefore.grammar.text === 'が')
          : before !== undefined &&
            !before.pauseAfter &&
            !(beforeHead && pos(beforeHead.match.word)[0] === 'int') &&
            groups.filter((g) => g.head).length > 1;
      phrase.label = runsOn ? '' : 'exclamation / set phrase';
      return phrase;
    }
    if (wordPos[0] === 'exp' && !wordPos.includes('n') && !lastParticle) {
      phrase.role = index === lastContent ? 'predicate' : 'adverb';
      phrase.label = 'set expression';
      return phrase;
    }
    if (wordPos.includes('adj-pn')) {
      const next = parse ? parseHeadGroup(index) : nextContent(index);
      phrase.role = 'describes';
      phrase.describes = next;
      // そんな気がする: said of the 気, though the set phrase's verb heads the group
      phrase.label = next !== null ? `describes ${textOf([nounOf(next)])}` : 'describes the next noun';
      return phrase;
    }
    if (wordPos[0] === 'adv' || wordPos[0] === 'adv-to' || (wordPos.includes('adv') && !lastParticle)) {
      phrase.role = 'adverb';
      phrase.label = wordPos[0] === 'n' ? withLimit('when / how much') : withLimit('adverb');
      return phrase;
    }
    if (wordPos.includes('conj')) {
      phrase.role = 'connector';
      phrase.label = phrase.english ?? 'links clauses';
      return phrase;
    }
    if (limit) {
      phrase.role = 'case';
      phrase.label = stripRuby(limit.grammar.meaning);
      return phrase;
    }
    if (index === lastContent && word.word === 'らしい') {
      phrase.role = 'predicate';
      phrase.label = '…, apparently';
      return phrase;
    }
    if (index === lastContent) {
      phrase.role = 'predicate';
      const particle = particles[particles.length - 1]?.grammar;
      const isIt = COPULA_WORDS.has(word.word) || isNessNoun(head) || (wordPos.some((p) => CAN_BE_IS.has(p)) && !wordPos.some((p) => NEVER_IS.has(p)));
      // 今でも: the particle says what it is. ご注意ください: a request, inside the word.
      if (particle && ['particle', 'conjunction', 'ending'].includes(particle.kind)) {
        // 水をください gives something, so it keeps "please (give)".
        const given = particle.text === 'ください' && particles.some((p) => p.grammar.text === 'を');
        phrase.label = (!given && END_PARTICLES[particle.text]) || stripRuby(particle.meaning);
      }
      else phrase.label = isIt && !/(ください|下さい)(ませ)?$/.test(head.text) ? 'ends the sentence (… is / the thing is)' : '';
      return phrase;
    }
    phrase.role = 'loose';
    phrase.label = droppedParticleLabel(index);
    return phrase;
  });

  // 3. Passive: に marks who did it.
  phrases.forEach((phrase, index) => {
    if (phrase.role !== 'case' || !phrase.text.endsWith('に')) return;
    // A さ noun still ends the search, so the に of a time before it is not handed on to a later passive.
    const predicate = phrases.slice(index + 1).find((p) => isPredicate(p.head) || (p.head?.kind === 'word' && isNessNoun(p.head)));
    // Not a time or a number (春に, ２日に, 1990年に).
    const word = phrase.head?.kind === 'word' ? phrase.head.match.word : null;
    const before = phrases[index - 1]?.head;
    const when =
      STARTS_WITH_NUMBER.test(phrase.text) ||
      (word !== null && ((pos(word).includes('adv') && !pos(word).includes('pn')) || pos(word).includes('num'))) ||
      (before?.kind === 'word' && pos(before.match.word).includes('num')) ||
      /^[0-9０-９]+$/.test(before?.text ?? ''); // 1989|年に: the number as a piece of its own
    const doer = (DOER.test(phrase.text.slice(0, -1)) || (phrase.text === '雨に' && predicate?.head?.kind === 'word' && predicate.head.match.word.word === '降る')) || (phrase.head?.kind === 'unknown' && phrase.head.name !== undefined);
    if (!when && doer && predicate && predicate.head?.kind === 'word' && predicate.head.match.steps.some((s) => s === 'Passive' || s.startsWith('Made to'))) {
      phrase.label = 'by (who did it, passive)';
    }
  });

  // ご利用になる, お帰りになりました: one honorific verb; its に is no "to".
  phrases.forEach((phrase, index) => {
    const head = phrase.head;
    const verb = phrases[index + 1]?.head;
    if (head?.kind !== 'word' || verb?.kind !== 'word' || verb.match.word.word !== '成る') return;
    if (!/^[おご御]/.test(phrase.text) || !phrase.text.endsWith('に') || NOT_HONORIFIC.has(head.match.word.word)) return;
    const acts = head.match.steps.includes('ます-stem') || head.match.word.conjugation === 'vs' || HONORIFIC_NOUNS.has(head.match.word.word);
    if (acts) phrase.label = 'honorific: … になる (what they do)';
  });

  // 4. A clause before a noun: the phrases right before a describing predicate belong to it.
  const inClause = new Set<PhraseRole>(['subject', 'object', 'case', 'adverb', 'of', 'loose']);
  phrases.forEach((phrase, index) => {
    if (phrase.role !== 'describes' || !isPredicate(phrase.head) || setApart.has(index)) return;
    let start = index;
    if (parse) {
      // The clause is everything that depends on this predicate, directly or through another phrase.
      const reaches = (g: number): boolean => {
        for (let at: number | null = parseHeadGroup(g), steps = 0; at !== null && steps < groups.length; at = parseHeadGroup(at), steps += 1) {
          if (at === index) return true;
        }
        return false;
      };
      for (let g = 0; g < index; g += 1) {
        if (reaches(g)) {
          start = g;
          break;
        }
      }
    } else {
      // A bare さ noun (若さという) does not carry the clause further back.
      const bare = (p: Phrase) => p.role === 'loose' && p.head?.kind === 'word' && isNessNoun(p.head);
      while (start > 0 && inClause.has(phrases[start - 1].role) && !phrases[start - 1].pauseAfter && !bare(phrases[start - 1])) start -= 1;
    }
    if (start < index) phrase.clauseStart = start;
  });
  if (parse) {
    phrases.forEach((phrase, index) => {
      phrase.dependsOn = parseHeadGroup(index);
      phrase.unit = parseOf(index);
    });
  }
  // A phrase with nothing to call it still gets the little that is sure.
  phrases.forEach((phrase, index) => {
    const head = phrase.head;
    if (head?.kind !== 'word') return;
    const own = groups[index].pieces;
    const last = own[own.length - 1];
    if (own.some((p) => p.kind === 'grammar' && p.grammar === NO_WAY)) {
      phrase.role = 'predicate';
      phrase.label = 'strong “no” (never …!)';
      return;
    }
    const next = phrases[index + 1]?.head;
    const nextWord = next?.kind === 'word' ? next.match.word.word : '';
    // 行ったことある: the こと of experience
    if (phrase.label === '' && head.match.word.word === '事' && /^(?:ある|有る|無い|ない)$/.test(nextWord)) phrase.label = 'the experience (of doing it)';
    // ビール二本: what is counted, its number after it
    else if (phrase.label === '' && /^[0-9０-９一二三四五六七八九十百千何]/.test(phrases[index + 1]?.text ?? '') && last === head) phrase.label = 'what is counted';
    if (phrase.label !== '') return;
    if (head.match.word.word === 'かも知れない') phrase.label = last.text === 'し' ? 'maybe …, and (a reason)' : 'maybe …';
    else if (last.kind === 'grammar' && /^(?:なのに|のに)$/.test(last.text)) phrase.label = 'although …';
    else if (nextWord === 'となる') phrase.label = 'what it becomes';
  });
  // あればいいのに: a wish, not "good, although".
  phrases.forEach((phrase, index) => {
    const own = groups[index].pieces;
    const before = groups[index - 1]?.head;
    if (phrase.head?.kind === 'word' && /^(?:いい|良い|よい)$/.test(phrase.head.text) && own[own.length - 1].text === 'のに' && before?.kind === 'word' && before.match.steps.some((s) => /^(?:ば|たら)/.test(s))) {
      phrase.label = 'if only … / I wish …';
    }
  });
  phrases.forEach((phrase, index) => {
    const own = groups[index].pieces;
    const head = groups[index].head;
    const word = head?.kind === 'word' ? head.match.word.word : '';
    const next = groups[index + 1]?.head;
    const nextWord = next?.kind === 'word' ? next.match.word.word : '';
    // 二人で過ごした夏: the noun the line ends in, no time phrase
    if (phrase.label === 'when / how much' && index === lastContent && phrases[index - 1]?.describes === index) phrase.label = 'ends the sentence (… is / the thing is)';
    else if (phrase.text === '二人で') phrase.label = 'together';
    else if (word === '事' && own.length === 1 && /^(?:言う|聞く|考える)$/.test(nextWord) && (phrase.label === '' || phrase.label === 'what is counted')) phrase.label = 'object (を left out)';
    else if (own[own.length - 1].text === 'まで' && head !== null && isPredicate(head)) phrase.label = 'until …';
    // 子供じゃない: the "not" is the whole point
    const denial = own.find((p) => p.kind === 'grammar' && /^(?:isn't|wasn't)/.test(p.grammar.meaning));
    if (denial?.kind === 'grammar') phrase.label = phrase.label.replace('(… is', denial.grammar.meaning.startsWith('wasn') ? '(… wasn’t' : '(… isn’t');
  });
  const chips = groups.map((group, index) => ({ chip: phrases[index], pieces: group.pieces, head: group.head?.kind === 'word' && !group.said ? group.head : null }));
  englishByRole(chips, pieces);
  groups.forEach((group, index) => {
    if (group.said?.label) phrases[index].label = group.said.label;
  });
  return phrases;
}

const KIND_LABELS: Record<SentenceKind, string> = {
  statement: 'A statement',
  question: 'A question',
  wondering: 'Wondering',
  request: 'A request',
  apology: 'An apology',
  thanks: 'Thanks',
  invitation: 'An invitation',
  command: 'A command',
  prohibition: 'Telling someone not to',
  wish: 'A wish',
  obligation: 'Something that must be done',
  guess: 'A guess',
  explanation: 'An explanation',
  'pointing out': 'Pointing something out',
  declaration: 'A strong statement',
  denial: 'A strong “no”',
};

/** Question words (utils/questions.ts and their kin), as a word's spelling or reading. */
const QUESTION_WORD_FORMS = new Set([
  ...QUESTION_WORDS.flatMap((q) => [q.text, q.reading]),
  'なん', 'なぜ', '何故', 'なんで', '何で', 'どの', 'どちら', 'どっち', 'いくつ', 'どのくらい', 'どの位', 'どうやって', 'いかが', '如何',
]);
/** Question endings the dictionary has as words: they end a question without か as a grammar piece. */
const QUESTION_ENDINGS = new Set(['でしょうか', 'ましょうか', 'かい']);
/** Endings that make a question word's sentence wondering rather than asking. */
const WONDERING_ENDINGS = new Set(['だろう', 'でしょう', 'んだろう', 'のだろう', 'かな', 'かしら', 'だろうか']);
/** Grammar endings that leave a question word's sentence a question: の, んだ, plain だ. */
const ASKING_ENDINGS = new Set(['の', 'んだ', 'のだ', 'んです', 'のです', 'なの', 'だ']);

/** 何年, 何時: 何 + a counter or noun, a question word too (not 何か, 何も, 何とか, nor 何十 / 何百 "many"). */
const isNanWord = (word: Word) =>
  word.word.length <= 3 && word.word.startsWith('何') && pos(word)[0] === 'n' && !/[かも]$/.test(word.word) && !/^何[十百千万億倍]/.test(word.word);
// The spelling, or the kana of a word usually spelled in kanji: 何処 / どこ, 幾つ / いくつ, 幾ら / いくら (not 動 read どう).
const isQuestionWord = (piece: WordPiece) =>
  QUESTION_WORD_FORMS.has(piece.match.word.word) || (piece.text === piece.match.word.reading && QUESTION_WORD_FORMS.has(piece.text)) || isNanWord(piece.match.word);
/** After a question word these make it "any / every / no matter" (誰にも, 何よりも, 何といっても, いつだって), not a question. */
const NOT_ASKING_AFTER = /も|^(と|という|といって|って|だって|やら|だか|として|とか)$/;

/**
 * Whether a question word asks here: not before か / も / でも (何か, 誰も, 何でも), and with no か later in the sentence
 * (何を言ってるのかわからない asks nothing) nor a ても after it (何を言っても: whatever).
 */
function asksWithAWord(pieces: readonly Piece[]): boolean {
  const content = pieces.filter((p) => p.kind !== 'punctuation');
  const at = content.findIndex((p) => p.kind === 'word' && isQuestionWord(p));
  // 何たる, 何より: an exclamation, "above all"; 何から何まで "everything"; なんで right after a noun is なので (because).
  if (at >= 0 && /^(何|なん|なに)(たる|より)/.test(content[at].text + (content[at + 1]?.text ?? ''))) return false;
  if (at >= 0 && /何から何まで/.test(textOf(content))) return false;
  if (at > 0 && content[at].text === 'なんで' && content[at - 1].kind === 'word') return false;
  if (at < 0) return false;
  // 何十, 何百: "many" (何 then a number). A question word never takes は (何はさておき, 何はともあれ).
  if (/^[十百千万億倍]/.test(content[at + 1]?.text ?? '')) return false;
  if (content[at + 1]?.kind === 'grammar' && content[at + 1].text === 'は') return false;
  return !content.slice(at + 1).some(
    (p) =>
      (p.kind === 'grammar' && (p.grammar.text === 'か' || NOT_ASKING_AFTER.test(p.grammar.text))) ||
      (p.kind === 'word' && (p.match.steps.some((s) => s.startsWith('ても') || s.startsWith('たって')) || /^(か|かも|と言う|という|といった)$|も$/.test(p.match.word.word))),
  );
}

/** 〜わけじゃない, "it's not that …": a たい before it is not a wish (行きたくないわけじゃない). */
const WAKE_JANAI = ['訳じゃない', 'わけじゃない', '訳ではない', 'わけではない', '訳でもない'];

/** The words, forms and grammar of some pieces, as the sentence type looks them up. */
function typeView(pieces: readonly Piece[]) {
  const words = pieces.filter((p): p is WordPiece => p.kind === 'word');
  const grammar = pieces.filter((p): p is GrammarPiece => p.kind === 'grammar').map((p) => p.grammar.text);
  const steps = words.flatMap((w) => w.match.steps);
  const content = pieces.filter((p) => p.kind !== 'punctuation');
  const last = content[content.length - 1];
  return {
    grammar,
    steps,
    hasStep: (prefix: string) => steps.some((s) => s.startsWith(prefix)),
    hasWord: (...forms: string[]) => words.some((w) => forms.includes(w.match.word.word) || forms.includes(w.match.word.reading)),
    endsWith: (...texts: string[]) => last?.kind === 'grammar' && texts.includes(last.grammar.text),
  };
}

/**
 * Where the main predicate begins, as an index into the pieces: with a parse, the one phrase that depends on nothing (and
 * what follows it, the endings). 0, the whole sentence, without a parse or when it does not name exactly one.
 */
function mainPredicateFrom(phrases: readonly Phrase[] | undefined): number {
  if (!phrases || phrases[0]?.dependsOn === undefined) return 0;
  const roots = phrases.filter((p) => p.dependsOn === null && p.head !== null);
  // The card's phrases are finer than the parse's: one root may be two of them (すたれ + ない).
  return roots.length > 0 && roots.every((p) => p.unit === roots[0].unit) ? roots[0].first : 0;
}

const FIRST_PERSON = ['私', 'わたし', 'あたし', '僕', 'ぼく', '俺', 'おれ', '我々', 'うち'];

/** Endings that settle a question word's line as something said, not asked (どうも…ね, 何だ…よ). */
const NOT_ASKING_LAST = new Set(['ね', 'よ', 'な', 'わ', 'ぞ', 'ぜ', 'さ', 'は', 'も', 'を', 'が', 'に', 'で', 'と', 'って', ...WONDERING_ENDINGS]);
/** How much text may follow a question word and still leave it the point of the line (どうする, 何個買った, どっちが好き). */
const ASKED_LAST_MAX_AFTER = 4;

/** The first question word is at the end of the line: at most a few characters follow it, and no ending that tells or wonders. */
function askedLast(pieces: readonly Piece[]): boolean {
  const content = pieces.filter((p) => p.kind !== 'punctuation');
  const at = content.findIndex((p) => p.kind === 'word' && isQuestionWord(p));
  if (at < 0) return false;
  const last = content[content.length - 1];
  if (last.kind === 'grammar' && NOT_ASKING_LAST.has(last.grammar.text)) return false;
  if (NOT_ASKING_LAST.has(last.text) || isNegativePiece(last) || /致しまして|いたしまして|か[ねなよ]?$/.test(textOf(content))) return false;
  // いくらでもある, 何でも: "any", not asking.
  const after = textOf(content.slice(at + 1));
  // どっちかにして, いかがかと: か after it is "one of" or a quote.
  return after.length <= ASKED_LAST_MAX_AFTER && !/^(でも|も)/.test(after) && !after.includes('か');
}

/**
 * Whether a line with no mark and no か is a question by what it says (docs/breakdown.md 7.5). A plain statement and a plain
 * question are the same text, so only forms the eval found precise count:
 * - 〜っけ (いつだっけ);
 * - a question word with at most a few characters after it (どうする, 何個買った, どっちが好き);
 * - 〜たことある with the が dropped (食べたことある; with が it is a statement);
 * - 知ってる / 持ってる said alone, with no "I".
 * A plain の ending (行ってるの) is not a cue: even a short line with no topic or clause was 96% on the dev sample and 86% held out.
 */
function spokenQuestion(clean: string, pieces: readonly Piece[]): boolean {
  if (/っけ$/.test(clean)) return true;
  if (asksWithAWord(pieces) && askedLast(pieces)) return true;
  const content = pieces.filter((p) => p.kind !== 'punctuation');
  const words = content.filter((p): p is WordPiece => p.kind === 'word');
  const aboutMe = words.some((w) => FIRST_PERSON.includes(w.match.word.word) || FIRST_PERSON.includes(w.text));
  if (/た(こと|事)ある$/.test(clean)) return !aboutMe;
  return /(知|持)ってる$/.test(clean) && !aboutMe;
}

/**
 * What kind of sentence it is and how polite, from its words and forms. With the card's `phrases` carrying a parse, what
 * the sentence does (a request, an order, a wish, a question) is read from the main predicate only, so 食べたいから行く is
 * not a wish; thanks, apologies and politeness still go by the whole sentence.
 */
/** 手伝ってもらえる？ お待ちいただけますでしょうか: a request made as a question, by how the sentence ends. */
const ASKED_AS_QUESTION =
  /(?:[てで](?:くれ(?:る|ない|ます|ません)|(?:くださ|下さ)(?:る|います|いません))|(?:(?:もら|貰)え|(?:いただ|頂)け)(?:る|ない|ます|ません))(?:か|でしょうか|でしょう)?[？?。]*$/;
/** Nouns read as an adverb with で (マジで "seriously"). */
const ADVERB_DE = new Set(['マジ', '本気', 'ガチ']);
/** お/ご + these + になる says something else than an honorific (お世話になる, ご迷惑になる). */
const NOT_HONORIFIC = new Set(['世話', '迷惑', '邪魔', '心配', '勉強']);
const HONORIFIC_NOUNS = new Set(['お帰り', 'お出かけ', 'お休み', 'お見え', 'ご覧', '御帰り', '御出掛け', '御休み', '御覧']);

/** あればいいのに, やんだらいいのに. */
const WISHED = /(?:ば|たら)(?:いい|良い|よい)のに[なぁあ。！!…]*$/;

/** Endings that ask for something: お願いします, ご遠慮ください, 貸してちょうだい. */
const ASKS = /(?:お願い(?:いたし|致し|し|申し上げ)?(?:ます)?|(?:ください|下さい)(?:ませ)?|ちょうだい|頂戴)(?:ね|よ|ませ)?[。！!]*$/;

/** The kind a sentence's own ending gives it, before anything said earlier in it: null when it decides nothing. */
function endingKind(clean: string, pieces: readonly Piece[]): { kind: SentenceKind; casual?: true } | null {
  const content = pieces.filter((p) => p.kind !== 'punctuation');
  /** Is it what the sentence ends in, but for よ, ぞ or ね? */
  const endsIn = (is: (p: Piece) => boolean) => {
    let at = content.length - 1;
    while (at >= 0 && !is(content[at])) at -= 1;
    return at >= 0 && content.slice(at + 1).every((p) => /^(?:よ|ぞ|ね|よね|ねえ|な)$/.test(p.text) || (is(content[at]) && content[at].text === 'で' && ASKING_NOT.test(p.text)));
  };
  if (endsIn((p) => p.kind === 'word' && p.ending === FORBIDS)) return { kind: 'prohibition' };
  if (endsIn((p) => p.kind === 'grammar' && p.grammar === PLEASE_DONT)) return { kind: 'request', casual: true };
  if (endsIn((p) => p.kind === 'grammar' && (p.grammar === MONKA || p.grammar === NO_WAY))) return { kind: 'denial' };
  if (WISHED.test(clean)) return { kind: 'wish' };
  const asked = /[？?]$/.test(clean) || /(?:か|でしょうか)。*$/.test(clean);
  if (asked && ASKED_AS_QUESTION.test(clean) && !asksWithAWord(pieces) && !pieces.some((p) => p.kind === 'grammar' && p.grammar.text === 'が')) {
    return { kind: 'request' };
  }
  if (ASKS.test(clean)) return { kind: 'request' };
  let last = pieces.length - 1;
  while (last >= 0 && (pieces[last].kind === 'punctuation' || /^(?:ね|よ|よね|ねえ)$/.test(pieces[last].text))) last -= 1;
  return last >= 0 && asksWithTe(pieces, last) ? { kind: 'request', casual: true } : null;
}

export function sentenceType(text: string, pieces: readonly Piece[], phrases?: readonly Phrase[]): SentenceType {
  const all = typeView(pieces);
  const from = mainPredicateFrom(phrases);
  const main = from === 0 ? all : typeView(pieces.slice(from));
  // A wish stays a wish when it is said before けれど or と思う (行きたいけれど…), but not when it only describes a noun (言いたいこと).
  const describing = (index: number) => {
    let mine = -1;
    phrases!.forEach((phrase, i) => {
      if (phrase.first <= index) mine = i;
    });
    return mine >= 0 && phrases![mine].role === 'describes';
  };
  // Nor when it sits in a reason or a condition (見られたくなかったから隠れてた, 食べたいなら).
  const phraseAt = (index: number) => {
    let mine: Phrase | null = null;
    for (const phrase of phrases ?? []) if (phrase.first <= index) mine = phrase;
    return mine;
  };
  const reasonOrCondition = (index: number) => {
    const phrase = phraseAt(index);
    return phrase !== null && (phrase.role === 'condition' || phrase.label.startsWith('because'));
  };
  const wish = typeView(pieces.filter((_, index) => !(from !== 0 && describing(index)) && !reasonOrCondition(index)));
  const { grammar, steps, hasWord } = all;
  const clean = text.trim();

  const ending = endingKind(clean, pieces);
  const words = pieces.filter((p): p is WordPiece => p.kind === 'word');
  let kind: SentenceKind = 'statement';
  // An apology or a thanks before a request is what the sentence is called (すみません、手伝ってください is a request).
  if (ending && ending.kind !== 'request') kind = ending.kind;
  // 申し訳ございませんでした is two words to the dictionary and one apology.
  else if (/申し訳(?:ございません|ありません|ない)/.test(clean)) kind = 'apology';
  else if (hasWord('ごめんなさい', 'ご免', 'ごめん', '御免', '済みません', 'すみません', '申し訳ない', '申し訳ありません', '申し訳ございません', '失礼しました') || /失礼(?:いた|致)しました/.test(clean)) kind = 'apology';
  else if (hasWord('有難う', 'ありがとう', '有り難う')) kind = 'thanks';
  else if (main.hasStep('てはいけない')) kind = 'prohibition';
  else if (ending) kind = ending.kind;
  // 泣くな、男だろ: told not to, whatever follows
  else if (words.some((w) => w.ending === FORBIDS && pieces[pieces.indexOf(w) + 1]?.kind === 'punctuation')) kind = 'prohibition';
  else if (main.endsWith('かな')) kind = 'wondering';
  else if (main.hasStep('てください') || main.hasStep('てほしい') || main.hasWord('下さい', 'ください') || main.grammar.includes('ください')) kind = 'request';
  else if ((main.hasStep('Polite negative') && main.endsWith('か')) || main.hasStep("Let's")) kind = 'invitation';
  else if (main.hasStep('Command') || main.hasStep('なさい')) kind = 'command';
  else if (main.hasStep('なければならない') || main.hasStep('なきゃ') || main.hasStep('なくちゃ')) kind = 'obligation';
  else if (main.endsWith('か', 'ですか', 'っけ') || /[?？]$/.test(clean)) kind = 'question';
  else if (main.endsWith('じゃん', 'じゃないか', 'やん', 'やんか')) kind = 'pointing out';
  else if (wish.hasStep('Want to') && !wish.hasWord(...WAKE_JANAI)) kind = 'wish';
  else if (main.endsWith('でしょう', 'だろう', 'やろ', 'んやろ')) kind = 'guess';
  else if (main.grammar.some((g) => ['んだ', 'んです', 'のだ', 'のです', 'んや', 'ねん', 'やねん'].includes(g))) kind = 'explanation';
  else if (main.endsWith('ぞ', 'ぜ')) kind = 'declaration';

  // No question mark (songs never have one, many subtitles don't): a question ending said as a word (でしょうか, かい), or a
  // question word with a plain, の or んだ ending (何してんの); with だろう / でしょう it is wondering.
  if (!/[?？]$/.test(clean) && ['statement', 'explanation', 'guess', 'wish'].includes(kind)) {
    const content = pieces.filter((p) => p.kind !== 'punctuation');
    const final = content[content.length - 1];
    const beforeEnding = content[content.length - 2];
    const endingWord = final?.kind === 'word' ? final.match.word.word : null;
    const asking = asksWithAWord(pieces);
    const afterNo = beforeEnding?.kind === 'grammar' && beforeEnding.grammar.text === 'の';
    // かい after a verb, an adjective or の (足るかい, のかい), not after a noun.
    const kaiAfter = endingWord !== 'かい' || afterNo || (beforeEnding !== undefined && isPredicate(beforeEnding));
    // After a negative, でしょうか / だろうか is "surely …" or a request (ではないでしょうか, いただけませんでしょうか).
    const afterNegative = beforeEnding !== undefined && isNegativePiece(beforeEnding);
    if (afterNegative && (endingWord === 'でしょうか' || endingWord === 'だろうか')) {
      // left as it is
    } else if (endingWord === 'だろうか') kind = 'wondering';
    else if (endingWord && QUESTION_ENDINGS.has(endingWord) && kaiAfter) kind = 'question';
    else if (endingWord === 'だい' && (asking || afterNo)) kind = 'question';
    else if (asking) {
      const endingText = final?.kind === 'grammar' ? final.grammar.text : endingWord;
      if (endingText && WONDERING_ENDINGS.has(endingText)) kind = 'wondering';
      else if ((final?.kind === 'grammar' && ASKING_ENDINGS.has(final.grammar.text)) || (final?.kind === 'word' && isQuestionWord(final))) {
        kind = 'question';
      }
    }
  }
  // A か that ends the sentence asks, whatever an apology, a thanks or an order earlier says (すみません、図書館はどこにありますか).
  if (['apology', 'thanks', 'command', 'obligation'].includes(kind) && main.endsWith('か', 'ですか')) kind = 'question';
  // Spoken questions, said with a rising tone and no mark or か (docs/breakdown.md 7.5): only cues the eval found precise.
  if (!/[?？]$/.test(clean) && ['statement', 'explanation'].includes(kind) && spokenQuestion(clean, pieces)) kind = 'question';
  // A て-form at the end after a quote or a condition is a request (帰ったら電話するって伝えといて), as its phrase says.
  if (kind === 'statement' && phrases && phrases.length > 1) {
    const last = phrases[phrases.length - 1];
    const before = phrases.slice(0, -1);
    if (last.label.startsWith('ends in the て-form') && before.some((p) => p.role === 'condition' || p.label.startsWith('quote'))) kind = 'request';
  }

  const polite =
    steps.some((s) => s.startsWith('Polite') || s === "Let's (polite)" || s.startsWith('てください')) ||
    grammar.some((g) => ['です', 'でした', 'ですか', 'でしょう', 'でしょうか', 'んです', 'のです', 'ください', 'ましょう'].includes(g)) ||
    words.some((w) => isPoliteFormula(w.match.word)) ||
    hasWord('ごめんなさい', 'すみません', '済みません', '下さい', 'でしょうか');
  const rough = steps.some((s) => s.includes('(rough')) || grammar.some((g) => g === 'ぞ' || g === 'ぜ') || hasWord('お前', '手前', 'てめえ');
  const casual =
    steps.some((s) => s.includes('(casual') || s.includes('(Kansai')) ||
    pieces.some((p) => p.kind === 'grammar' && p.grammar.meaning.includes('(Kansai ')) ||
    grammar.some((g) => ['じゃん', 'さ', 'っけ', 'よな', 'って', 'もん', 'だって', 'っす'].includes(g)) ||
    ending?.casual === true ||
    (main.hasStep('Command') && main.hasStep('てくれる')) ||
    hasWord('ごめん', 'ご免');
  const politeness: Politeness = rough ? 'rough' : polite ? 'polite' : casual ? 'casual' : 'plain';
  return { kind, politeness, label: `${KIND_LABELS[kind]} · ${politeness}` };
}

const NEGATIVE_STEPS = ['Negative', 'Polite negative', 'Polite past negative', 'ねえ: not (rough ない)', 'ず: not (written style)', 'ぬ: not (older style, songs)', ZARU];

const isNegativePiece = (p: Piece): boolean =>
  (p.kind === 'word' && p.match.steps.some((s) => NEGATIVE_STEPS.includes(s))) || (p.kind === 'grammar' && /ない|ません|じゃない/.test(p.grammar.text));

/** A negative somewhere after the piece at `at`. */
function isNegatedAfter(pieces: readonly Piece[], at: number): boolean {
  return pieces.slice(at + 1).some(isNegativePiece);
}

/** The pieces of the parse phrase that card phrase `index` is in (the card's phrases are finer than the parse's). */
function unitPieces(phrases: readonly Phrase[], pieces: readonly Piece[], index: number): { pieces: Piece[]; roles: PhraseRole[] } {
  const inUnit = phrases.flatMap((phrase, i) => (phrase.unit === phrases[index].unit ? [i] : []));
  return {
    pieces: inUnit.flatMap((i) => pieces.slice(phrases[i].first, phrases[i + 1]?.first ?? pieces.length)),
    roles: inUnit.map((i) => phrases[i].role),
  };
}

/**
 * With a parse: whether the predicate the piece at `at` is part of is negated. From the piece's phrase up the chain of
 * what depends on what, a negative counts; the chain stops at a clause that ends there (a て-form, a ので / から clause, a
 * condition: 行って、食べない is not 行って's), but goes on through a predicate that sits inside another (a clause before a
 * noun, a quotation: 滅多にやりあうことがない). Null when the piece's own phrase depends on nothing, so the parse says
 * nothing about it.
 */
function isNegatedInScope(phrases: readonly Phrase[], pieces: readonly Piece[], at: number): boolean | null {
  if (phrases[0]?.dependsOn === undefined) return null;
  let mine = -1;
  phrases.forEach((phrase, index) => {
    if (phrase.first <= at) mine = index;
  });
  if (mine < 0 || phrases[mine].dependsOn == null) return null;
  for (let head = phrases[mine].dependsOn ?? null, steps = 0; head !== null && steps < phrases.length; head = phrases[head].dependsOn ?? null, steps += 1) {
    const unit = unitPieces(phrases, pieces, head);
    if (unit.pieces.some(isNegativePiece)) return true;
    if (unit.pieces.some(isPredicate) && unit.roles.some((role) => role === 'connector' || role === 'condition')) return false;
  }
  return false;
}

/** Whether the piece at `at` is under a negative: by the parse where there is one, else any negative later in the sentence. */
function isNegatedFrom(phrases: readonly Phrase[], pieces: readonly Piece[], at: number): boolean {
  return isNegatedInScope(phrases, pieces, at) ?? isNegatedAfter(pieces, at);
}

/** Question words that make "nobody / nothing / nowhere" with も and a negative (誰にも負けない). */
const NOBODY: Readonly<Record<string, string>> = {
  だれ: 'no one, not (to) anyone',
  なに: 'nothing, not anything',
  なん: 'nothing, not anything',
  どこ: 'nowhere, not anywhere',
  どれ: 'none of them',
};

const KANJI = /[\p{Script=Han}々〆]/u;

/** Where the sentence comes from, for notes that only fit some places. */
export interface CardOptions {
  /** A line of a song: kanji may be sung another way than the dictionary reads them. */
  song?: boolean;
  /** The breakdown's phrases and what depends on what (Onigi Reader only); without them the structure is guessed from the pieces. */
  phrases?: readonly SentencePhrase[];
}

/**
 * Notes from rules: sung readings, spoken forms, an unsaid subject, adverbs that need a partner, the passive, a
 * clause before a noun.
 */
export function sentenceNotes(
  phrases: readonly Phrase[],
  pieces: readonly Piece[],
  type: SentenceType,
  options: CardOptions = {},
): string[] {
  const notes: string[] = [];
  const words = pieces.filter((p): p is WordPiece => p.kind === 'word');

  // Readings the text gave (運命[さだめ]), or the general warning for a song line with kanji.
  const sung = pieces.flatMap((p) => (p.kind === 'punctuation' ? [] : (p.sung ?? [])));
  // Text that gives a reading is not always a song: a subtitle file's ruby over a name reads the same way.
  for (const s of sung) {
    notes.push(
      options.song
        ? `Sung reading: ${s.text} is sung ${s.reading} here (usually ${s.usual}).`
        : `Read ${s.reading} here: ${s.text} (usually ${s.usual}).`,
    );
  }
  if (options.song && sung.length === 0 && pieces.some((p) => p.kind !== 'punctuation' && KANJI.test(p.text))) {
    notes.push('Songs often read kanji freely: 運命 can be sung さだめ and 本気 マジ. Where the lyrics give no reading, the furigana here is the usual one.');
  }

  // Spoken forms, from the step labels that say so.
  for (const piece of words) {
    const parts = piece.match.steps.flatMap((step) => {
      const casual = /^(.+?): (.+?) \(casual (.+?)\)$/.exec(step);
      if (casual) return [`${casual[1]} = ${casual[3]} (${casual[2]})`];
      const rough = /^(.+?): (.+?) \(rough (.+?)\)$/.exec(step);
      if (rough) return [`${rough[1]} = rough ${rough[3]} (${rough[2]})`];
      if (step === RANUKI) return ['れる = られる with ら dropped (can)'];
      const casualOnly = /^(.+?): (.+?) \(casual\)$/.exec(step);
      if (casualOnly) return [`${casualOnly[1]} = ${casualOnly[2]}, casual`];
      return [];
    });
    if (parts.length > 0) notes.push(`Spoken form: ${piece.text} → ${parts.join('; ')}.`);
    // Kansai forms (行かへん, しとる, 言わはる): "Kansai: 行かへん → へん = ない (not)."
    const kansai = piece.match.steps.flatMap((step) => {
      const found = /^(.+?): (.+?) \(Kansai (.+?)\)$/.exec(step);
      return found ? [`${found[1]} = ${found[3]} (${found[2]})`] : [];
    });
    if (kansai.length > 0) notes.push(`Kansai: ${piece.text} → ${kansai.join('; ')}.`);
    // An い-adjective's old forms (思しき, 近う): "き = old い (before a noun)".
    const old = piece.match.steps.flatMap((step) => {
      const found = /^(.+?): (.+?) \(old (.+?)\)$/.exec(step);
      return found ? [`${found[1]} = old ${found[3]} (${found[2]})`] : [];
    });
    if (old.length > 0) notes.push(`Old form: ${piece.text} → ${old.join('; ')}.`);
  }
  // Grammar-table pieces that are a clipped spoken form (っす, ッス, んス: docs/breakdown.md 7.6.4).
  for (const piece of pieces) {
    const casual = piece.kind === 'grammar' ? /^(.+?) \(casual (.+?)\)$/.exec(piece.grammar.meaning) : null;
    if (casual) notes.push(`Spoken form: ${piece.text} = ${casual[2]} (${casual[1]}).`);
    const kansai = piece.kind === 'grammar' ? /^(.+?) \(Kansai (.+?)\)$/.exec(piece.grammar.meaning) : null;
    if (kansai) notes.push(`Kansai: ${piece.text} = ${kansai[2]} (${kansai[1]}).`);
  }

  // ちゃ / じゃ before ダメ / いけない: the spoken ては / では.
  for (const piece of words) {
    if (!piece.match.steps.includes('てはいけない: must not …')) continue;
    const spoken = /(ちゃ|じゃ)(ダメ|だめ|駄目|いけ)/.exec(piece.text);
    if (spoken) {
      const full = spoken[1] === 'ちゃ' ? 'ては' : 'では';
      notes.push(`Spoken form: ${piece.text} → ${spoken[1]} = ${full}; ～${full}ダメ / ～${full}いけない = must not.`);
    }
  }

  // A question word + も / にも + negative: nobody, nothing, nowhere.
  const content = pieces.filter((p) => p.kind !== 'punctuation');
  content.forEach((piece, at) => {
    if (piece.kind !== 'word') return;
    const none = NOBODY[piece.match.word.reading];
    const next = content[at + 1];
    if (!none || next?.kind !== 'grammar' || !['も', 'にも', 'とも'].includes(next.grammar.text)) return;
    if (!isNegatedFrom(phrases, pieces, pieces.indexOf(next))) return;
    notes.push(`${piece.text}${next.grammar.text} + negative ✓: ${none}.`);
  });

  // Adverbs with a fixed partner.
  words.forEach((piece) => {
    const partner = adverbPartner(piece.match.word.reading);
    if (!partner) return;
    // もう一度, もう少し: "more", neither "already" nor "any more".
    if (piece.match.word.reading === 'もう' && /^(?:一|1|１|少し|すこし|ちょっと|ひと)/.test(pieces[pieces.indexOf(piece) + 1]?.text ?? '')) return;
    if (partner.partner === '+ negative') {
      const negated = isNegatedFrom(phrases, pieces, pieces.indexOf(piece));
      notes.push(
        negated
          ? `${piece.text} + negative ✓: ${stripRuby(partner.note)}`
          : `${piece.text} usually comes with a negative, and there is none here. ${stripRuby(partner.note)}`,
      );
    } else {
      notes.push(`${piece.text}: ${stripRuby(partner.note)}`);
    }
  });

  // A clause before a noun.
  const describing = phrases.find((p) => p.role === 'describes' && p.clauseStart !== null && p.describes !== null);
  if (describing && describing.describes !== null) {
    const start = describing.clauseStart!;
    const clause = phrases.slice(start, phrases.indexOf(describing) + 1).map((p) => p.text).join('');
    const noun = phrases[describing.describes].head?.text ?? phrases[describing.describes].text;
    notes.push(`「${clause}」 describes ${noun}: in Japanese the description comes before the noun.`);
  }

  // The passive with に.
  if (phrases.some((p) => p.label === 'by (who did it, passive)')) {
    notes.push('Passive: に marks who did the action (先生に言われた = was told by the teacher).');
  }

  // No subject said.
  const hasSubject = phrases.some((p) => p.role === 'subject' || p.role === 'topic' || p.role === 'loose');
  const hasPredicate = phrases.some((p) => p.role === 'predicate' || p.role === 'connector' || p.role === 'condition');
  if (!hasSubject && hasPredicate && ['statement', 'question', 'wish', 'explanation', 'obligation'].includes(type.kind)) {
    notes.push(
      type.kind === 'question'
        ? 'No subject is said: in a question it is usually "you".'
        : 'No subject is said: in a statement it is usually "I" (or whoever the conversation is about).',
    );
  }
  return notes.slice(0, 6);
}

/** Patterns too basic for the meaning line: the breakdown already shows them on every line. */
const BASIC_PATTERNS = new Set([
  'wa-topic',
  'kore-sore',
  'koko-soko',
  'aru-iru',
  'ya-nado',
  'dake',
  'ga-subject',
  'wo-object',
  'ni-target',
  'de-place',
  'he-direction',
  'to-and',
  'mo-also',
  'no-possessive',
  'kara-made',
  'ka-question',
  'ne-yo',
  'desu',
  'janai',
  'masu',
  'nai-ta',
  'te-form',
  'adjectives',
  // Every relative clause (揺れる花, 泣いた分): the breakdown shows it.
  'noun-modification',
]);
/** Grammar-table pieces worth a point of their own (the rest are plain particles and endings). */
const NOTABLE_GRAMMAR = new Set(['じゃん', 'じゃないか', 'って', 'ってば', 'しか', 'ばかり', 'ほど', 'っけ', 'もん', 'のに', 'とか']);
const POINTS = 3;
/** A step a spoken-form note already explains ("ちゃう: completely (casual てしまう)"). */
const isSpokenStep = (step: string) => /\((casual|rough)\b/.test(step);

/**
 * The line's key grammar points for the card's meaning line, from the grammar patterns and the grammar table:
 * the least basic chosen first (N3, then N4, then the rest), at most 3, shown in sentence order. Leaves out what
 * the notes already explain (a spoken form, an adverb) and says "can (or passive)" once where the form is the
 * same (食べられない).
 */
/** 下さい is "please", no blunt order to explain. */
const isPlease = (piece: Piece): boolean => piece.kind === 'word' && /^(?:下さ|くださ)/.test(piece.text);

/** No "can" to explain: いただけますか, もらえませんか asking a favour, and でき次第, できてる ("done"). */
function noAbilityAt(pieces: readonly Piece[], at: number): boolean {
  const piece = pieces[at];
  if (piece.kind !== 'word') return false;
  if (piece.match.word.word === '出来る') return /^次第/.test(pieces[at + 1]?.text ?? '') || piece.match.steps.some((s) => s.startsWith('てる') || s.startsWith('ている'));
  const favour = /^(?:頂く|貰う)$/.test(piece.match.word.word) || piece.match.steps.some((s) => s.startsWith('てもらう'));
  return favour && pieces.slice(at).some((p) => /[?？]/.test(p.text) || (p.kind === 'grammar' && /か$/.test(p.grammar.text)));
}

export function sentencePoints(pieces: readonly Piece[], notes: readonly string[]): CardPoint[] {
  const found: { at: number; level: number; point: CardPoint }[] = [];
  // 来なくていい: the same as 来なくてもいい
  pieces.forEach((piece, at) => {
    const next = pieces[at + 1];
    if (piece.kind !== 'word' || next?.kind !== 'word' || !/^(?:良い|いい)$/.test(next.match.word.word)) return;
    const steps = piece.match.steps;
    if (steps[steps.length - 1] === 'て-form' && steps.includes('Negative')) found.push({ at, level: 4, point: { pattern: 'te-mo-ii', text: `${piece.text}${next.text}: 〜なくてもいい = you don’t have to …` } });
  });
  const textAt = (indexes: number[]) => indexes.map((i) => pieces[i].text).join('');
  const sharedForm = new Set<number>();
  for (const pattern of GRAMMAR_PATTERNS) {
    if (BASIC_PATTERNS.has(pattern.id)) continue;
    const indexes = findPattern(pattern, pieces).filter((i) => {
      const piece = pieces[i];
      if (piece.kind !== 'word') return true;
      const steps = (pattern.detect.steps ?? []).filter((s) => piece.match.steps.includes(s));
      return steps.length === 0 || !steps.every(isSpokenStep);
    }).filter((i) => (pattern.id !== 'potential' || !noAbilityAt(pieces, i)) && (pattern.id !== 'command' || !isPlease(pieces[i])));
    if (indexes.length === 0 || insideSetPhrase(pattern, pieces, indexes)) continue;
    const ambiguous = indexes.filter((i) => {
      const piece = pieces[i];
      return piece.kind === 'word' && piece.match.steps.includes('Potential / passive');
    });
    if ((pattern.id === 'potential' || pattern.id === 'passive') && ambiguous.length === indexes.length) {
      if (ambiguous.every((i) => sharedForm.has(i))) continue;
      ambiguous.forEach((i) => sharedForm.add(i));
      const text = `${textAt(ambiguous)}: られる = can … (the same form is also the passive, be …ed)`;
      found.push({ at: ambiguous[0], level: 4, point: { pattern: 'potential', text } });
      continue;
    }
    const name = stripRuby(pattern.title).split(' — ')[0];
    found.push({ at: indexes[0], level: pattern.level, point: { pattern: pattern.id, text: `${textAt(indexes)}: ${name} = ${stripRuby(pattern.meaning)}` } });
  }
  pieces.forEach((piece, at) => {
    if (piece.kind !== 'grammar' || !NOTABLE_GRAMMAR.has(piece.grammar.text)) return;
    if (found.some((f) => f.at === at)) return;
    const entry = GRAMMAR_BY_TEXT.get(piece.grammar.text);
    if (entry) found.push({ at, level: 4, point: { pattern: null, text: `${piece.text}: ${stripRuby(entry.note)}` } });
  });
  sayTwoPartForms(pieces, found);
  // A note about the same piece already explains it (もう: …, 絶対に: …).
  const explained = (key: string) => notes.some((n) => n.startsWith(`${key}:`) || n.startsWith(`${key} + `));
  // Two points on one piece become one (強くなれる: can … · become …).
  const merged: typeof found = [];
  for (const f of found) {
    const key = f.point.text.slice(0, f.point.text.indexOf(':'));
    if (explained(key)) continue;
    const same = merged.find((m) => m.at === f.at && m.point.text.startsWith(`${key}:`));
    if (same) {
      same.point = { ...same.point, text: `${same.point.text} · ${f.point.text.slice(key.length + 2)}` };
      same.level = Math.min(same.level, f.level);
    } else merged.push({ ...f });
  }
  return merged
    .sort((a, b) => a.level - b.level || a.at - b.at)
    .slice(0, POINTS)
    .sort((a, b) => a.at - b.at)
    .map((f) => f.point);
}

type FoundPoint = { at: number; level: number; point: CardPoint };

/** What the patterns, each reading one form, say wrongly or only half: ば…ほど, and what ことがある follows. */
function sayTwoPartForms(pieces: readonly Piece[], found: FoundPoint[]): void {
  const drop = (test: (f: FoundPoint) => boolean) => {
    for (let i = found.length - 1; i >= 0; i -= 1) if (test(found[i])) found.splice(i, 1);
  };
  pieces.forEach((piece, at) => {
    const next = pieces[at + 2];
    if (piece.kind !== 'word' || !piece.match.steps.includes('ば: if') || next?.text !== 'ほど') return;
    drop((f) => f.at === at || f.at === at + 2);
    const text = `${pieces.slice(at, at + 3).map((p) => p.text).join('')}: 〜ば〜ほど = the more …, the more …`;
    found.push({ at, level: 3, point: { pattern: 'ba', text } });
  });
  // ないでくれ: one request, so its くれ orders nothing and its ほしい wants no thing.
  const dont = pieces.findIndex((p) => p.kind === 'grammar' && p.grammar === PLEASE_DONT);
  if (dont >= 0) drop((f) => f.at > dont && ['command', 'giving', 'hoshii', 'te-hoshii'].includes(f.point.pattern ?? ''));
  // もう一度, もう少し: "more", not the もう of "already / not any more".
  drop((f) => f.point.pattern === 'mou-mada' && /^(?:一|1|１|少し|すこし|ちょっと|ひと)/.test(pieces[f.at + 1]?.text ?? ''));
  for (const f of found) {
    if (f.point.pattern !== 'koto-ga-aru') continue;
    const before = pieces[f.at - 1];
    const steps = before?.kind === 'word' ? before.match.steps : null;
    if (steps?.includes('Past')) continue;
    const often = before?.kind === 'word' && isPredicate(before) && /(?:[うくぐすつぬぶむる]|ない)$/.test(before.text) && isVerbClass(before.match.word.conjugation);
    // いいことがある is only "something good": no point.
    f.point = often ? { pattern: 'koto-ga-aru', text: `${pieces[f.at].text}: dictionary form + ことがある = sometimes …` } : { pattern: '', text: '' };
  }
  drop((f) => f.point.text === '');
}

/** The whole code-made card for one sentence. */
export function sentenceCard(text: string, pieces: readonly Piece[], options: CardOptions = {}): SentenceCard {
  const phrases = sentenceStructure(pieces, options.phrases);
  const type = sentenceType(text, pieces, phrases);
  const notes = sentenceNotes(phrases, pieces, type, options);
  return { type, phrases, notes, points: sentencePoints(pieces, notes) };
}

const SENTENCE_END = /^[。！？!?…]+$/;

/** A card for each sentence of a broken-down text (何してんの？早く行こうよ。 is two). */
export function sentenceCards(pieces: readonly Piece[], options: CardOptions = {}): (SentenceCard & { text: string })[] {
  const sentences: Piece[][] = [[]];
  for (const piece of pieces) {
    sentences[sentences.length - 1].push(piece);
    if (piece.kind === 'punctuation' && SENTENCE_END.test(piece.text)) sentences.push([]);
  }
  return sentences
    .filter((s) => s.some((p) => p.kind !== 'punctuation'))
    .map((s) => {
      const text = textOf(s);
      return { text, ...sentenceCard(text, s, options) };
    });
}
