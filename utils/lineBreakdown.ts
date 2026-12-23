import { grammarMet } from './exampleRanking';
import { stems } from './fittingGloss';
import { englishForm, participleOf } from './formEnglish';
import { getPattern } from './grammarPatterns';
import type { FuriganaPart, SongPiece } from './reelsFeed';
import { stripRuby } from './ruby';
import { hasJapanese } from './songLines';
import { ownedPlace, particleSays, theThing } from './songParticles';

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
  /** The block it leads on to (its place in the list), for the line drawn beside them; null: the sentence lands here. */
  to: number | null;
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
const SAID: Readonly<Record<string, string>> = { liking: 'to like', 'being good at': 'good at', 'for the first time': 'first', 'the heck': 'on earth' };
/** Words that hold a sentence together, and are read as such: ある is "there is", not "to be; to exist". */
const CORE: Readonly<Record<string, string>> = { なる: 'to become', 成る: 'to become', 見える: 'to be visible', 二人: 'the two', ふたり: 'the two', '2人': 'the two' };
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
  const whole = formed.replace(/\b(?:is|was|be|being) laughed\b/, '$& at');
  return more ? whole.replace(/ and …$/, '') : whole;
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

/** What a thing has when it "does" it: 猫の形をしている "has the shape of a cat", 青い目をした "with blue eyes". */
const HAD = new Set(['形', 'かたち', 'カタチ', '色', '目', '瞳', '顔', '表情', '姿', '格好', '声', '髪', '手', '肌', '味', '匂い', '香り']);
const IS_DOING = (step: string): boolean => /^(?:ている|てる)/.test(step);
const HAVE = 'to have';
const MAKE = 'to make';
const MAKE_IT = 'to make it';

/** する where English does not "do": 形をしている "have", 歌にする "make it (a song)", 寂しくしないで "don't make". The piece itself for any other word. */
function notDone(pieces: readonly SongPiece[], i: number): SongPiece {
  const piece = pieces[i];
  if (piece.kind !== 'word' || (piece.base ?? []).map((p) => p.text).join('').replace(/^$/, piece.surface) !== 'する') return piece;
  const [noun, before] = [pieces[i - 2], pieces[i - 1]];
  const steps = stepsOf(piece.form);
  const state = steps.some(IS_DOING);
  if ((before?.surface === 'を' && HAD.has(noun?.surface)) || before?.surface === '色') {
    const describes = steps.length === 1 && steps[0] === 'Past' && !!piece.patterns?.includes('noun-modification');
    // て-form · ている · Past: "had"
    if (state) return { ...piece, gloss: HAVE, form: steps.slice(steps.findIndex(IS_DOING) + 1).join(' · ') || undefined };
    if (describes) return { ...piece, gloss: HAVE, form: undefined };
    return piece;
  }
  if (state) return piece;
  if (before?.kind === 'word' && /く$/.test(before.surface) && stepsOf(before.form).at(-1)?.startsWith('Adverb')) return { ...piece, gloss: MAKE };
  if (before?.surface !== 'に' || noun?.kind !== 'word' || noun.predicate || PRONOUNS[firstGloss(noun.gloss ?? '')]) return piece;
  return { ...piece, gloss: pieces.slice(0, i).some((p) => p.surface === 'を') ? MAKE : MAKE_IT };
}

/** A question word before でも, だって or ても asks nothing: いつだって "no matter when", 何をしていても "no matter what". */
const NO_MATTER: Readonly<Record<string, string>> = {
  どんな: 'what', どの: 'which', 何: 'what', なに: 'what', 誰: 'who', だれ: 'who', いつ: 'when', どこ: 'where', どれ: 'which', どちら: 'which', どっち: 'which', どう: 'how', どんなに: 'how', いくら: 'how much',
  どれだけ: 'how much', どれほど: 'how much', どこまで: 'how far', いつまで: 'until when', 何度: 'how many times', 何回: 'how many times',
};
/** 誰もいない: "anyone", and the verb has the "not". */
const ANY: Readonly<Record<string, string>> = { 誰: 'anyone', だれ: 'anyone', 何: 'anything', なに: 'anything', どこ: 'anywhere' };
const EVEN_IF = (piece: SongPiece): boolean => stepsOf(piece.form).some((s) => /^(?:ても|たって):/.test(s));

interface NoMatter {
  /** The でも, or the verb in ても, that closes it. */
  to: number;
  text: string;
  meaning: string;
}
/** The "no matter" of the line by the place of its question word. A mark, a space or か ends the search for what closes it. */
function noMatter(pieces: readonly SongPiece[]): Map<number, NoMatter> {
  const found = new Map<number, NoMatter>();
  pieces.forEach((piece, i) => {
    if (piece.kind !== 'word' || !Object.hasOwn(NO_MATTER, piece.surface)) return;
    // いつの日も: "no matter what day"
    const which = pieces[i + 1]?.surface === 'の' && piece.surface === 'いつ';
    const asks = which ? { text: 'いつの', meaning: 'no matter what' } : { text: piece.surface, meaning: `no matter ${NO_MATTER[piece.surface]}` };
    for (let k = i + 1; k < pieces.length && pieces[k].kind !== 'punct' && pieces[k].surface !== 'か'; k++) {
      const { surface } = pieces[k];
      const too = surface === 'も' && (which ? k === i + 3 : k === i + 2 && /^ど(?:んな|の)$/.test(piece.surface));
      if (surface !== 'でも' && surface !== EVEN && !too && !EVEN_IF(pieces[k])) continue;
      found.set(i, { to: k, ...asks });
      return;
    }
  });
  return found;
}

/** お茶でも飲もう: an offer, where でも is "or something". Everywhere else after a noun it is "even". */
const offers = (pieces: readonly SongPiece[], i: number): boolean => {
  const mark = pieces.findIndex((p, k) => k > i && p.kind === 'punct');
  return pieces.slice(i + 1, mark < 0 ? undefined : mark).some((p) => /Let's|ませんか/.test(p.form ?? '') || p.surface === 'ませんか');
};

/** Set phrases whose first dictionary meaning is not the one lyrics have: 口にする "to taste", 背を向ける "to pretend not to see". */
const PHRASE_SAYS: Readonly<Record<string, string>> = { 口にする: 'to say; to put into words', 背を向ける: "to turn one's back" };

/** Set phrases whose dictionary meaning is not what this form says: 気にしないで "don't mind", 恋をしてた "was in love". */
function phraseHere(phrase: NonNullable<SongPiece['phrase']>): { gloss: string; form: string | undefined } {
  const base = phrase.base.map((p) => p.text).join('');
  const steps = stepsOf(phrase.form);
  if (base === '気にしない') return { gloss: 'to mind', form: ['Negative', ...steps].join(' · ') };
  if (base === '恋をする' && steps.some(IS_DOING)) return { gloss: 'to be in love', form: steps.slice(steps.findIndex(IS_DOING) + 1).join(' · ') || undefined };
  return { gloss: PHRASE_SAYS[base] ?? phrase.gloss, form: phrase.form };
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
  const meaning = pattern && !TABLE_SAYS.has(pattern.id) ? stripRuby(pattern.meaning) : piece.gloss?.replace(/^even too$/, 'even');
  return meaning ? said(piece.surface, meaning, pattern?.id ?? null, !!pattern && !grammarMet(pattern, lesson)) : null;
}

/** な said after a word (見つけたいな, モノクロな): the dictionary has only the "don't" of するな. */
const isNa = (piece: SongPiece): boolean => piece.surface === 'な' && piece.kind !== 'punct';
/** 涙さえも: the dictionary has さえ as a word. */
const SAE = /^(?:で?さえ|すら)$/;
const isEnding = (piece: SongPiece): boolean =>
  piece.kind === 'grammar' || SAE.test(piece.surface) || piece.surface === 'じゃ' || piece.surface === 'よりも' || isNa(piece) || (piece.kind === 'word' && ENDING_WORDS.test(piece.surface) && !!piece.patterns?.some((id) => ENDINGS.has(id)));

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
  でさえ: ['even'],
  すら: ['even'],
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
function roleOf(particle: string, sung: SongPiece, beside: boolean): string | null {
  const verb = notThere(sung);
  if (particle === 'に') return beside && !verb.phrase && (verb.gloss === MAKE_IT || verb.gloss === MAKE) ? 'what it becomes' : null;
  if (particle === 'を' && !verb.phrase && verb.gloss === HAVE) return 'what it has';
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
  // 君が好き: the one が marks is liked
  if (particle === 'が' && /^(?:好き|大好き)$/.test(verb.surface)) return 'who or what is liked';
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
  /** What a describing verb before it goes with: 空 of 空の下. */
  first: string;
  /** Its English in pieces, for a noun with at most a particle; null: said some other way. */
  simple: Simple | null;
  /** The phrase it leads on to. */
  to: number | null;
  /** After it the clause goes on: 開けて, 泣いても, 夏だから. */
  goesOn: boolean;
  /** The row of its own particle. */
  ownRow: BlockRow | null;
  /** この夜, あの日: which one is said, so English needs no "at". */
  pointed: boolean;
  /** Words that describe it stand before it. */
  described: boolean;
}
interface Simple {
  before: string | null;
  core: Bit[];
  behind: string | null;
  /** It goes before what it owns: "my", "first"; else "… of it". */
  front: boolean;
  /** "me" of 君の before a place: "in front of you". */
  object: string | null;
  /** The core says where already: "deep inside the heart". */
  placed: boolean;
  /** 心の奥: a thing with の stands before the noun, or a pronoun does. */
  owned: boolean;
}
const saidSimply = ({ before, core, behind }: Simple): Bit[] => [
  ...(before ? [{ text: before, glue: true as const }] : []),
  ...(/\b(?:the|an?)$/.test(before ?? '') ? [{ ...core[0], text: core[0].text.replace(/^the /, '') }, ...core.slice(1)] : core),
  ...(behind && before !== 'even' ? [{ text: behind, glue: true as const }] : []),
];
/** 今日の私: "today's me", 誰かの声: "someone's voice". */
const S_OWNER = /^(?:today|tomorrow|yesterday|tonight|someone|everyone|everybody|each other|friend|mom|dad|lover)$/;

/** Owners that stand before the noun without "of", in the English they have there: 本当の私 "real me". */
const FRONT: Readonly<Record<string, string>> = { truth: 'real', end: 'last', always: 'usual', 'a lot': 'a lot of', strongest: 'strongest', separate: 'separate', "one's house": 'our', 'another place': 'other', besides: 'other', beginning: 'first' };
/** And the ones behind it: これからの約束 "promise from now on". */
const BEHIND = /^(?:from now on|without change|far away|over|after the rain|depending on)$/;
const NUMBER = /^(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand)$/;
/** The noun after "my" or "of": 私の視線 is "my line of sight", not "my one's line of sight"; 未来の私 "me of future". */
const thingOf = (bits: readonly Bit[]): Bit[] => bits.map((b) => ({ ...b, text: b.text.replace(/\bone's /, '').replace(/^I$/, 'me').replace(/-$/, '') }));

/** 心の奥で in one: "deep inside the heart", 時計の針: "hand of clock". */
function joined(a: Phrase, b: Phrase, lesson: number | null): Phrase | null {
  if (!a.simple || !b.simple || b.verb || a.ends || b.simple.object) return null;
  const owner = a.simple;
  const [mine, thing] = [owner.placed ? owner.core : thingOf(owner.core), thingOf(b.simple.core)];
  const whose = mine.map((bit) => bit.text).join(' ');
  const front = a.word.surface === 'うち' ? 'our' : /^(?:最後|最初)$/.test(a.word.surface) || whose !== 'end' && whose !== 'beginning' ? FRONT[whose] : undefined;
  const last = (bits: readonly Bit[]) => bits.map((bit) => bit.text).join(' ').split(' ');
  const place = owner.front && !owner.object ? null : ownedPlace(b.word.surface, b.particle, a.word.surface);
  let core: Bit[];
  // 雨の日 is "rainy day" already
  if (/^ような?/.test(b.said)) core = [...(b.said.length > 3 ? [{ text: thing.map((bit) => bit.text).join(' ').replace(/^like /, '') }] : []), { text: 'like', glue: true }, ...mine];
  else if (/^(?:こと|事)$/.test(b.said)) core = [{ text: 'everything about', glue: true }, { text: owner.object ?? whose }];
  else if (last(mine).length > 1 && last(mine).at(-1) === last(thing).at(-1)) core = mine;
  else if (place) core = [{ text: place, glue: true }, { text: owner.object ?? theThing(last(mine).join(' '), a.word.surface) }];
  else if (owner.front) core = [...mine, ...thing];
  else if (owner.placed) core = [...thing, ...mine];
  else if (whose === 'who') core = [{ text: b.simple.behind === 'too' ? "anyone's" : 'whose', glue: true }, ...thing];
  else if (front || NUMBER.test(whose)) core = [{ text: front ?? whose }, ...thing];
  else if (BEHIND.test(whose)) core = [...thing, ...mine];
  else if (S_OWNER.test(whose) || LATIN.test(a.word.surface)) core = [{ text: `${whose}${whose.endsWith('s') ? "'" : "'s"}` }, ...thing];
  else core = [...thing, { text: 'of', glue: true }, ...mine];
  const pattern = getPattern('no-possessive');
  const of = !owner.front && !front && core !== mine && !/^よう/.test(b.said) && pattern ? [said('の', `${b.word.surface} of ${a.word.surface}`, pattern.id, !grammarMet(pattern, lesson))] : [];
  const anyone = whose === 'who' && b.simple.behind === 'too';
  const simple: Simple = { ...b.simple, before: place && b.simple.before !== 'from' ? null : b.simple.before, core, behind: anyone ? null : b.simple.behind, placed: !!place, owned: true };
  return {
    ...b,
    block: { ...b.block, parts: [...a.block.parts, ...b.block.parts], text: a.block.text + b.block.text, english: saidSimply(simple), rows: [...a.block.rows.filter((row) => row !== a.ownRow), ...of, ...b.block.rows] },
    said: a.block.text + b.said,
    first: a.first,
    simple,
  };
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
    if (next && phrase.describes && !next.verb) phrase.block.link = make(next.first, 'says which one', 'noun-modification');
    else if (next && phrase.owns) phrase.block.link = make(next.noun, null, 'no-possessive');
    if (next && (phrase.owns || (phrase.describes && !next.verb))) {
      phrase.to = n + 1;
      return;
    }
    // は, an adverb, a clause that goes on: no words for it, only the line.
    if (!TO_VERB.has(phrase.particle ?? '') || phrase.verb) phrase.to = (phrase.goesOn && !phrase.describes) || (!phrase.verb && (phrase.particle !== null || phrase.word.adverb)) ? verbOf(phrases, n) : null;
    if (phrase.particle && !phrase.verb && TO_VERB.has(phrase.particle)) {
      const id = PARTICLE_PATTERN[phrase.particle];
      const at = verbOf(phrases, n);
      const verb = at === null ? undefined : phrases[at];
      const goes = verb && notThere(verb.word);
      const base = goes ? (goes.phrase?.base ?? goes.base ?? []).map((p) => p.text).join('') || goes.surface : null;
      let and = false;
      const what = phrase.block.text.endsWith('とは');
      const says =
        phrase.simple && (!what || (base && /^(?:違う|思う|言う|思える|言える)$/.test(base)))
          ? particleSays({
          particle: phrase.particle,
          noun: phrase.word.surface,
          owned: phrase.simple.owned,
          described: phrase.described,
          pointed: phrase.pointed,
          adverb: !!phrase.word.adverb || /^(..+)\1$/.test(phrase.word.surface) || /ly$/.test(firstGloss(phrase.word.gloss ?? '')),
          also: phrase.simple.behind === 'too',
          verb: base,
          passive: stepsOf(goes?.form).some((s) => /passive/i.test(s)),
          next: next && !phrase.ends && at !== n + 1 ? next.word.surface : null,
            })
          : null;
      if (says && phrase.simple) {
        // The translation has the same word, or another for the same place: "in the night sky".
        const [told, ruled] = [phrase.simple.before?.split(' ')[0] ?? '', says.word.split(' ')[0]];
        const word = told !== '' && (told === ruled || (says.open && ruled !== '' && /^(?:in|on|into)$/.test(told))) ? phrase.simple.before : says.word || null;
        const [first] = phrase.simple.core;
        const bare = says.tells === 'says where' && !!word && /^(?:in|on|at)$/.test(word) && !first.glue && !/^(?:the|such|this|that|each|every|my|your|our|someone|anyone|whose|eternity)\b|^[A-Z]|'s$/.test(first.text);
        const before = bare ? `${word} the` : word;
        and = before === 'and';
        const core = says.instead && !phrase.simple.placed ? [{ text: says.instead, ...(says.word ? null : { glue: true as const }) }] : phrase.simple.core;
        phrase.block.english = saidSimply({ ...phrase.simple, before: and || (phrase.simple.placed && !says.word) ? null : before, core, behind: and ? 'and' : says.instead === 'anyone' ? null : phrase.simple.behind });
        const pattern = phrase.ownRow;
        phrase.block.rows = phrase.block.rows.filter((row) => row !== pattern);
        if ((!verb || and) && pattern?.isNew) phrase.block.rows.unshift({ ...pattern, meaning: before ?? says.tells ?? '' });
      }
      if (!says && phrase.ownRow && !/でも|とは/.test(phrase.ownRow.text) && OPEN.has(phrase.particle)) {
        // Which of its meanings it has here is not sure: none is claimed, and the link or a tap leads to its grammar.
        const row = phrase.ownRow;
        const word = phrase.block.english.find((bit) => bit.glue && BEFORE[phrase.particle ?? '']?.includes(bit.text.split(' ')[0]))?.text;
        phrase.block.rows = phrase.block.rows.flatMap((r) => (r !== row ? [r] : verb ? [] : [{ ...r, meaning: word ?? '' }]));
      }
      if (what && phrase.simple && !says) phrase.block.english = saidSimply({ ...phrase.simple, before: null });
      phrase.to = and ? n + 1 : at;
      if (verb && !and) phrase.block.link = make(verb.said, roleOf(phrase.particle, verb.word, at === n + 1) ?? says?.tells ?? null, id);
    }
  });
}
/** 冷えた時は, かかったせい: after a verb these say how the two halves of the line hang together, as one English word does. */
const TIES: Readonly<Record<string, readonly [english: string, how: string]>> = { 時: ['when', 'says when'], とき: ['when', 'says when'], せい: ['because', 'says why'], おかげ: ['thanks to that', 'says why'] };
function tied(phrases: readonly Phrase[]): void {
  phrases.forEach((phrase, n) => {
    const before = phrases[n - 1];
    const tie = Object.hasOwn(TIES, phrase.said) ? TIES[phrase.said] : undefined;
    if (!tie || !phrase.simple || !before?.describes || !before.block.link) return;
    const also = phrase.simple.behind;
    phrase.block.english = [{ text: tie[0], glue: true }, ...(also ? [{ text: also, glue: true as const }] : [])];
    before.block.link = { ...before.block.link, how: tie[1] };
    // Its own row is on the word itself.
    before.block.rows = before.block.rows.filter((row) => !phrase.block.rows.some((r) => r.patternId !== null && r.patternId === row.patternId));
  });
}

const OPEN = new Set(['に', 'で', 'と', 'まで']);
const PARTICLE_PATTERN: Readonly<Record<string, string>> = { を: 'wo-object', が: 'ga-subject', に: 'ni-target', で: 'de-place', へ: 'he-direction', から: 'kara-made', まで: 'kara-made', と: 'to-and' };

/** Forms after which the clause goes on to another verb. */
const GOES_ON = /^(?:て-form|ます-stem|に: adverb|Adverb|で: … and|くって|ても|たって|ば:|たら|ながら|ず|たり|ちゃ:)/;
const ALONE = /^(?:に|で|と|では|には|を|が|の|は|も|じゃ|って)$/;

/** The line's phrases in order, each once. `translation` is the line's English. */
export function lineBreakdown(pieces: readonly SongPiece[], lesson: number | null, translation: string | null = null): LineBlock[] {
  const phrases: Phrase[] = [];
  const matters = noMatter(pieces);
  const closers = new Map([...matters.values()].map((m) => [m.to, m]));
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
    while (!pieces[i].phrase && !pieces[i + 1]?.phrase && leads(pieces[i], pieces[i + 1])) i++;
    const lead = pieces.slice(start, i);
    const owner: Bit[] = mine ? [{ text: PRONOUNS[firstGloss(pieces[start].gloss ?? '')][0], glue: true }] : [];
    const head = notThere(notDone(pieces, i));
    const phrase = head.phrase && i + head.phrase.size <= pieces.length ? head.phrase : undefined;
    const words = pieces.slice(i, i + (phrase?.size ?? 1));
    i += words.length;
    const none = !phrase && head.kind === 'word' && !head.form && head.surface !== 'ない' && isNone(pieces[i]) && !firstGloss(head.gloss ?? '').startsWith('to ');
    if (none) i++;
    if (head.kind !== 'unknown' || foreign) while (i < pieces.length && pieces[i].kind !== 'punct' && isEnding(pieces[i])) i++;
    const after = head.kind === 'grammar' ? pieces.slice(start, i) : pieces.slice(start + lead.length + words.length, i);
    // After English or a mark ("Love" と) a particle has nothing here to say something about.
    if (head.kind === 'grammar' && after.length === 1 && ALONE.test(head.surface)) continue;
    const last = words[words.length - 1];
    // 電話: a noun, though 電話する is a verb.
    // 切なさ, 強さ: nouns made of adjectives
    const ness = /さ$/.test(head.surface) && /い$/.test((head.base ?? []).map((p) => p.text).join(''));
    const verb = !!phrase || (!!head.predicate && !ness && (!!head.form || firstGloss(head.gloss ?? '').startsWith('to ') || /い$/.test(head.surface)));
    const noun = foreign || (head.kind === 'word' && !verb && !none);

    // A noun's own particle is said in the English; everything else after a word gets a row.
    const own = noun ? after.find((p) => (p.kind === 'grammar' && !isNa(p)) || p.surface === 'よりも' || SAE.test(p.surface)) : undefined;
    const particle = own && own === after[0] && own.patterns?.[0] !== 'n-desu' && !own.gloss?.startsWith('explanation') ? own.surface : null;
    // には, でも, からの: the first says how the noun belongs, も adds "too".
    const base = particle && particle.length > 1 && /[はも]$/.test(particle) && BEFORE[particle.slice(0, -1)] ? particle.slice(0, -1) : particle;
    const next = pieces[i];
    /** 君の帰る場所: before a verb that describes a noun, の is が. */
    const does = base === 'の' && after.length === 1 && !!next?.predicate && !!next.patterns?.includes('noun-modification') && (!!next.form || firstGloss(next.gloss ?? '').startsWith('to ')) || (base === 'の' && after.length === 1 && THERE[next?.surface ?? ''] !== undefined && pieces[i + 1]?.kind === 'word');
    let english: Bit[] = [];
    let spoken = false;
    let simple: Simple | null = null;
    const simply = (bits: Bit[], front: boolean, object: string | null): Simple => ({ before: null, core: bits, behind: null, front, object, placed: false, owned: mine });
    if (phrase) {
      const here = phraseHere(phrase);
      english = opening(here.gloss === 'time passes' && EVEN_IF(last) ? 'even if … time passes' : inForm(here.gloss, here.form, false, after.length > 0));
    }
    else if (foreign || (head.kind === 'word' && head.gloss)) {
      const counted = /^counter for (.+)/.exec(head.gloss ?? '');
      const number = /^[\d０-９]+$/.exec(pieces[start - 1]?.surface ?? '');
      const meaning = foreign ? head.surface : counted && number ? `${number[0]} ${counted[1].split(';')[0]}` : head.gloss?.startsWith('counter for occurrences') ? 'times' : inForm(CORE[(head.base ?? []).map((p) => p.text).join('') || head.surface] ?? head.gloss ?? '', head.form, isDoneNoun(head), after.length > 0);
      const pronoun = noun ? PRONOUNS[meaning] : undefined;
      const leading = lead.slice(mine ? 2 : 0).map((p) => firstGloss(p.gloss ?? '').replace(/^to like$/, 'favourite'));
      const words_ = [...leading, leading.length > 0 ? meaning.replace(/^the /, '') : mine ? meaning.replace(/^(?:the|one's) /, '') : meaning].join(' ');
      const like = noun && after.some((p) => p.patterns?.some((id) => LIKE.has(id)));
      const there = THERE[head.surface];
      const wasThere = THERE[(head.base ?? []).map((p) => p.text).join('')];
      const asks = [...matters.keys()].find((from) => from >= start && from < start + lead.length + words.length);
      const evenHere = noun && base === 'で' && particle === 'でも' && !offers(pieces, pieces.indexOf(own as SongPiece));
      const nobody = noun && after[0]?.surface === 'も' ? ANY[head.surface] : undefined;
      if (nobody) {
        english = [{ text: nobody }];
        spoken = true;
      } else if (asks !== undefined) {
        // どんな私でも: "no matter what kind of me"; どこに of どこにいても: "no matter where"
        const rest = pieces[asks] === head ? [] : [...leading.slice(lead.indexOf(pieces[asks]) + 1), pronoun ? `kind of ${pronoun[1]}` : meaning];
        english = [{ text: matters.get(asks)?.meaning ?? '', glue: true }, ...(rest.length > 0 ? [{ text: rest.join(' ') }] : [])];
        spoken = true;
      } else if (evenHere) {
        // 会えない時でも: "even when"
        const place = particleEnglish('で', meaning, translation);
        const when = lead.length === 0 && /^(?:時|とき)$/.test(head.surface);
        english = [{ text: place && !when ? `even ${place}` : 'even', glue: true }, ...owner, { text: when ? 'when' : pronoun ? [...leading, pronoun[1]].join(' ') : words_ }];
        spoken = true;
      } else if (noun && particle === 'でも') {
        english = [...owner, { text: words_ }, { text: 'or something', glue: true }];
        spoken = true;
      } else if (there && !head.form) english = [{ text: there }];
      else if (wasThere && !phrase && /^(?:is|isn't|was|wasn't|be)$/.test(meaning.replace(/ and …$/, ''))) english = [{ text: meaning.replace(/^\S+/, '$& there') }];
      else if (particle === 'の' && LIKE_ADJECTIVE.test(meaning) && !like && after.length === 1) {
        english = [{ text: words_ }];
        spoken = true;
        simple = simply(english, true, null);
      } else if (base === 'の' && pronoun && !like && !does && after.length === 1) {
        english = [{ text: pronoun[0], glue: true }];
        spoken = true;
        simple = simply(english, true, pronoun[1]);
      } else if (like || (noun && after.some((p) => p.surface === 'まま'))) english = [{ text: like ? 'like' : 'just as', glue: true }, ...owner, { text: pronoun ? pronoun[1] : words_ }];
      else {
        const before = base && !does ? particleEnglish(base, meaning, translation) : null;
        const behind = base && !closers.has(start + lead.length + words.length) ? (AFTER[base] ?? (after.slice(0, 2).some((p) => p.surface.endsWith('も') && p.kind === 'grammar') ? 'too' : undefined)) : undefined;
        // さえも: "even" has said it
        const text = pronoun && particle && !does && !['は', 'が', 'も'].includes(particle) ? [...leading, pronoun[1]].join(' ') : words_;
        // 君の前で: "in front of you"; その前に: "before that"
        const from = mine && lead.length === 2 ? PRONOUNS[firstGloss(pieces[start].gloss ?? '')][1] : lead.length === 1 ? { この: 'this', その: 'that', あの: 'that' }[lead[0].surface] : undefined;
        const place = from ? ownedPlace(head.surface, base, mine ? pieces[start].surface : '時') : null;
        const plain: Simple = {
          ...simply(place && from ? [{ text: place, glue: true }, { text: from }] : [...owner, ...opening(text)], false, null),
          before: place && before !== 'from' ? null : before,
          behind: behind ?? null,
          placed: !!place,
          owned: !!place || mine,
        };
        english = saidSimply(plain);
        if (noun && !does && after.length <= 1) simple = plain;
        spoken = !!before || !!behind;
      }
    }

    // 何をしていても: "no matter what" has said the "even if"
    if (closers.has(i - after.length - 1) && EVEN_IF(last)) english = english.filter((b) => b.text !== 'even if').map((b) => (b.glue ? b : { ...b, text: b.text.replace(/^(?:even if )?… /, '') }));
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
    if (phrase) {
      const base = phrase.base.map((p) => p.text).join('');
      rows.push(said(base, plainGloss(PHRASE_SAYS[base] ?? phrase.gloss), null, false));
    }
    const temo = getPattern('temo');
    const evenRow = (text: string, meaning: string): BlockRow => said(text, meaning, temo?.id ?? null, !!temo && !grammarMet(temo, lesson));
    // The でも or ても that closes a "no matter" is told with its question word.
    const closing = (at: number, ending: string): BlockRow | null => {
      const asked = closers.get(at);
      return asked ? evenRow(`${asked.text} … ${ending}`, asked.meaning) : null;
    };
    let ownRow: BlockRow | null = null;
    const following = after.flatMap((piece, n) => {
      const at = i - after.length + n;
      const row = isNa(piece)
        ? null
        : EVEN_IF(piece) ? particleRow(piece, n > 0 ? after[n - 1] : last, lesson) : (closing(at, piece.surface) ?? (noun && piece.surface === 'でも' && n === 0 && !offers(pieces, at) ? evenRow('でも', 'even …') : particleRow(piece, n > 0 ? after[n - 1] : head.kind === 'grammar' ? undefined : last, lesson)));
      // Said by the English already, unless the learner has not met it or it is told with its question word.
      // みたいに, ままで, だけで: the word before it has said it; だと: what is said or thought
      if (row && n > 0 && /^[にで]$/.test(piece.surface)) return [];
      if (row && piece.surface === 'と' && after[n - 1]?.surface.endsWith('だ')) return [{ ...row, meaning: 'what is said or thought' }];
      if (!row || (piece === own && spoken && !row.isNew && !closers.has(at))) return [];
      if (piece === own) ownRow = row;
      return [row];
    });
    const told = new Set(following.map((row) => row.patternId));
    const matter = closing(i - after.length - 1, stepsOf(last.form).some((s) => s.startsWith('たって')) ? 'たって' : 'ても');
    if (last.kind === 'word') {
      rows.push(...endingRows(last, lesson).filter((row) => !told.has(row.patternId) && !(noun && row.patternId === 'kara-made') && !(matter && row.patternId === 'temo') && !(row.patternId === 'demo-example' && !offers(pieces, i - after.length))));
      if (matter) rows.push(matter);
    }
    rows.push(...following);
    // A particle that stands alone: its row says it all.
    if (head.kind === 'grammar') english = rows[0] ? [{ text: head.surface === 'でも' ? (pieces[i]?.surface === 'いい' ? 'even if' : 'but') : (rows[0].meaning.split(' / ')[0] ?? ''), glue: true }] : [];
    if (head.kind === 'grammar') rows.shift();

    const parts: BlockPart[] = [...lead.flatMap((p) => partsOf(p).map((part): BlockPart => (p.kind === 'grammar' ? { ...part, glue: true } : part))), ...(head.kind === 'grammar' ? [] : words.flatMap(partsOf))];
    parts.push(...after.flatMap(partsOf).map((p) => ({ ...p, glue: true as const })));
    const text = pieces.slice(start, i).map((p) => p.surface).join('');
    phrases.push({
      block: { parts, text, english, link: null, rows, to: null },
      to: null,
      goesOn: after.some((p) => /^(?:から|ので|けど|のに|なら|し)$/.test(p.surface)) || GOES_ON.test(stepsOf(last.form).at(-1) ?? ''),
      word: head,
      said: [...lead, ...words].map((p) => p.surface).join(''),
      noun: phrase ? head.surface : [...lead, ...words].map((p) => p.surface).join(''),
      particle: does ? 'が' : base,
      // 素晴らしい恋しよう: no verb of its own.
      verb: verb && !(head.surface.endsWith('い') && !THERE[head.surface] && !head.form && !phrase && after.length === 0 && next?.kind === 'word') && !stepsOf(head.form).at(-1)?.startsWith('Adverb'),
      describes: verb && after.length === 0 && next?.kind === 'word' && !next.adverb && (!!last.patterns?.includes('noun-modification') || (THERE[last.surface] !== undefined && pieces[start - 1]?.surface === 'の')),
      owns: noun && !does && after[after.length - 1]?.surface === 'の' && !after[after.length - 1].patterns?.includes('n-desu') && !!next && next.kind !== 'punct' && hasJapanese(next.surface),
      ends: after.some((p) => /^(?:って|よ|ね|わ|ぞ|か|かな)$/.test(p.surface)),
      first: [...lead, ...words].map((p) => p.surface).join(''),
      simple,
      ownRow,
      pointed: lead.some((p) => /^[こそあど]/.test(p.surface)),
      described: lead.length > 0 && !mine,
    });
  }
  for (let n = 0; n + 1 < phrases.length; ) {
    const one = phrases[n].owns ? joined(phrases[n], phrases[n + 1], lesson) : null;
    if (one) phrases.splice(n, 2, one);
    else n++;
  }
  link(phrases, lesson);
  tied(phrases);
  // を and が are told by the link when it says what the noun is to the verb.
  for (const { block, particle } of phrases) if (block.link?.how && (particle === 'を' || particle === 'が')) block.rows = block.rows.filter((row) => row.patternId !== block.link?.patternId);
  // A phrase sung twice is said once.
  const kept = phrases.filter((phrase, n) => phrases.findIndex((p) => p.block.text === phrase.block.text) === n);
  return kept.map((phrase, n) => {
    const to = phrase.to === null ? -1 : kept.findIndex((p) => p.block.text === phrases[phrase.to as number].block.text);
    return { ...phrase.block, to: to > n ? to : null };
  });
}
