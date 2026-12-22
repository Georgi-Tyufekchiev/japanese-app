import { grammarMet } from './exampleRanking';
import { stems } from './fittingGloss';
import { englishForm, participleOf } from './formEnglish';
import { getPattern } from './grammarPatterns';
import type { FuriganaPart, SongPiece } from './reelsFeed';
import { stripRuby } from './ruby';
import { hasJapanese } from './songLines';

/**
 * How a song line works (docs/songs.md 11.10): one block per phrase, said in English as it stands in this line, with the
 * particle and the tense in it (夜空に = "in the night sky"), the phrase it belongs to (を: "what is opened", of 開けて), and
 * the endings that make it so. What a word means is a tap on the word away, so no dictionary entries here. English words,
 * marks and sung sounds are left out. Meanings are the dictionary's, grammar is `utils/grammarPatterns.ts` and the grammar
 * table; the line's translation only decides between them (に: "in", "at" or "to").
 */

/** A bit of a phrase; `glue`: the particle, or the English that says it (both are shown in one colour). */
export interface Bit {
  text: string;
  glue?: true;
}
export type BlockPart = FuriganaPart & { glue?: true };

/** What a particle or an ending does. */
export interface BlockRow {
  text: string;
  meaning: string;
  /** The pattern a tap opens; null: only named by the grammar table. */
  patternId: string | null;
  /** Grammar past the learner's lesson. */
  isNew: boolean;
}

/** What the phrase belongs to in this line: "→ 開けて, what is opened". */
export interface BlockLink {
  to: string;
  how: string | null;
  patternId: string | null;
  isNew: boolean;
}

export interface LineBlock {
  parts: BlockPart[];
  text: string;
  /** The phrase in this line's English; empty: the dictionary does not have it. */
  english: Bit[];
  link: BlockLink | null;
  rows: BlockRow[];
}

/** Patterns that say nothing on a word of a line: every line has them, or another row says it. */
const SKIP = new Set(['adjectives', 'noun-modification', 'aru-iru', 'position-words', 'yoku-zenzen', 'totemo-amari', 'mou-mada', 'kore-sore', 'koko-soko', 'masu', 'duration', 'counter-placement', 'wo-suru', 'giving', 'doushite', 'moshi', 'tame-ni']);
/** One pattern for several words: the grammar table says which of them this is. */
const TABLE_SAYS = new Set(['ne-yo', 'kara-made', 'desu']);
/** Dictionary words that work as an ending of what stands before them. */
const ENDINGS = new Set(['mitai', 'rashii', 'you-da', 'hazu', 'tsumori', 'mama', 'sou-looks', 'sou-hearsay', 'bakari', 'no-you-ni', 'you-ni', 'te-hoshii', 'kamoshirenai']);
const ENDING_WORDS = /^(?:みたい|らし|の?よう|はず|つもり|まま|そう|ばかり|ほし|欲し|かもしれ)/;
/** だって after a word is not the "but" that opens a sentence (JMdict: "even"). */
const EVEN = 'だって';

const KANJI = /\p{Script=Han}/u;
const LATIN = /^[A-Za-z][A-Za-z'’-]*$/;

const partsOf = (piece: SongPiece): FuriganaPart[] => (piece.furigana.length > 0 ? piece.furigana : [{ text: piece.surface, reading: null }]);
const stepsOf = (form: string | undefined): string[] => (form ? form.split(' · ') : []);
/** The dictionary's words without its notes in brackets, which are for telling meanings apart: "to spread (of a rumour, …)". */
export function plainGloss(gloss: string): string {
  const words = gloss.split(/;\s*/).map((g) => g.replace(/\([^)]*(?:\)|$)/g, ' ').replace(/\s+/g, ' ').trim());
  const whole = words.filter((g) => g.length > 0 && !g.endsWith('…') && g !== 'to');
  return whole.length > 0 ? whole.join(', ') : gloss;
}

/** A word's meaning as it is said here: the first of the dictionary's that is whole. */
const firstGloss = (gloss: string): string => {
  const first = plainGloss(gloss).split(', ')[0];
  return SAID[first] ?? first;
};
/** The dictionary's noun for what English says with a verb or an adjective: 好き "liking". */
const SAID: Readonly<Record<string, string>> = { liking: 'to like', 'being good at': 'good at', 'for the first time': 'first' };
/** Words that hold a sentence together, and are read as such: ある is "there is", not "to be; to exist". */
const CORE: Readonly<Record<string, string>> = { なる: 'to become', 成る: 'to become' };
const THERE: Readonly<Record<string, string>> = { ある: 'is there', ない: "isn't there", 無い: "isn't there" };

/** Nouns that are the English verb as well: 心配しないで is "don't worry", 準備して stays "do preparation". */
const VERB_TOO = /^(?:call|catch|check|control|cry|dance|dream|escape|escort|flash|guess|hope|hug|jump|kiss|knock|laugh|link|look|love|practice|promise|race|regret|rest|return|skip|sleep|smile|start|stop|study|support|surprise|travel|trust|wait|walk|wish|work|worry)$/;
/** The verb of a noun that English does not "do": 想像して is "imagine", not "do imagination". */
const DOES: Readonly<Record<string, string>> = {
  imitating: 'imitate', imagination: 'imagine', fumbling: 'fumble', prediction: 'predict', sharing: 'share', completion: 'be completed', meaning: 'mean', expectation: 'expect', consciousness: 'be conscious of it',
  endurance: 'put up with it', proof: 'prove', concentration: 'concentrate', attention: 'pay attention', preparation: 'prepare', synchronization: 'synchronize', 'deep breath': 'take a deep breath', freezing: 'freeze',
  'declaration of love': 'declare love', reservation: 'reserve', 'peace of mind': 'feel relieved', unreasonable: 'overdo it', fluffy: 'be fluffy', confession: 'confess', arrival: 'arrive', departure: 'depart', decision: 'decide',
  exploration: 'explore', operation: 'operate', growth: 'grow', success: 'succeed', failure: 'fail', invitation: 'invite', explanation: 'explain', connection: 'connect', contact: 'contact', participation: 'participate', beginning: 'begin',
};
const NEGATIVE = (step: string): boolean => step.startsWith('Negative') || step.includes(': not');

/** "to be conveyed; to spread" in its form ("is being conveyed"); without a form, or one English does not say, "be conveyed". */
function inForm(gloss: string, form: string | undefined, noun: boolean, more: boolean): string {
  const steps = stepsOf(form);
  const first = firstGloss(gloss);
  const verb = first.startsWith('to ');
  const plain = verb ? first.slice(3) : first;
  if (noun && steps.length > 0 && Object.hasOwn(DOES, first)) return inForm(`to ${DOES[first]}`, form, false, more);
  if (noun && VERB_TOO.test(first)) return inForm(`to ${first}`, form, false, more);
  // 準備しなくて: "preparation" has no form of its own, and the "don't" must not get lost.
  if (noun && !verb && steps.length > 0 && !steps.some((s) => /Passive|passive|Causative/.test(s))) {
    const does = englishForm('to do', steps.map((s) => s.replace('する', '')), true);
    if (does) return `${does.replace(/ and …$/, '')} ${plain}${!more && / and …$/.test(does) ? ' and …' : ''}`;
  }
  // "liking" is no adjective; 素直な stands before its noun as it is.
  const formed = steps.length === 0 || (!verb && (noun || /ing\b/.test(first))) || steps[steps.length - 1].startsWith('な:') ? null : englishForm(first, steps, verb);
  if (!formed) return steps.some(NEGATIVE) ? `not ${plain}` : plain;
  return more ? formed.replace(/ and …$/, '') : formed;
}

/** なかった and なくて of 無い are said as ある with "not": "wasn't there", not "was nonexistent". */
function notThere(piece: SongPiece): SongPiece {
  const base = (piece.base ?? []).map((p) => p.text).join('');
  return piece.form && THERE[base] === "isn't there" ? { ...piece, gloss: 'to be; to exist', base: [{ text: 'ある', reading: null }], form: `Negative · ${piece.form}` } : piece;
}

/**
 * A word's short English as the line sings it: "don't stop" for 止まらない, whose gloss is "to stop"; the gloss itself for a
 * word in its dictionary form. For wherever a sung word stands with its meaning and its form is not named beside it.
 */
export function asSung(piece: SongPiece): string {
  if (piece.kind !== 'word' || !piece.form || !piece.gloss) return piece.gloss ?? '';
  const there = notThere(piece);
  if (there !== piece) return inForm(there.gloss ?? '', there.form, false, false).replace(/^(?:isn't|wasn't)/, '$& there');
  return inForm(piece.gloss, piece.form, !piece.predicate, false);
}

const said = (text: string, meaning: string, patternId: string | null, isNew: boolean): BlockRow => ({ text, meaning, patternId, isNew });

/** Is this pattern really in the word's form, and said by no other row? */
function shows(id: string, ids: readonly string[], steps: readonly string[]): boolean {
  if (SKIP.has(id)) return false;
  // ている, てしまう and the rest hold the て-form already.
  if (id === 'te-form') return ids.length === 1 && steps[steps.length - 1] === 'て-form';
  if (id === 'te-kara') return !ids.includes('te-iru');
  // 居られない is "can't" here, in the English too
  if (id === 'passive') return !steps.some((s) => s.startsWith('Potential'));
  if (id === 'potential') return steps.some((s) => s.startsWith('Potential'));
  return true;
}

/** The endings of a word, one row each. */
function endingRows(piece: SongPiece, lesson: number | null): BlockRow[] {
  const steps = stepsOf(piece.form);
  const all = (piece.patterns ?? []).filter((id) => !SKIP.has(id));
  return all.flatMap((id) => {
    const pattern = getPattern(id);
    if (!pattern || !shows(id, all, steps)) return [];
    const title = stripRuby(pattern.title).split(' — ')[0];
    const meaning = stripRuby(pattern.meaning);
    const isNew = !grammarMet(pattern, lesson);
    if (id !== 'nai-ta') return [said(title, meaning, id, isNew)];
    // ない / た: whichever is there, a row each
    const there = [steps.some(NEGATIVE), steps.some((s) => s.startsWith('Past'))];
    return title.split(' / ').flatMap((t, n) => (there[n] ? [said(t, meaning.split(' / ')[n] ?? meaning, id, isNew)] : []));
  });
}

/** What a particle or an ending after the word does; null when it says nothing more. */
function particleRow(piece: SongPiece, before: SongPiece | undefined, lesson: number | null): BlockRow | null {
  const ids = piece.patterns ?? [];
  if (piece.surface === 'じゃ') return null;
  if (piece.kind === 'word') {
    const id = ids.find((p) => ENDINGS.has(p));
    const pattern = id ? getPattern(id) : undefined;
    return pattern ? said(stripRuby(pattern.title).split(' — ')[0], stripRuby(pattern.meaning), pattern.id, !grammarMet(pattern, lesson)) : null;
  }
  // 負けないで: the ない row says it. 信じているの: not the の between two nouns.
  if (ids[0] === 'de-place' && before?.form?.endsWith('Negative')) return null;
  if (ids[0] === 'no-possessive' && before?.predicate) return null;
  if (piece.surface === EVEN && before) return said(EVEN, 'even', null, false);
  // 未来へと: と adds nothing to へ.
  if (piece.surface === 'と' && before?.surface === 'へ') return null;
  // 何も, 誰か: told by the word before it
  if (before?.patterns?.some((id) => id.startsWith('qword-'))) return null;
  const pattern = ids[0] ? getPattern(ids[0]) : undefined;
  const meaning = pattern && !TABLE_SAYS.has(pattern.id) ? stripRuby(pattern.meaning) : piece.gloss;
  return meaning ? said(piece.surface, meaning, pattern?.id ?? null, !!pattern && !grammarMet(pattern, lesson)) : null;
}

/** な said after a word (見つけたいな, モノクロな): the dictionary has only the "don't" of するな. */
const isNa = (piece: SongPiece): boolean => piece.surface === 'な' && piece.kind !== 'punct';
const isEnding = (piece: SongPiece): boolean =>
  piece.kind === 'grammar' || piece.surface === 'じゃ' || piece.surface === 'よりも' || isNa(piece) || (piece.kind === 'word' && ENDING_WORDS.test(piece.surface) && !!piece.patterns?.some((id) => ENDINGS.has(id)));

/** 必要ない, 愛想なくて: ない right after the word says there is none of it. */
const isNone = (piece: SongPiece | undefined): boolean => piece?.kind === 'word' && THERE[(piece.base ?? []).map((p) => p.text).join('') || piece.surface] === "isn't there";

/** 準備した, 邪魔されて: a noun with する; its English is the noun's. */
function isDoneNoun(piece: SongPiece): boolean {
  const base = (piece.base ?? []).map((p) => p.text).join('');
  return base.length > 0 && !base.endsWith('い') && piece.surface.startsWith(base) && /^(?:し|す|さ|せ|でき)/.test(piece.surface.slice(base.length));
}

/** "I" and the rest as a noun phrase has them: 君の = "your", 私に = "me". */
const PRONOUNS: Readonly<Record<string, readonly [owner: string, object: string]>> = {
  I: ['my', 'me'],
  you: ['your', 'you'],
  he: ['his', 'him'],
  she: ['her', 'her'],
  we: ['our', 'us'],
  they: ['their', 'them'],
};

/** English of a particle after a noun. More than one: the line's translation says which it is, and without it none is claimed. */
const BEFORE: Readonly<Record<string, readonly string[]>> = {
  は: ['as for'],
  に: ['in', 'at', 'to', 'on', 'into'],
  で: ['in', 'at', 'with', 'by', 'on'],
  へ: ['to', 'towards'],
  から: ['from'],
  まで: ['until', 'to', 'up to'],
  と: ['with'],
  の: ['of'],
  だけ: ['only'],
  さえ: ['even'],
  だって: ['even'],
  より: ['than'],
  よりも: ['than'],
};
const AFTER: Readonly<Record<string, string>> = { も: 'too', や: 'and' };
/** Said when the translation has none of them. */
const ELSE: Readonly<Record<string, string>> = { へ: 'to', まで: 'until' };
/** Particles whose phrase belongs to the verb that comes next. */
const TO_VERB = new Set(['を', 'が', 'に', 'で', 'へ', 'から', 'まで', 'と']);
const LIKE = new Set(['mitai', 'no-you-ni']);
/** Endings after the word that carries them, in the English they are said with. */
const AROUND: Readonly<Record<string, Bit['text']>> = { なら: 'if', から: 'because', ので: 'because', のに: 'although', けど: 'but', かな: 'I wonder:', みたい: 'it seems' };
const NOT_SO = /^(?:じゃ|では)(?:ない|なく|ありません)/;
const WAS_NOT = /^(?:じゃ|では)なかった/;
/** What ように and まま after a verb or an adjective say: "so that it doesn't end", "as if whispering", "still hidden", "just as I feel". */
function manner(after: readonly SongPiece[], form: string | undefined): string | null {
  const steps = stepsOf(form);
  const past = !!steps.at(-1)?.startsWith('Past');
  for (const p of after) {
    if (p.surface === 'ように') return p.gloss?.startsWith('so that') ? 'so that' : past ? 'as' : 'as if';
    if (p.surface === 'まま') return steps.length > 0 ? 'still' : 'just as';
  }
  return null;
}
/** What English says at the head of a clause, before the one who does it: "when the door opens". */
const OPENS = new Set(['so that', 'as if', 'as', 'just as', 'still', 'when', 'if', 'even if', 'because', 'although', 'but', 'after', 'it seems', 'I wonder:']);
/** "if … blow" as its two bits. */
const opening = (text: string): Bit[] => {
  const found = /^(even if|if) … (.+)$/.exec(text);
  return found ? [{ text: found[1], glue: true }, { text: `… ${found[2]}` }] : [{ text }];
};
/** 初めての恋, 最高の夏: "of" says nothing here. */
const LIKE_ADJECTIVE = /^(?:first|last|next|same|best|biggest|greatest|highest|special|real|true|only|own|everyday|daily|usual|favou?rite|new|many|all|both|each|every|various|unknown|eternal|endless|ordinary|normal|another|other)$/;
/** を after these is where one goes, not what it is done to. */
const MOVES = new Set(['go', 'walk', 'run', 'fly', 'come', 'pass', 'cross', 'leave', 'wander', 'drive', 'travel', 'swim', 'descend', 'look', 'turn', 'head', 'face']);
const ARTICLES = new Set(['the', 'a', 'an']);

/** The small words the translation has right before the noun: "in the" of "afloat in the night sky"; null when it is not there. */
function wordsBefore(noun: string, translation: string | null): string[] | null {
  const own = stems(noun);
  if (!translation || own.length === 0) return null;
  const words = translation.toLowerCase().replace(/[’`]/g, "'").match(/[a-z][a-z']*/g) ?? [];
  const at = words.findIndex((w) => stems(w)[0] === own[0]);
  return at < 0 ? null : words.slice(Math.max(0, at - 3), at);
}

/** "in" or "in the": the particle's English for this noun, as the translation says it. */
function particleEnglish(particle: string, noun: string, translation: string | null): string | null {
  const choices = BEFORE[particle];
  if (!choices) return null;
  const words = wordsBefore(noun, translation) ?? [];
  for (let n = words.length - 1; n >= 0; n--) {
    if (choices.includes(words[n])) return words.slice(n + 1).every((w) => ARTICLES.has(w)) ? words.slice(n).join(' ') : words[n];
  }
  return choices.length === 1 ? choices[0] : (ELSE[particle] ?? null);
}

/** 小さな, 冷たい, この: says something of the noun right after it, and is said with it ("small boat"). */
function leads(piece: SongPiece, next: SongPiece | undefined): boolean {
  if (piece.kind !== 'word' || !piece.gloss || THERE[piece.surface] || !next || !(LATIN.test(next.surface) || (next.kind === 'word' && !next.predicate && next.gloss))) return false;
  const first = firstGloss(piece.gloss);
  if ((first.startsWith('to ') && first !== 'to like') || /ing\b/.test(first)) return false;
  if (piece.form) return piece.form.endsWith('な: before a noun');
  return /^(?:[こそあど]の|同じ|[こそあど]んな|新|全)$/.test(piece.surface) || /な$/.test(piece.surface) || (!!piece.predicate && piece.surface.endsWith('い'));
}

/** 君の, 私の before a noun of its own. */
function ownsNext(pieces: readonly SongPiece[], i: number): boolean {
  const [who, no, noun] = [pieces[i], pieces[i + 1], pieces[i + 2]];
  return who.kind === 'word' && PRONOUNS[firstGloss(who.gloss ?? '')] !== undefined && no?.surface === 'の' && noun?.kind === 'word' && noun.surface !== 'まま' && !!noun.gloss && !noun.phrase && !firstGloss(noun.gloss).startsWith('to ') && THERE[noun.surface] === undefined;
}

/** "opens" of "open", "doesn't" of "don't": what one thing does. */
function oneDoes(english: string): string | null {
  const [first, ...rest] = english.replace(/ and …$/, '').split(' ');
  if (/[!…]|\.\.\.|^things like|^(?:let's|if|while|without|please|even)$/.test(english.replace(/ and …$/, '')) || /^(?:let's|if|while|without|please|even)$/.test(first)) return null;
  if (/^(?:is|isn't|was|wasn't|can|can't|could|couldn't|must|may|might|did|didn't)$/.test(first)) return [first, ...rest].join(' ');
  if (first === "don't") return ["doesn't", ...rest].join(' ');
  if (first === 'be') return ['is', ...rest].join(' ');
  return [/(?:s|x|z|ch|sh|o)$/.test(first) ? `${first}es` : /[^aeiou]y$/.test(first) ? `${first.slice(0, -1)}ies` : `${first}s`, ...rest].join(' ');
}

/** What を or が makes of the noun, told with the line's own verb: "what is opened", "what shines"; null: only that it belongs there. */
function roleOf(particle: string, sung: SongPiece): string | null {
  const verb = notThere(sung);
  const gloss = verb.phrase?.gloss ?? verb.gloss;
  if (!gloss) return null;
  const form = verb.phrase ? verb.phrase.form : verb.form;
  const steps = stepsOf(form);
  if (THERE[(verb.base ?? []).map((p) => p.text).join('') || verb.surface]) {
    if (particle !== 'が') return null;
    const there = steps.length === 0 ? THERE[verb.surface] : /^(?:isn't|is|wasn't|was)$/.exec(inForm(gloss, form, false, true))?.[0];
    return there ? `who or what ${there.replace(/ there$/, '')} there` : null;
  }
  const base = firstGloss(gloss);
  const isVerb = base.startsWith('to ');
  if (particle === 'が') {
    if (steps.some((s) => /Passive|passive|Causative|もらう|あげる|くれる/.test(s))) return null;
    const english = inForm(gloss, form, false, true);
    if (!isVerb) return steps.length === 0 && !/ing\b/.test(base) ? `what is ${base}` : null;
    const tensed = steps.some((s) => /^(?:Past|Polite past)/.test(s)) || /^(?:is|isn't|was|wasn't|can|can't|could|couldn't|must|may) /.test(english);
    const does = tensed ? english : oneDoes(english);
    return does && !/[!…]|\.\.\./.test(does) ? `who or what ${does}` : null;
  }
  if (particle !== 'を' || !isVerb) return null;
  const plain = base.slice(3);
  if (MOVES.has(plain.split(' ')[0]) || !/^[a-z]+(?: (?:up|down|in|out|on|off|away|back|to|at|for|over|through))?$/.test(plain)) return null;
  if (steps.some((s) => /Negative|not|Passive|passive|Causative|Potential/.test(s))) return null;
  return `what ${steps.some((s) => s === 'Past') ? 'was' : 'is'} ${participleOf(plain)}`;
}

/** Where a block's words end and its particles begin, for the links between blocks. */
interface Phrase {
  block: LineBlock;
  /** The word that carries the phrase. */
  word: SongPiece;
  /** Its text without the particles. */
  said: string;
  /** The noun that の before it goes with: 穴 of 穴が空いた. */
  noun: string;
  particle: string | null;
  verb: boolean;
  /** A verb right before a noun: 戸惑う私. */
  describes: boolean;
  /** の of a noun: it goes with the next one. */
  owns: boolean;
  /** A mark follows: the clause ends here. */
  ends: boolean;
}

/** The verb phrase `n` belongs to: the next one of its clause. A topic (は) never belongs to a verb that describes a noun. */
function verbOf(phrases: readonly Phrase[], n: number): number | null {
  const topic = phrases[n].particle === 'は';
  for (let k = n; k < phrases.length; k++) {
    if (k > n && phrases[k].verb && !(topic && phrases[k].describes)) return k;
    if (phrases[k].ends) return null;
  }
  return null;
}

/** Each phrase told what it belongs to. */
function link(phrases: readonly Phrase[], lesson: number | null): void {
  phrases.forEach((phrase, n) => {
    const next = phrases[n + 1];
    const make = (to: string, how: string | null, id: string): BlockLink => {
      const pattern = getPattern(id);
      return { to, how, patternId: pattern?.id ?? null, isNew: !!pattern && !grammarMet(pattern, lesson) };
    };
    if (next && phrase.describes && !next.verb) phrase.block.link = make(next.said, 'says which one', 'noun-modification');
    else if (next && phrase.owns) phrase.block.link = make(next.noun, null, 'no-possessive');
    else if (phrase.particle && !phrase.verb && TO_VERB.has(phrase.particle)) {
      const id = PARTICLE_PATTERN[phrase.particle];
      const at = verbOf(phrases, n);
      const verb = at === null ? undefined : phrases[at];
      if (verb) phrase.block.link = make(verb.said, roleOf(phrase.particle, verb.word), id);
    }
  });
}
const PARTICLE_PATTERN: Readonly<Record<string, string>> = { を: 'wo-object', が: 'ga-subject', に: 'ni-target', で: 'de-place', へ: 'he-direction', から: 'kara-made', まで: 'kara-made', と: 'to-and' };

/** Which phrase each one belongs to (its place in the list), or null: 夜空に → 浮かんだ → 舟. */
function heads(phrases: readonly Phrase[]): (number | null)[] {
  return phrases.map((phrase, n) => {
    if (n === phrases.length - 1) return null;
    if (phrase.describes || phrase.owns) return n + 1;
    if (phrase.verb) return null;
    return verbOf(phrases, n);
  });
}

const THAT: Bit = { text: 'that', glue: true };
const FIRST = new Set(['が', 'は']);

/**
 * The line's phrases in the order English has them, word for word: Japanese says first what English says last, so "night
 * sky in, floated, boat" is "boat · that floated · in the night sky". One list per clause, each phrase with its own bits.
 */
function englishOrder(phrases: readonly Phrase[]): Bit[][][] {
  const head = heads(phrases);
  const bits = (n: number): Bit[] => {
    const { block, said: surface } = phrases[n];
    return block.english.length > 0 ? block.english.map((b) => ({ ...b, text: b.text.replace(/ and …$/, '').replace(/^… /, '') })) : [{ text: surface }];
  };
  const of = (n: number): number[] => phrases.flatMap((_, k) => (head[k] === n ? [k] : []));
  /** "overflows": one thing does it. */
  const does = (n: number): Bit[] => {
    const own = bits(n);
    const last = own[own.length - 1];
    const plain = phrases[n].word;
    const base = firstGloss(plain.phrase?.gloss ?? plain.gloss ?? '');
    const third = base.startsWith('to ') && !own.some((b) => b.text === 'might') && (last.text === base.slice(3) || last.text.startsWith("don't ")) ? oneDoes(last.text) : null;
    return third ? [...own.slice(0, -1), { ...last, text: third }] : own;
  };
  const say = (n: number, one = false): Bit[][] => {
    const under = of(n);
    if (!phrases[n].verb) return [bits(n), ...under.flatMap((k) => (phrases[k].describes ? that(k) : say(k)))];
    const by = (test: (k: number) => boolean) => under.filter(test).flatMap((k) => say(k));
    const particle = (k: number) => phrases[k].particle ?? '';
    const subject = by((k) => particle(k) === 'が');
    const own = one || subject.length > 0 ? does(n) : bits(n);
    // "when the door · opens", not "the door · when opens"
    const opens = subject.length > 0 && own.length > 1 && own[0].glue === true && OPENS.has(own[0].text);
    if (opens) subject[0] = [own[0], ...subject[0]];
    return [...by((k) => particle(k) === 'は'), ...subject, opens ? own.slice(1) : own, ...by((k) => particle(k) === 'を'), ...by((k) => !FIRST.has(particle(k)) && particle(k) !== 'を')];
  };
  /** "that floated", "that … was listening to" when the noun may be what it is done to. */
  const that = (n: number): Bit[][] => {
    const [first, ...rest] = say(n, true);
    const under = of(n).map((k) => phrases[k].particle);
    const open = phrases[n].word.done && !under.includes('を') && !under.includes('が');
    return [[THAT, ...(open ? [{ text: '…' }] : []), ...first], ...rest];
  };
  // An ending that stands alone (after a sung sound) has no place in English.
  return phrases.flatMap((phrase, n) => (head[n] === null && !(phrase.word.kind === 'grammar' && /…/.test(phrase.block.english[0]?.text ?? '…')) ? [say(n)] : []));
}

export interface LineBreakdown {
  /** The line's phrases in order, each once. */
  blocks: LineBlock[];
  /** The same phrases as English orders them, clause by clause; empty when there is nothing to reorder. */
  order: Bit[][][];
}

/** `translation` is the line's English. */
export function lineBreakdown(pieces: readonly SongPiece[], lesson: number | null, translation: string | null = null): LineBreakdown {
  const phrases: Phrase[] = [];
  let i = 0;
  while (i < pieces.length) {
    const start = i;
    // English, marks, and sung sounds the dictionary does not have.
    // リンリンリン: a sound, whatever リン means alone.
    const sound = /^[ァ-ヺー]+$/.test(pieces[i].surface) && [pieces[i - 1], pieces[i + 1]].some((p) => p?.surface === pieces[i].surface);
    const foreign = LATIN.test(pieces[i].surface) && pieces[i + 1]?.kind === 'grammar';
    if (!foreign && (sound || pieces[i].kind === 'punct' || !hasJapanese(pieces[i].surface) || isNa(pieces[i]) || (pieces[i].kind === 'unknown' && !KANJI.test(pieces[i].surface)))) {
      const before = phrases[phrases.length - 1];
      // A space may stand inside a clause: 言葉が また出ない. A word without a particle ends at it.
      if (before && (pieces[i].surface.trim() !== '' || !before.particle)) before.ends = true;
      i++;
      continue;
    }
    // 君の形: "your shape" in one, unless a verb describes the 君 (戸惑う私の顔).
    const mine = !phrases[phrases.length - 1]?.describes && ownsNext(pieces, i);
    if (mine) i += 2;
    while (!pieces[i].phrase && leads(pieces[i], pieces[i + 1])) i++;
    const lead = pieces.slice(start, i);
    const owner: Bit[] = mine ? [{ text: PRONOUNS[firstGloss(pieces[start].gloss ?? '')][0], glue: true }] : [];
    const head = notThere(pieces[i]);
    const phrase = head.phrase && i + head.phrase.size <= pieces.length ? head.phrase : undefined;
    const words = pieces.slice(i, i + (phrase?.size ?? 1));
    i += words.length;
    const none = !phrase && head.kind === 'word' && !head.form && head.surface !== 'ない' && isNone(pieces[i]) && !firstGloss(head.gloss ?? '').startsWith('to ');
    if (none) i++;
    if (head.kind !== 'unknown' || foreign) while (i < pieces.length && pieces[i].kind !== 'punct' && isEnding(pieces[i])) i++;
    const after = head.kind === 'grammar' ? pieces.slice(start, i) : pieces.slice(start + lead.length + words.length, i);
    const last = words[words.length - 1];
    // 電話: a noun, though 電話する is a verb.
    const verb = !!phrase || (!!head.predicate && (!!head.form || firstGloss(head.gloss ?? '').startsWith('to ') || /い$/.test(head.surface)));
    const noun = foreign || (head.kind === 'word' && !verb && !none);

    // A noun's own particle is said in the English; everything else after a word gets a row.
    const own = noun ? after.find((p) => (p.kind === 'grammar' && !isNa(p)) || p.surface === 'よりも') : undefined;
    const particle = own && own === after[0] && own.patterns?.[0] !== 'n-desu' && !own.gloss?.startsWith('explanation') ? own.surface : null;
    // には, でも, からの: the first says how the noun belongs, も adds "too".
    const base = particle && particle.length > 1 && /[はも]$/.test(particle) && BEFORE[particle.slice(0, -1)] ? particle.slice(0, -1) : particle;
    const next = pieces[i];
    /** 君の帰る場所: before a verb that describes a noun, の is が. */
    const does = base === 'の' && after.length === 1 && !!next?.predicate && !!next.patterns?.includes('noun-modification') && (!!next.form || firstGloss(next.gloss ?? '').startsWith('to ')) || (base === 'の' && after.length === 1 && THERE[next?.surface ?? ''] !== undefined && pieces[i + 1]?.kind === 'word');
    let english: Bit[] = [];
    let spoken = false;
    if (phrase) english = opening(inForm(phrase.gloss, phrase.form, false, after.length > 0));
    else if (foreign || (head.kind === 'word' && head.gloss)) {
      const counted = /^counter for (.+)/.exec(head.gloss ?? '');
      const number = /^[\d０-９]+$/.exec(pieces[start - 1]?.surface ?? '');
      const meaning = foreign ? head.surface : counted && number ? `${number[0]} ${counted[1].split(';')[0]}` : inForm(CORE[(head.base ?? []).map((p) => p.text).join('') || head.surface] ?? head.gloss ?? '', head.form, isDoneNoun(head), after.length > 0);
      const pronoun = noun ? PRONOUNS[meaning] : undefined;
      const words_ = [...lead.slice(mine ? 2 : 0).map((p) => firstGloss(p.gloss ?? '').replace(/^to like$/, 'favourite')), meaning].join(' ');
      const like = noun && after.some((p) => p.patterns?.some((id) => LIKE.has(id)));
      const there = THERE[head.surface];
      const wasThere = THERE[(head.base ?? []).map((p) => p.text).join('')];
      if (there && !head.form) english = [{ text: there }];
      else if (wasThere && !phrase && /^(?:is|isn't|was|wasn't|be)$/.test(meaning.replace(/ and …$/, ''))) english = [{ text: meaning.replace(/^\S+/, '$& there') }];
      else if (particle === 'の' && LIKE_ADJECTIVE.test(meaning) && !like && after.length === 1) {
        english = [{ text: words_ }];
        spoken = true;
      } else if (base === 'の' && pronoun && !like && !does && after.length === 1) {
        english = [{ text: pronoun[0], glue: true }];
        spoken = true;
      } else if (like || (noun && after.some((p) => p.surface === 'まま'))) english = [{ text: like ? 'like' : 'just as', glue: true }, ...owner, { text: pronoun ? pronoun[1] : words_ }];
      else {
        const before = base && !does ? particleEnglish(base, meaning, translation) : null;
        const behind = base ? (AFTER[base] ?? (after.slice(0, 2).some((p) => p.surface.endsWith('も') && p.kind === 'grammar') ? 'too' : undefined)) : undefined;
        const text = pronoun && particle && !does && !['は', 'が', 'も'].includes(particle) ? pronoun[1] : words_;
        english = [...(before ? [{ text: before, glue: true as const }] : []), ...owner, ...opening(text), ...(behind ? [{ text: behind, glue: true as const }] : [])];
        spoken = !!before || !!behind;
      }
    }

    const when = after.some((p) => p.surface === 'と' && p.patterns?.includes('to-conditional'));
    if (when && english.length > 0) english = [{ text: 'when', glue: true }, ...english];
    const how = noun ? null : manner(after, head.form);
    if (how && english.length > 0) english = [{ text: how, glue: true }, ...english];
    const around = after.some((p) => p.surface.startsWith('かもしれ')) ? 'might' : after[0]?.surface === 'から' && stepsOf(head.form).at(-1) === 'て-form' ? 'after' : null;
    if (around && english.length > 0) english = [{ text: around, glue: true }, ...english];
    // クセがあるじゃない, 見え出したじゃない: after a verb it asks to agree, and says no "not".
    const agrees = after.findIndex((p) => NOT_SO.test(p.surface) && !WAS_NOT.test(p.surface));
    const asked = agrees >= 0 && ((p: SongPiece) => p.kind === 'word' && !!p.predicate && (p.gloss ?? '').startsWith('to '))(agrees === 0 ? last : after[agrees - 1]);
    if (asked && english.length > 0) english = [...english, { text: 'right?', glue: true }];
    const no = asked ? null : after.some((p) => WAS_NOT.test(p.surface)) ? "wasn't" : after.some((p) => NOT_SO.test(p.surface)) ? 'not' : null;
    if (no && english.length > 0) english = [{ text: no, glue: true }, ...english];
    if (none && english.length > 0) english = [{ text: head.predicate ? 'not' : 'no', glue: true }, ...english];
    // 美しさだけじゃない: "not only beauty"
    if (after.some((p) => p.surface.startsWith('だけ')) && english.length > 0 && !english.some((b) => b.text === 'only')) english = [...(no ? english.slice(0, 1) : []), { text: verb && !/^(?:ます-stem|さ:)/.test(stepsOf(head.form).at(-1) ?? '') ? 'just' : 'only', glue: true }, ...english.slice(no ? 1 : 0)];
    const ending = around ? undefined : after.find((p) => AROUND[p.surface] && p !== own);
    if (ending && english.length > 0 && !(ending.surface === 'みたい' && english[0].text === 'like')) english = [{ text: AROUND[ending.surface], glue: true }, ...english];

    const rows: BlockRow[] = [];
    if (phrase) rows.push(said(phrase.base.map((p) => p.text).join(''), plainGloss(phrase.gloss), null, false));
    const following = after.flatMap((piece, n) => {
      const row = isNa(piece) ? null : particleRow(piece, n > 0 ? after[n - 1] : head.kind === 'grammar' ? undefined : last, lesson);
      // Said by the English already, unless the learner has not met it.
      return row && !(piece === own && spoken && !row.isNew) ? [row] : [];
    });
    const told = new Set(following.map((row) => row.patternId));
    if (last.kind === 'word') rows.push(...endingRows(last, lesson).filter((row) => !told.has(row.patternId)));
    rows.push(...following);
    // A particle that stands alone: its row says it all.
    if (head.kind === 'grammar') english = rows[0] ? [{ text: head.surface === 'でも' ? 'but' : (rows[0].meaning.split(' / ')[0] ?? ''), glue: true }] : [];
    if (head.kind === 'grammar') rows.shift();

    const parts: BlockPart[] = [...lead.flatMap((p) => partsOf(p).map((part): BlockPart => (p.kind === 'grammar' ? { ...part, glue: true } : part))), ...(head.kind === 'grammar' ? [] : words.flatMap(partsOf))];
    parts.push(...after.flatMap(partsOf).map((p) => ({ ...p, glue: true as const })));
    const text = pieces.slice(start, i).map((p) => p.surface).join('');
    phrases.push({
      block: { parts, text, english, link: null, rows },
      word: head,
      said: [...lead, ...words].map((p) => p.surface).join(''),
      noun: phrase ? head.surface : [...lead, ...words].map((p) => p.surface).join(''),
      particle: does ? 'が' : base,
      // 素晴らしい恋しよう: no verb of its own.
      verb: verb && !(head.surface.endsWith('い') && !THERE[head.surface] && !head.form && !phrase && after.length === 0 && next?.kind === 'word') && !stepsOf(head.form).at(-1)?.startsWith('Adverb'),
      describes: verb && after.length === 0 && next?.kind === 'word' && !next.adverb && (!!last.patterns?.includes('noun-modification') || (THERE[last.surface] !== undefined && pieces[start - 1]?.surface === 'の')),
      owns: noun && !does && after[after.length - 1]?.surface === 'の' && !after[after.length - 1].patterns?.includes('n-desu') && !!next && next.kind !== 'punct' && hasJapanese(next.surface),
      ends: false,
    });
  }
  link(phrases, lesson);
  // を and が are told by the link when it says what the noun is to the verb.
  for (const { block, particle } of phrases) if (block.link?.how && (particle === 'を' || particle === 'が')) block.rows = block.rows.filter((row) => row.patternId !== block.link?.patternId);
  const blocks = phrases.map((p) => p.block).filter((block, n, all) => all.findIndex((b) => b.text === block.text) === n);
  return { blocks, order: heads(phrases).some((h) => h !== null) ? englishOrder(phrases) : [] };
}
