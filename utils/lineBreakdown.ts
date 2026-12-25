import { afterTags, formTags, stepsOf, tag, tellsLabel, type Tag } from './breakdownTags';
import { stems } from './fittingGloss';
import { englishForm } from './formEnglish';
import { withoutNotes } from './glossNotes';
import { hasMore, shortLabel } from './learningEvidence';
import type { FuriganaPart, SongPiece } from './reelsFeed';
import { hasJapanese } from './songLines';
import { wholeWords } from './songIdioms';
import { ownedPlace, particleSays, theThing } from './songParticles';

/**
 * How a song line works (docs/songs.md 11.10): one row per phrase, every row the same: the phrase, what it says in this line
 * (夜空に = "in the night sky"), and a label for each particle and ending in it (`utils/breakdownTags.ts`). Grammar has one
 * colour on both sides. What a word means is a tap on the word away, so no dictionary entries here. English words, marks and
 * sung sounds are left out. Meanings are the dictionary's; the line's translation only decides between them (に: "in", "at"
 * or "to").
 */

/** A bit of a phrase; `glue`: a particle, an ending, or the English that says it (all in one colour). */
export interface Bit {
  text: string;
  glue?: true;
}
export type BlockPart = FuriganaPart & { glue?: true };

export interface LineBlock {
  parts: BlockPart[];
  text: string;
  /** The phrase in this line's English; empty: the dictionary does not have it. */
  english: Bit[];
  tags: Tag[];
  /** The block it leads on to (its place in the list), for the line drawn beside them; null: the sentence lands here. */
  to: number | null;
}

/**
 * The parts by word, each with the particle or ending on it: a phrase too wide for its column breaks between them, never
 * inside 喜び or before を. A part with a reading starts a word, and so does what follows a particle; kana after a kanji is
 * the rest of the word.
 */
export function phraseUnits(parts: readonly BlockPart[]): BlockPart[][] {
  const units: BlockPart[][] = [];
  parts.forEach((part, n) => {
    const before = parts[n - 1];
    if (!before || (!part.glue && (part.reading || !before.reading || before.glue))) units.push([part]);
    else units[units.length - 1].push(part);
  });
  return units;
}

/** Dictionary words that work as an ending of what stands before them. */
const ENDINGS = new Set(['mitai', 'rashii', 'you-da', 'hazu', 'tsumori', 'mama', 'sou-looks', 'sou-hearsay', 'bakari', 'no-you-ni', 'you-ni', 'te-hoshii', 'kamoshirenai']);
const ENDING_WORDS = /^(?:みたい|らし|の?よう|はず|つもり|まま|そう|ばかり|ほし|欲し|かも)/;
/** だって after a word is not the "but" that opens a sentence (JMdict: "even"). */
const EVEN = 'だって';

const KANJI = /\p{Script=Han}/u;
const LATIN = /^[A-Za-z][A-Za-z'’-]*$/;

const partsOf = (piece: SongPiece): FuriganaPart[] => (piece.furigana.length > 0 ? piece.furigana : [{ text: piece.surface, reading: null }]);
/** The dictionary's words without its notes in brackets, which are for telling meanings apart: "to spread (of a rumour, …)". */
export function plainGloss(gloss: string): string {
  const words = withoutNotes(gloss).split(/;\s*/).map((g) => g.replace(/\s+/g, ' ').trim());
  const whole = words.filter((g) => g.length > 0 && !g.endsWith('…') && g !== 'to');
  return whole.length > 0 ? whole.join(', ') : gloss;
}

/** A word's meaning as it is said here: the first of the dictionary's that is whole. */
const firstGloss = (gloss: string): string => {
  if (/^\(not\) ever\b/.test(gloss)) return 'never';
  const first = plainGloss(gloss).split(', ')[0];
  return SAID[first] ?? first;
};
/** The dictionary's noun for what English says with a verb or an adjective: 好き "liking". */
const SAID: Readonly<Record<string, string>> = { liking: 'to like', disliking: 'to dislike', 'being good at': 'good at', 'for the first time': 'first', 'the heck': 'on earth', 'sweet-tasting': 'sweet', sometime: 'someday', 'absorbed in': 'absorbed', 'to hesitate to': 'to hesitate', 'to draw toward one': 'to draw closer',
  'liking very much': 'to love', loving: 'to love', '-like': 'like', 'like a ...': 'typical', 'this as': 'like this', eye: 'eyes', Earth: 'the Earth', Sun: 'the sun' };
/** Words that hold a sentence together, and are read as such: ある is "there is", not "to be; to exist". */
const CORE: Readonly<Record<string, string>> = { なる: 'to become', 成る: 'to become', 見える: 'to be visible', 二人: 'the two', ふたり: 'the two', '2人': 'the two', 明るい: 'bright', あかるい: 'bright', 好み: 'taste', 一歩: 'one step', '1歩': 'one step', 二歩: 'two steps' };
/** この先, その昔: said as one. */
const WHOLE: Readonly<Record<string, string>> = { この先: 'from here on', その昔: 'long ago', その全て: 'all of that', このまま: 'like this', この心から: 'from the bottom of my heart', その心から: 'from the bottom of the heart', 本当のとこ: 'the truth', ほんとうのとこ: 'the truth' };
/** 本当は: with this particle it says something else than alone. */
const WITH: Readonly<Record<string, string>> = { 本当は: 'in truth', ほんとは: 'in truth', ホントは: 'in truth' };
/** 見てみて, 見ないで: "look"; 見た, 見える夢 stay "see". */
const LOOKS = /^(?:て-form|ている|てる|てた|てみる|ながら|Command|てほしい)/;
const THERE: Readonly<Record<string, string>> = { ある: 'is there', ない: "isn't there", 無い: "isn't there" };

/** Nouns that are the English verb as well: 心配しないで is "don't worry", 準備して stays "do preparation". */
const VERB_TOO = /^(?:call|catch|check|control|cry|dance|dream|escape|escort|flash|guess|hope|hug|jump|kiss|knock|laugh|link|look|love|practice|promise|race|regret|rest|return|skip|sleep|smile|start|stop|study|support|surprise|travel|trust|wait|walk|wish|work|worry)$/;
/** The verb of a noun that English does not "do": 想像して is "imagine", not "do imagination". */
const DOES: Readonly<Record<string, string>> = {
  imitating: 'imitate', imagination: 'imagine', fumbling: 'fumble', prediction: 'predict', sharing: 'share', completion: 'be completed', meaning: 'mean', expectation: 'expect', consciousness: 'be conscious of it',
  endurance: 'put up with it', proof: 'prove', concentration: 'concentrate', attention: 'pay attention', preparation: 'prepare', synchronization: 'synchronize', 'deep breath': 'take a deep breath', freezing: 'freeze',
  'declaration of love': 'declare love', reservation: 'reserve', 'peace of mind': 'feel relieved', unreasonable: 'overdo it', fluffy: 'be fluffy', confession: 'confess', arrival: 'arrive', departure: 'depart', decision: 'decide',
  exploration: 'explore', operation: 'operate', growth: 'grow', success: 'succeed', failure: 'fail', invitation: 'invite', explanation: 'explain', connection: 'connect', contact: 'contact', participation: 'participate', beginning: 'begin',
  hesitation: 'hesitate', hindrance: 'disturb', 'going round in circles': 'go round in circles', crossing: 'cross',
};
const IS_DOING = (step: string): boolean => /^(?:ている|てる)/.test(step);
const NEGATIVE = (step: string): boolean => step.startsWith('Negative') || step.includes(': not');

/** A state that English says with an adjective: 幸せだった "was happy", 不安になる "become anxious". */
const STATE_AS: Readonly<Record<string, string>> = { happiness: 'happy', anxiety: 'anxious', freedom: 'free', comfort: 'comfortable', eternity: 'eternal' };
const AS_ADVERB: Readonly<Record<string, string>> = { good: 'well', freedom: 'freely', eternity: 'forever', anxiety: 'anxiously', important: 'with care', overbearing: 'forcefully', best: 'supremely', reverse: 'the other way round', 'long time': 'after a long time' };
/** "gently" of "gentle"; a word that has none stays as it is. */
function adverbOf(adjective: string): string {
  if (Object.hasOwn(AS_ADVERB, adjective)) return AS_ADVERB[adjective];
  if (!/^[a-z-]+$/.test(adjective) || /(?:ly|ed|ing|ful of|again|ish)$/.test(adjective) || /^(?:fast|early|late|hard|far|near|long|high|low|enough|much|many|little|more|straight|first|small|big|away|together|alone|well)$/.test(adjective)) return adjective;
  if (/[^aeiou]y$/.test(adjective)) return `${adjective.slice(0, -1)}ily`;
  if (/[^aeiou]le$/.test(adjective)) return `${adjective.slice(0, -1)}y`;
  return `${adjective}${adjective.endsWith('ic') ? 'al' : ''}ly`;
}

/** What a heart, a light or a song does, not a person. */
const THING_DOES = /\b(make|made) someone (?=(?:shine|end|bloom|resound|ring|come together|begin|spread|overflow|flow|disappear|melt|shake|sway|get lively)\b)/;
/** "to be conveyed; to spread" in its form ("is being conveyed"); without a form, or one English does not say, "be conveyed". */
function inForm(gloss: string, form: string | undefined, noun: boolean, more: boolean): string {
  let steps = stepsOf(form);
  // 壊れそうな, 壊れそうに: what stands after そう says nothing more
  if (steps.length > 1 && /^(?:な:|に: adverb)/.test(steps[steps.length - 1])) steps = steps.slice(0, -1);
  const first = firstGloss(gloss);
  const verb = first.startsWith('to ');
  const plain = verb ? first.slice(3) : first;
  if (noun && steps.length > 0 && Object.hasOwn(DOES, first)) return inForm(`to ${DOES[first]}`, form, false, more);
  if (noun && VERB_TOO.test(first)) return inForm(`to ${first}`, form, false, more);
  // 準備しなくて: "preparation" has no form of its own, and the "don't" must not get lost.
  if (noun && !verb && steps.length > 0 && !/^すぎる/.test(steps[0]) && !steps.some((s) => /Passive|passive|Causative/.test(s))) {
    const does = englishForm('to do', steps.map((s) => s.replace('する', '')), true);
    if (does) return `${does.replace(/ and …$/, '')} ${plain}${!more && / and …$/.test(does) ? ' and …' : ''}`;
  }
  // 聞こえる: "is heard"
  if (steps.length === 0 && plain.startsWith('be ')) return `is ${plain.slice(3)}`.replace(/^is able to\b/, 'can');
  // 好きになる: "come to like"
  if (verb && steps[0] === 'Becomes') return inForm(`to come to ${plain}`, steps.slice(1).join(' · '), false, more);
  // 優しく歌う: "gently"; not before する, where it is what something is made
  if (!verb && steps.length === 1 && /^(?:Adverb|に: adverb)/.test(steps[0])) return adverbOf(plain);
  // トキメキ: a noun
  if (!verb && steps.length === 1 && steps[0] === 'ます-stem') return plain;
  const state = !verb && steps.length > 0 && Object.hasOwn(STATE_AS, plain) ? STATE_AS[plain] : null;
  // 素直でいる: "stay honest"
  if (!verb && steps[0]?.startsWith('で') && IS_DOING(steps[1] ?? '')) return inForm(`to stay ${state ?? plain}`, steps.slice(2).join(' · '), false, more);
  // A noun in ing is no adjective; 素直な stands before its noun as it is.
  const nounLike = !verb && !state && (noun ? !/^すぎる/.test(steps[0] ?? '') : /ing\b/.test(first) && !/^(?:frighten|irritat|embarrass|excit|stimulat|interest|bor|overbear|charm|amaz)ing$/.test(first));
  const formed = steps.length === 0 || nounLike || steps[steps.length - 1].startsWith('な:') ? null : englishForm(state ?? first, steps, verb);
  if (!formed) return steps.some(NEGATIVE) ? `not ${plain}` : plain;
  const whole = formed
    .replace(/\b(?:is|was|be|being) laughed\b/, '$& at')
    // 出来ない: "can't do"
    .replace(/\b(is|isn't|was|wasn't) able to\b/, (_, is: string) => ({ is: 'can', "isn't": "can't", was: 'could', "wasn't": "couldn't" })[is] ?? is)
    // 泣きそう: "about to cry"
    .replace(/\blook(?:s|ed)? like it will\b/, 'about to')
    // 乗り越えてきた: what てくる adds is in its label
    .replace(/ and (?:come|came) \(back\)/, '')
    // 輝かせる: "make it shine"; 決めさせない: "don't let someone decide"; 信じさせてくれた: "made me believe"
    .replace(THING_DOES, '$1 it ')
    .replace(/\bdon't make someone\b/, "don't let someone")
    .replace(/\b(make|made) someone (.+) for me$/, '$1 me $2');
  // 置いといて: "put aside", nothing is done ahead
  const said = plain === 'put' ? whole.replace(/^put in advance\b/, 'put aside') : whole;
  return more ? said.replace(/ and …$/, '') : said;
}

/** なかった and なくて of 無い are said as ある with "not": "wasn't there", not "was nonexistent". */
function notThere(piece: SongPiece): SongPiece {
  const base = (piece.base ?? []).map((p) => p.text).join('');
  // じゃなくて
  if (piece.form && base === 'じゃない') return { ...piece, gloss: 'to be', form: `Negative · ${piece.form}` };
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

/**
 * The meaning that asks for the word (the gap game's review): as the line sings it, "ate" for 食べました; where the form would
 * lose part of the meaning ("made" for 電話をかけました, "is no" for けっこうです) the dictionary form, whole.
 */
export function clueFor(piece: SongPiece): string {
  const label = shortLabel(piece.gloss);
  return hasMore(label) ? label : asSung(piece);
}

/** Verbs whose られる is "is done to" in a song, not "can"; with a "not" it is "can't". */
const DONE_TO = new Set(['引き寄せる', '染める', '傷つける']);
/** The piece as this line has it: られる and ず of the dictionary read one way only. */
function asHere(piece: SongPiece, i: number, pieces: readonly SongPiece[]): SongPiece {
  if (piece.kind !== 'word' || !piece.form) return piece;
  const base = (piece.base ?? []).map((p) => p.text).join('');
  // "におわせ": what one posts to hint at something
  if (/^(?:にお|匂)わせ$/.test(piece.surface) && piece.form === 'Command') return { ...piece, gloss: 'dropping hints', form: undefined, base: undefined, predicate: undefined };
  if (base === '見る' && (stepsOf(piece.form).some((s) => LOOKS.test(s)) || (/Negative$/.test(piece.form) && pieces[i + 1]?.surface === 'で'))) return { ...piece, gloss: 'to look (at)' };
  const steps = stepsOf(piece.form).map((s, _, all) => (DONE_TO.has(base) && s.startsWith('Potential / passive') && !all.some(NEGATIVE) ? 'Passive' : s === 'ず' || s.startsWith('ず:') ? 'ずに: without …ing' : s));
  const form = steps.join(' · ');
  return form === piece.form ? piece : { ...piece, form };
}

/** What a thing has when it "does" it: 猫の形をしている "has the shape of a cat", 青い目をした "with blue eyes". */
const HAD = new Set(['形', 'かたち', 'カタチ', '色', '目', '瞳', '顔', '表情', '姿', '格好', '声', '髪', '手', '肌', '味', '匂い', '香り']);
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

/** な said after a word (見つけたいな, モノクロな): the dictionary has only the "don't" of するな. */
const isNa = (piece: SongPiece): boolean => piece.surface === 'な' && piece.kind !== 'punct';
/** 涙さえも: the dictionary has さえ as a word. */
const SAE = /^(?:で?さえ|すら)$/;
/** 美しいはず, 素直なまま: no noun of their own. */
const AS_ENDING = /^(?:はず|まま|つもり)$/;
const isEnding = (piece: SongPiece): boolean =>
  piece.kind === 'grammar' || SAE.test(piece.surface) || piece.surface === 'じゃ' || piece.surface === 'わ' || piece.surface === 'かも' || AS_ENDING.test(piece.surface) || piece.surface === 'よりも' || isNa(piece) || /^(?:(?:じゃ|では)な|な(?:んだ|のだ)$)/.test(piece.surface) || (piece.kind === 'word' && ENDING_WORDS.test(piece.surface) && !!piece.patterns?.some((id) => ENDINGS.has(id)));

/** 必要ない, 愛想なくて: ない right after the word says there is none of it. */
const isNone = (piece: SongPiece | undefined): boolean => piece?.kind === 'word' && THERE[(piece.base ?? []).map((p) => p.text).join('') || piece.surface] === "isn't there";

/** 準備した, 邪魔されて: a noun with する; its English is the noun's. */
function isDoneNoun(piece: SongPiece): boolean {
  const base = (piece.base ?? []).map((p) => p.text).join('');
  return base.length > 0 && !base.endsWith('い') && piece.surface.startsWith(base) && /^(?:し|す|さ|せ|でき)/.test(piece.surface.slice(base.length));
}

/** 躊躇する: a noun with する and no ending. */
const doesWhat = (piece: SongPiece): string | undefined => (/.する$/.test(piece.surface) && Object.hasOwn(DOES, firstGloss(piece.gloss ?? '')) ? `to ${DOES[firstGloss(piece.gloss ?? '')]}` : undefined);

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
const LIKE = new Set(['mitai', 'no-you-ni', 'rashii']);
/** Endings after the word that carries them, in the English said before it. */
const AROUND: Readonly<Record<string, Bit['text']>> = { なら: 'if', から: 'because', だから: 'because', ので: 'because', のに: 'although', けど: 'but' };
/** Said after it, as in the line: "had a hole, it seems". */
const AT_END: Readonly<Record<string, Bit['text']>> = { かな: 'I wonder', みたい: 'it seems' };
/** Endings that say something else after a verb than after a noun. */
const AFTER_VERB: Readonly<Record<string, string>> = { より: 'rather than', よりも: 'rather than', まで: 'until', ほど: 'so much that', くらい: 'so much that', ぐらい: 'so much that' };
/** 待つほど: "the more … wait" */
const MORE = /^(?:待つ|拾う|進む|思う|想う|口にする)$/;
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
/** The words English adds for an ending: "don't" of "don't stop", "for me" of "said for me". */
const ADDED = /^(?:don't|didn't|isn't|wasn't|can't|couldn't|can|could|must|may|is|was|want(?:ed)? to|let's|just|please|not|no|without|while|end(?:ed)? up|become|became|try|tried|come to|came to|go on|went on|stay|want(?:ed)? someone to|about to|have someone|had someone|make (?:someone|it|me)|made (?:someone|it|me)|let (?:someone|me)|begin to|began to|keep|kept|things like|look(?:ed)?|too)(?= )/;
const ADDED_AFTER = / (?:for me|for someone|too much|in advance|any more|each other|completely)$/;
/** A word in its form as bits: "[even if] time passes", "[didn't] stop", "connect [and]". `plain`: the word without its form. */
function formed(text: string, plain: string): Bit[] {
  const bits: Bit[] = [];
  const behind: Bit[] = [];
  const own = plain.replace(/^to /, '').split(' ')[0];
  const isOwn = (word: string): boolean => word === own || (own === 'be' && /^(?:is|was)$/.test(word)) || (own === 'look' && word === 'looked');
  let rest = text;
  if (rest.endsWith(' and …')) {
    behind.push({ text: 'and', glue: true });
    rest = rest.slice(0, -' and …'.length);
  }
  const opens = /^(even if|if) … /.exec(rest);
  if (opens) {
    bits.push({ text: opens[1], glue: true });
    rest = rest.slice(opens[0].length);
  }
  for (let found = ADDED.exec(rest); found; found = ADDED.exec(rest)) {
    const word = found[0];
    if (isOwn(word.split(' ')[0])) break;
    bits.push({ text: word, glue: true });
    rest = rest.slice(word.length + 1);
  }
  const after = ADDED_AFTER.exec(rest);
  if (after) {
    behind.unshift({ text: after[0].slice(1), glue: true });
    rest = rest.slice(0, after.index);
  }
  return [...bits, { text: rest }, ...behind];
}

/** The word's own writing with its ending as glue: 止ま + らない. What changed from the dictionary form is the ending. */
function endingParts(piece: SongPiece): BlockPart[] {
  const parts: BlockPart[] = partsOf(piece);
  const steps = stepsOf(piece.form);
  const base = (piece.base ?? []).map((p) => p.text).join('');
  if (steps.length === 0 || base === '' || (steps.length === 1 && steps[0].startsWith('な:'))) return parts;
  let same = 0;
  while (same < base.length && piece.surface[same] === base[same]) same++;
  if (same === 0) return parts;
  let at = 0;
  return parts.flatMap((part): BlockPart[] => {
    const from = at;
    at += part.text.length;
    if (at <= same) return [part];
    if (from >= same) return [{ ...part, glue: true }];
    // A reading stands over the whole of its kanji.
    if (part.reading !== null) return [part];
    return [{ text: part.text.slice(0, same - from), reading: null }, { text: part.text.slice(same - from), reading: null, glue: true }];
  });
}

/** 初めての恋, 最高の夏: "of" says nothing here. */
const LIKE_ADJECTIVE = /^(?:one|four-leaf|over the phone|through the .+|first|last|next|same|best|biggest|greatest|highest|special|real|true|only|own|everyday|daily|usual|favou?rite|new|many|all|both|each|every|various|unknown|eternal|endless|ordinary|normal|another|other)$/;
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
function particleEnglish(particle: string, noun: string, translation: string | null, placed = false): string | null {
  const choices = BEFORE[particle];
  if (!choices) return null;
  const words = wordsBefore(noun, translation) ?? [];
  // 駅まで: "to" a place, "until" a time
  if (particle === 'まで' && placed) return 'to';
  for (let n = words.length - 1; n >= 0; n--) {
    if (choices.includes(words[n])) return words.slice(n + 1).every((w) => ARTICLES.has(w)) ? words.slice(n).join(' ') : words[n];
  }
  return choices.length === 1 ? choices[0] : (ELSE[particle] ?? null);
}

/** お of お望み. */
const HONORIFIC = (piece: SongPiece): boolean => /^[おご]$/.test(piece.surface) && !!piece.gloss?.startsWith('honorific');
/** お願い, 笑い: nouns that only look like an い-adjective. */
const DEED = /(?:願|想|思|笑|誓|違|匂|会|祝|救|迷|戦|憩|集)い$/;
/** 小さな, 冷たい, この: says something of the noun right after it, and is said with it ("small boat"). */
function leads(piece: SongPiece, next: SongPiece | undefined): boolean {
  if (HONORIFIC(piece)) return !!next;
  if (piece.kind !== 'word' || !piece.gloss || THERE[piece.surface] || !next || (AS_ENDING.test(next.surface) && !/^[こそあ]の$/.test(piece.surface)) || !(LATIN.test(next.surface) || (next.kind === 'word' && !next.predicate && next.gloss))) return false;
  const first = firstGloss(piece.gloss);
  if ((first.startsWith('to ') && first !== 'to like' && first !== 'to love') || /ing\b/.test(first)) return false;
  if (piece.form) return piece.form.endsWith('な: before a noun');
  return /^(?:[こそあど]の|同じ|[こそあど]んな|新|全)$/.test(piece.surface) || /な$/.test(piece.surface) || (!!piece.predicate && piece.surface.endsWith('い') && !DEED.test(piece.surface));
}

/** 君の, 私の before a noun of its own. */
function ownsNext(pieces: readonly SongPiece[], i: number): boolean {
  const [who, no, noun] = [pieces[i], pieces[i + 1], pieces[i + 2]];
  return who.kind === 'word' && PRONOUNS[firstGloss(who.gloss ?? '')] !== undefined && no?.surface === 'の' && noun?.kind === 'word' && !/^(?:まま|こと|事)$/.test(noun.surface) && !!noun.gloss && !noun.phrase && !firstGloss(noun.gloss).startsWith('to ') && THERE[noun.surface] === undefined;
}

/** Where a block's words end and its particles begin, for the links between blocks. */
interface Phrase {
  block: LineBlock;
  /** The word that carries the phrase. */
  word: SongPiece;
  /** Its text without the particles. */
  said: string;
  particle: string | null;
  verb: boolean;
  /** A verb right before a noun: 戸惑う私. */
  describes: boolean;
  /** の of a noun: it goes with the next one. */
  owns: boolean;
  /** A mark follows: the clause ends here. */
  ends: boolean;
  /** Its English in pieces, for a noun with at most a particle; null: said some other way. */
  simple: Simple | null;
  /** The phrase it leads on to. */
  to: number | null;
  /** After it the clause goes on: 開けて, 泣いても, 夏だから. */
  goesOn: boolean;
  /** The label of its own particle. */
  own: Tag | null;
  /** Two nouns with の already: a third stands on its own row. */
  pair: boolean;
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
const BEHIND = /^(?:from now on|without change|as is|as it is|far away|over|after the rain|depending on)$/;
const NUMBER = /^(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand)$/;
/** The noun after "my" or "of": 私の視線 is "my line of sight", not "my one's line of sight"; 未来の私 "me of future". */
const thingOf = (bits: readonly Bit[]): Bit[] => bits.map((b) => ({ ...b, text: b.text.replace(/\bone's /, '').replace(/^I$/, 'me').replace(/-$/, '') }));

/** 心の奥で in one: "deep inside the heart", 時計の針: "hand of clock". Two nouns at most: 瞳の奥の素直な心 is two rows. */
function joined(a: Phrase, b: Phrase): Phrase | null {
  if (a.pair || !a.simple || !b.simple || b.verb || a.ends || b.simple.object) return null;
  const owner = a.simple;
  const [mine, thing] = [owner.placed ? owner.core : thingOf(owner.core), thingOf(b.simple.core)];
  const whose = mine.map((bit) => bit.text).join(' ');
  const front = a.word.surface === 'うち' ? 'our' : /^(?:最後|最初)$/.test(a.word.surface) || whose !== 'end' && whose !== 'beginning' ? FRONT[whose] : undefined;
  const last = (bits: readonly Bit[]) => bits.map((bit) => bit.text).join(' ').split(' ');
  const place = owner.front && !owner.object ? null : ownedPlace(b.word.surface, b.particle, a.word.surface);
  let core: Bit[];
  // 雨の日 is "rainy day" already
  if (/^ような?/.test(b.said)) core = [...(b.said.length > 3 ? [{ text: thing.map((bit) => bit.text).join(' ').replace(/^like /, '') }] : []), { text: 'like', glue: true }, ...mine];
  else if (/^(?:こと|事)$/.test(b.said)) core = [{ text: 'about', glue: true }, { text: owner.object ?? whose }];
  else if (last(mine).length > 1 && last(mine).at(-1) === last(thing).at(-1)) core = mine;
  else if (place) core = [{ text: place, glue: true }, { text: owner.object ?? theThing(last(mine).join(' '), a.word.surface) }];
  // 最大級のこのチャンス: "this biggest chance"
  else if (owner.front && LIKE_ADJECTIVE.test(whose) && /^(?:this|that) /.test(thing[0].text)) core = [{ text: thing[0].text.replace(' ', ` ${whose} `) }, ...thing.slice(1)];
  else if (owner.front) core = [...mine, ...thing];
  else if (owner.placed) core = [...thing, ...mine];
  else if (whose === 'who') core = [{ text: b.simple.behind === 'too' ? "anyone's" : 'whose', glue: true }, ...thing];
  else if (front || NUMBER.test(whose)) core = [{ text: front ?? whose }, ...thing];
  else if (/^as (?:it )?is$/.test(whose) && /^(?:me|myself|you|yourself)$/.test(thing.map((bit) => bit.text).join(' '))) core = [...thing, { text: /^(?:me|myself)$/.test(thing[0].text) ? 'as I am' : 'as you are' }];
  else if (BEHIND.test(whose)) core = [...thing, ...mine];
  else if (S_OWNER.test(whose) || LATIN.test(a.word.surface)) core = [{ text: `${whose}${whose.endsWith('s') ? "'" : "'s"}` }, ...thing];
  else core = [...thing, { text: 'of', glue: true }, ...mine];
  const anyone = whose === 'who' && b.simple.behind === 'too';
  // 君のために: the に is part of it
  const forIt = /^(?:ため|為)/.test(b.said);
  const about = /^(?:こと|事)$/.test(b.said);
  const labels = about ? [tag('のこと', 'about'), ...b.block.tags] : forIt ? [tag(b.said, 'for', 'tame-ni')] : b.block.tags.map((t) => (anyone && t.text === 'も' ? tag('も', 'any', 'qword-mo') : t));
  const simple: Simple = { ...b.simple, before: place && b.simple.before !== 'from' ? null : b.simple.before, core, behind: anyone ? null : b.simple.behind, placed: !!place, owned: true };
  // 最高の夏だった: what the ending adds stands around the whole
  const own = saidSimply(b.simple).map((bit) => bit.text).join('|');
  const all = b.block.english.map((bit) => bit.text);
  const at = all.findIndex((_, n) => all.slice(n, n + own.split('|').length).join('|') === own);
  const [pre, post] = at < 0 ? [[], []] : [b.block.english.slice(0, at), b.block.english.slice(at + own.split('|').length)];
  return {
    ...b,
    described: b.described || b.word.surface === '自分',
    block: { ...b.block, parts: [...a.block.parts, ...b.block.parts], text: a.block.text + b.block.text, english: [...pre, ...saidSimply(simple), ...post], tags: [...(about ? a.block.tags.filter((t) => t.text !== 'の') : a.block.tags), ...labels] },
    said: a.block.text + b.said,
    simple,
    pair: !owner.front,
  };
}

/** Times, up to which one waits; anything else one goes to. */
const UNTIL = /[朝昼夜晩時日月年春夏秋冬頃今]|とき|ころ|いつ|まえ|永遠|最後|最初|終わり|世紀|瞬間|さいご/;
/** の with nothing after it that it could be "of". */
const ALONE_NO: Readonly<Record<string, string>> = { always: 'usual', stiff: 'stiff', aloneness: 'all alone', 'losing oneself': 'absorbed', longish: 'longish', 'a little': 'a little', 'around the world': 'all around the world', full: 'full of', truth: 'real', once: 'one-time', 'self-conceit': 'conceited', secret: 'secret', ideal: 'ideal', yearning: 'longed-for' };
/** 引き寄せ合う, 見え出す, 待ち続ける, 伝えきれず: a verb that only says how the one before it goes. */
const HELPS: Readonly<Record<string, readonly [says: string, gloss: (verb: string) => string]>> = {
  合う: ['each other', (v) => `${v} each other`],
  あう: ['each other', (v) => `${v} each other`],
  出す: ['begins', (v) => `begin to ${v}`],
  始める: ['begins', (v) => `begin to ${v}`],
  続ける: ['keeps on', (v) => `keep ${(englishForm(`to ${v}`, ['ている: is …ing / has …'], true) ?? v).replace(/^is /, '')}`],
  だす: ['begins', (v) => `begin to ${v}`],
  切る: ['completely', (v) => `${v} completely`],
  切れる: ['can … completely', (v) => `be able to ${v} completely`],
  きれる: ['can … completely', (v) => `be able to ${v} completely`],
  // 待ちきれない: "can't wait"
  きれない: ["can't … completely", (v) => (v === 'wait' ? 'be able to wait' : `be able to ${v} completely`)],
};
/** 引き寄せ + 合う in one: "draw each other". */
function helped(a: Phrase, b: Phrase): Phrase | null {
  const { word } = b;
  if (a.ends || a.particle || a.block.tags.length > 0 || b.said !== word.surface || a.said !== a.block.text || !a.word.gloss) return null;
  // ハート型の: "heart-shaped"
  if (word.gloss?.startsWith('-')) {
    const text = a.block.english.map((bit) => bit.text).join(' ') + firstGloss(word.gloss);
    return { ...b, block: { ...b.block, parts: [...a.block.parts, ...b.block.parts], text: a.block.text + b.block.text, english: [{ text }] }, said: a.block.text + b.said, simple: null };
  }
  const helper = Object.hasOwn(HELPS, word.surface) ? word.surface : (word.base ?? []).map((p) => p.text).join('');
  if (!word.gloss?.includes('...') || !Object.hasOwn(HELPS, helper) || !/[いきぎしじちにひびみりえけげせぜてでねへべめれ]$/.test(a.said)) return null;
  const [says, glossed] = HELPS[helper];
  const verb = firstGloss(CORE[(a.word.base ?? []).map((p) => p.text).join('')] ?? a.word.gloss).replace(/^to /, '');
  const form = helper === 'きれない' ? ['Negative', ...stepsOf(word.form)].join(' · ') : word.form;
  const english = formed(inForm(`to ${glossed(verb)}`, form, false, b.block.text !== word.surface), verb);
  // Its own endings around it: "because", "right?"
  const around = b.block.english.filter((bit) => bit.glue && (Object.values(AROUND).includes(bit.text) || bit.text === 'right?'));
  const parts: BlockPart[] = [...a.block.parts, ...b.block.parts.map((part) => ({ ...part, glue: true as const }))];
  return {
    ...b,
    block: { ...b.block, parts, text: a.block.text + b.block.text, english: [...around.filter((bit) => bit.text !== 'right?'), ...english, ...around.filter((bit) => bit.text === 'right?')], tags: [tag((word.base ?? []).map((p) => p.text).join('') || word.surface, says), ...b.block.tags] },
    said: a.block.text + b.said,
  };
}

const SAYS_NOT = /^(?:not|none|don't|is not|was not)$/;

/**
 * The verb phrase `n` belongs to: the next one of its clause. A topic (は) never belongs to a verb that describes a noun, and
 * 決して goes on to the verb with the "not".
 */
function verbOf(phrases: readonly Phrase[], n: number): number | null {
  const topic = phrases[n].particle === 'は';
  if (NOT_WITH.test(phrases[n].word.gloss ?? '')) {
    const to = phrases.findIndex((p, k) => k > n && p.verb && (p.block.tags.some((t) => SAYS_NOT.test(t.says)) || THERE[p.word.surface] === "isn't there"));
    if (to > 0 && !phrases.slice(n, to).some((p) => p.ends)) return to;
  }
  for (let k = n; k < phrases.length; k++) {
    if (k > n && phrases[k].verb && !(topic && phrases[k].describes)) return k;
    if (phrases[k].ends) return null;
  }
  return null;
}

/** Each phrase told which one it leads on to, and its particle what it says there. */
function link(phrases: readonly Phrase[]): void {
  phrases.forEach((phrase, n) => {
    const next = phrases[n + 1];
    if (next && (phrase.owns || (phrase.describes && !next.verb))) {
      phrase.to = n + 1;
      return;
    }
    if (!phrase.particle || phrase.verb || !TO_VERB.has(phrase.particle)) {
      // は, an adverb, a clause that goes on
      phrase.to = (phrase.goesOn && !phrase.describes) || (!phrase.verb && (phrase.particle !== null || phrase.word.adverb)) ? verbOf(phrases, n) : null;
      return;
    }
    const at = verbOf(phrases, n);
    const goes = at === null ? undefined : notThere(phrases[at].word);
    const base = goes ? (goes.phrase?.base ?? goes.base ?? []).map((p) => p.text).join('') || goes.surface : null;
    const what = phrase.block.text.endsWith('とは');
    const { simple } = phrase;
    const says =
      simple && (!what || (base && /^(?:違う|思う|言う|思える|言える)$/.test(base)))
        ? particleSays({
            particle: phrase.particle,
            noun: phrase.word.surface,
            owned: simple.owned,
            described: phrase.described,
            pointed: phrase.pointed,
            adverb: !!phrase.word.adverb || /^(..+)\1$/.test(phrase.word.surface) || /ly$/.test(firstGloss(phrase.word.gloss ?? '')),
            also: simple.behind === 'too',
            verb: base,
            passive: stepsOf(goes?.form).some((s) => /passive/i.test(s)),
            next: next && !phrase.ends && at !== n + 1 ? next.word.surface : null,
          })
        : null;
    let and = false;
    if (says && simple) {
      // The translation has the same word, or another for the same place: "in the night sky".
      const [told, ruled] = [simple.before?.split(' ')[0] ?? '', says.word.split(' ')[0]];
      const word = told !== '' && (told === ruled || (says.open && ruled !== '' && /^(?:in|on|into)$/.test(told))) ? simple.before : says.word || null;
      const [first] = simple.core;
      const bare = says.tells === 'says where' && !!word && /^(?:in|on|at)$/.test(word) && !first.glue && !/^(?:the|such|this|that|each|every|my|your|our|someone|anyone|whose|eternity)\b|^[A-Z]|'s$/.test(first.text);
      const before = bare ? `${word} the` : word;
      and = before === 'and';
      const core = says.instead && !simple.placed ? [{ text: says.instead, ...(says.word ? null : { glue: true as const }) }] : simple.core;
      phrase.block.english = saidSimply({ ...simple, before: and || (simple.placed && !says.word) || (before === 'to' && core[0].text === 'forward') ? null : before, core, behind: and ? 'and' : says.instead === 'anyone' ? null : simple.behind });
      const label = and ? 'and' : says.tells ? tellsLabel(says.tells) : says.word;
      if (phrase.own && label) phrase.own.says = label;
    }
    if (what && simple && !says) {
      // 君とはこれで: "with you"; 恋とは: what it is
      const who = Object.values(PRONOUNS).some(([, object]) => object === simple.core[0].text) || Object.hasOwn(PRONOUNS, simple.core[0].text);
      phrase.block.english = saidSimply({ ...simple, before: who ? 'with' : null });
      if (!who) phrase.block.tags = [tag('とは', 'what it is')];
      else if (phrase.own) phrase.own.says = 'with';
    }
    // 楽になれる: "comfortable"
    if (says?.tells === 'what it becomes' && simple?.core.length === 1 && Object.hasOwn(STATE_AS, simple.core[0].text)) phrase.block.english = [{ text: STATE_AS[simple.core[0].text] }];
    phrase.to = and ? n + 1 : at;
    // Where nothing decides between "to / at", the word the English has.
    const { own, particle } = phrase;
    const said = phrase.block.english.find((bit) => bit.glue && BEFORE[particle]?.includes(bit.text.split(' ')[0]));
    if (own?.says.includes(' / ') && said) own.says = said.text.split(' ')[0];
  });
}
/** 冷えた時は, かかったせい: after a verb these say how the two halves of the line hang together, as one English word does. */
const TIES: Readonly<Record<string, readonly [english: string, patternId: string | null]>> = {
  ため: ['in order to', 'tame-ni'], ために: ['in order to', 'tame-ni'], 為に: ['in order to', 'tame-ni'],
  時: ['when', 'toki'], とき: ['when', 'toki'], せい: ['because', null], おかげ: ['thanks to that', null], こと: ['the fact', null], 事: ['the fact', null] };
/** 聞くこと, 言うこと, 意味のない事: the thing, not that it is so. */
const TELLS_THING = /^(?:聞く|見る|言う|話す|語る|する|やる|思う|想う|考える|感じる|できる|出来る|ある|ない|無い|違う)$/;
/** What the phrase's verb is and its form: of the whole for a set phrase. */
const verbHere = ({ word }: Phrase): { gloss: string; form: string | undefined } => (word.phrase ? phraseHere(word.phrase) : { gloss: word.gloss ?? '', form: word.form });
/** 決めていい "may", しなくていい "don't have to": one ending, though it is two words. */
function mayDo(a: Phrase, b: Phrase): Phrase | null {
  const steps = stepsOf(verbHere(a).form);
  if (a.ends || !a.verb || !/^(?:いい|良い)$/.test(b.said) || b.word.form || a.block.tags.at(-1)?.text !== 'て' || steps.at(-1) !== 'て-form' || a.block.text !== a.said) return null;
  const not = steps.at(-2) === 'Negative';
  const can = not && steps.some((s) => s.startsWith('Potential'));
  const own = a.block.english.filter((bit) => bit.text !== 'and' && (!not || can || bit.text !== "don't"));
  if (own.some((bit) => /^(?:is|isn't)$/.test(bit.text))) return null;
  const says = can ? "it's fine if" : not ? "don't have to" : 'may';
  const parts: BlockPart[] = [...a.block.parts, ...b.block.parts.map((part) => ({ ...part, glue: true as const }))];
  const around = b.block.english.filter((bit) => bit.glue && (bit.text === 'because' || bit.text === 'but'));
  const label = tag(not ? 'なくていい' : 'ていい', can ? 'fine without' : not ? "don't have to" : 'may', not ? 'nakute-mo-ii' : 'temo-ii');
  return { ...b, word: a.word, verb: true, describes: false, block: { ...b.block, parts, text: a.block.text + b.block.text, english: [...around, { text: says, glue: true }, ...own], tags: [...a.block.tags.slice(0, not ? -2 : -1), label, ...b.block.tags] }, said: a.said + b.said };
}
/** 喜びしかない "nothing but joy", 行くしかない "no choice but to go". */
function nothingBut(a: Phrase, b: Phrase): Phrase | null {
  if (a.ends || b.said !== 'しかない' || a.block.text !== a.said) return null;
  const says = a.verb ? 'no choice but to' : 'nothing but';
  const parts: BlockPart[] = [...a.block.parts, ...b.block.parts.map((part) => ({ ...part, glue: true as const }))];
  return { ...b, word: a.word, verb: true, describes: false, block: { ...b.block, parts, text: a.block.text + b.block.text, english: [{ text: says, glue: true }, ...a.block.english], tags: [tag('しかない', says), ...b.block.tags] }, said: a.said + b.said };
}
/** 言おうとすれば: "if I try to say". */
function triesTo(a: Phrase, b: Phrase): Phrase | null {
  if (a.ends || !stepsOf(verbHere(a).form).at(-1)?.startsWith("Let's") || !b.said.startsWith('と') || !b.word.gloss?.startsWith('to try to')) return null;
  const verb = firstGloss(verbHere(a).gloss).replace(/^to /, '');
  const parts: BlockPart[] = [...a.block.parts, ...b.block.parts.map((part) => ({ ...part, glue: true as const }))];
  return { ...b, block: { ...b.block, parts, text: a.block.text + b.block.text, english: formed(inForm(`to try to ${verb}`, b.word.form, false, false), verb), tags: [tag('〜ようとする', 'try to'), ...b.block.tags] }, said: a.said + b.said };
}
/** 忘れてはないよ: "haven't forgotten". */
function notDoneYet(a: Phrase, b: Phrase): Phrase | null {
  if (a.ends || a.block.text !== `${a.said}は` || stepsOf(verbHere(a).form).at(-1) !== 'て-form' || b.word.surface !== 'ない') return null;
  const parts: BlockPart[] = [...a.block.parts, ...b.block.parts.map((part) => ({ ...part, glue: true as const }))];
  return { ...b, word: a.word, block: { ...b.block, parts, text: a.block.text + b.block.text, english: formed(inForm(verbHere(a).gloss, 'Negative · Past', false, false), firstGloss(verbHere(a).gloss)), tags: [tag('てはない', 'not'), ...b.block.tags] }, said: a.said + b.said };
}
/** お互いのためだと: joined though more follows ため. */
function forSake(a: Phrase, b: Phrase): Phrase | null {
  if (!a.owns || !a.simple || !/^(?:ため|為)$/.test(b.said)) return null;
  const whom = a.simple.object ?? a.simple.core.map((bit) => bit.text).join(' ');
  return { ...b, block: { ...b.block, parts: [...a.block.parts, ...b.block.parts], text: a.block.text + b.block.text, english: [{ text: 'for', glue: true }, { text: whom }], tags: [...a.block.tags, tag(b.said, 'for', 'tame-ni'), ...b.block.tags] }, said: a.block.text + b.said };
}
function tied(phrases: readonly Phrase[]): void {
  phrases.forEach((phrase, n) => {
    const tie = Object.hasOwn(TIES, phrase.said) ? TIES[phrase.said] : undefined;
    if (!tie || !(phrase.simple || /の$/.test(phrase.block.text)) || !phrases[n - 1]?.describes) return;
    const also = phrase.simple?.behind;
    const fact = tie[0] === 'the fact';
    const next = phrases[n + 1]?.word;
    // 認めることできた: "doing so"; 見たことのない: "the experience"; ぶつかることもある: "times"; やりたいこと: "thing"; 傷つくことに: "the fact"
    const done = phrases[n - 1];
    const can = (phrase.particle === null || phrase.particle === 'が' || phrase.particle === 'も') && /^(?:でき|出来)/.test(next?.surface ?? '');
    const there = /^(?:ある|あった|ない|無い|なかった)$/.test(next?.surface ?? '');
    const what = !fact ? tie[0] : can ? 'doing so' : /past$/.test(done.block.tags.at(-1)?.says ?? '') && there ? 'the experience' : phrase.particle === 'も' && there ? 'times' : done.block.tags.some((t) => /^(?:want to|can)$/.test(t.says)) || TELLS_THING.test((done.word.base ?? []).map((p) => p.text).join('') || done.word.surface) ? 'thing' : tie[0];
    phrase.block.english = [{ text: what, glue: true }, ...(also ? [{ text: also, glue: true as const }] : [])];
    phrase.block.parts = phrase.block.parts.map((part) => ({ ...part, glue: true }));
    phrase.block.tags = [fact ? tag(phrase.said, what === 'thing' ? 'thing' : 'makes a noun', can ? 'koto-ga-dekiru' : null) : tag(phrase.said, tie[0], tie[1]), ...phrase.block.tags];
  });
}

/** Forms after which the clause goes on to another verb. */
const GOES_ON = /^(?:て-form|ます-stem|に: adverb|Adverb|で: … and|くって|ても|たって|ば:|たら|ながら|ず|たり|ちゃ:)/;
const lastOf = (piece: SongPiece | undefined): string => stepsOf(piece?.form).at(-1) ?? '';
const ALONE = /^(?:に|で|と|では|には|を|が|の|は|も|じゃ|って|よ)$/;

/** 決して, whose dictionary entry has the "not" in brackets. */
const NOT_WITH = /^\(not\) /;
/** Does a verb follow before the clause ends? */
function goesOnToVerb(pieces: readonly SongPiece[], from: number): boolean {
  for (let k = from; k < pieces.length; k++) {
    if (pieces[k].kind === 'punct') return false;
    if (pieces[k].kind === 'word' && pieces[k].predicate && (pieces[k].gloss ?? '').startsWith('to ')) return true;
  }
  return false;
}
/** 甘いこの旋律: "this sweet melody"; この想い "these feelings". */
function inOrder(leading: string[], noun: string): string[] {
  const at = leading.findIndex((w) => /^(?:this|that)$/.test(w));
  if (at < 0) return leading;
  const many = /^(?:(?:the|one's) )?(?:feelings|clothes|memories|days|eyes)\b/.test(noun);
  const which = many ? (leading[at] === 'this' ? 'these' : 'those') : leading[at];
  return [which, ...leading.filter((_, n) => n !== at)];
}
/** 瞳の奥の: one label for the two の. */
const once = (tags: readonly Tag[]): Tag[] => tags.filter((g, n) => tags.findIndex((other) => other.text === g.text && other.says === g.says) === n);

/** The line's phrases in order, each once. `translation` is the line's English. */
export function lineBreakdown(sung: readonly SongPiece[], translation: string | null = null): LineBlock[] {
  const pieces = wholeWords(sung.map(asHere));
  const phrases: Phrase[] = [];
  const matters = noMatter(pieces);
  const closers = new Map([...matters.values()].map((m) => [m.to, m]));
  let i = 0;
  while (i < pieces.length) {
    const start = i;
    // English, marks, and sung sounds the dictionary does not have.
    // リンリンリン: a sound, whatever リン means alone.
    const sound = /^[ァ-ヺー]+$/.test(pieces[i].surface) && [pieces[i - 1], pieces[i + 1]].some((p) => p?.surface === pieces[i].surface);
    let foreign = LATIN.test(pieces[i].surface) && pieces[i + 1]?.kind === 'grammar';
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
    while (!pieces[i].phrase && !pieces[i + 1]?.phrase && !(/^(?:いい|良い|よい)$/.test(pieces[i].surface) && /^(?:ば|たら|ても|て-form)/.test(lastOf(pieces[i - 1]))) && (leads(pieces[i], pieces[i + 1]) || (/^[こそあど](?:の|んな)$/.test(pieces[i].surface) && !!pieces[i + 1]?.predicate && leads(pieces[i + 1], pieces[i + 2])))) i++;
    const lead = pieces.slice(start, i);
    // ぎこちないescortも: the English word is the noun
    foreign = LATIN.test(pieces[i].surface);
    const owner: Bit[] = mine ? [{ text: PRONOUNS[firstGloss(pieces[start].gloss ?? '')][0], glue: true }] : [];
    let head = notThere(notDone(pieces, i));
    const phrase = head.phrase && i + head.phrase.size <= pieces.length ? head.phrase : undefined;
    const words = pieces.slice(i, i + (phrase?.size ?? 1));
    i += words.length;
    const none = !phrase && head.kind === 'word' && !head.form && head.surface !== 'ない' && isNone(pieces[i]) && !firstGloss(head.gloss ?? '').startsWith('to ');
    if (none) i++;
    if (head.kind !== 'unknown' || foreign) while (i < pieces.length && pieces[i].kind !== 'punct' && isEnding(pieces[i])) i++;
    const after = head.kind === 'grammar' ? pieces.slice(start, i) : pieces.slice(start + lead.length + words.length, i);
    // After English or a mark ("Love" と) a particle has nothing here to say something about.
    if (head.kind === 'grammar' && after.length === 1 && ALONE.test(head.surface)) continue;
    // 途切れないように ように: sung again
    if (head.kind === 'grammar' && phrases.at(-1)?.block.text.endsWith(head.surface) && phrases.at(-1)?.block.text !== head.surface) continue;
    const last = words[words.length - 1];
    const lastStep = lastOf(last);
    const later = goesOnToVerb(pieces, i);
    // 諦めないで進む "without giving up", 見ないで "don't look"
    const dont = after[0]?.surface === 'で' && lastStep === 'Negative';
    // 教えてよ: nothing follows, so it asks for it
    const lets = lastStep === 'て-form' && !later && after.length === 0 && /^Causative/.test(stepsOf(last.form)[0] ?? '');
    const asksFor = lets || (lastStep === 'て-form' && !later && /^よ?ね?$/.test(after[0]?.surface ?? '-'));
    if (dont && later && !phrase) head = { ...head, form: head.form?.replace(/Negative$/, 'ずに: without …ing') };
    // 電話: a noun, though 電話する is a verb.
    // 切なさ, 強さ: nouns made of adjectives
    const ness = /さ$/.test(head.surface) && /い$/.test((head.base ?? []).map((p) => p.text).join(''));
    const verb = !!phrase || (!!head.predicate && !ness && (!!head.form || firstGloss(head.gloss ?? '').startsWith('to ') || (/い$/.test(head.surface) && !DEED.test(head.surface))));
    const noun = foreign || (head.kind === 'word' && !verb && !none);

    // A noun's own particle is said in the English; everything else after a word gets a row.
    const own = noun ? after.find((p) => (p.kind === 'grammar' && !isNa(p)) || p.surface === 'よりも' || SAE.test(p.surface)) : undefined;
    const particle = own && own === after[0] && own.patterns?.[0] !== 'n-desu' && !own.gloss?.startsWith('explanation') ? own.surface : null;
    // には, でも, からの: the first says how the noun belongs, も adds "too".
    const base = particle && particle.length > 1 && /[はも]$/.test(particle) && BEFORE[particle.slice(0, -1)] ? particle.slice(0, -1) : particle;
    const next = pieces[i];
    /** 君の帰る場所: before a verb that describes a noun, の is が. */
    const subject = base === 'の' && after.length === 1 && !!next?.predicate && !!next.patterns?.includes('noun-modification') && (!!next.form || firstGloss(next.gloss ?? '').startsWith('to ')) || (base === 'の' && after.length === 1 && THERE[next?.surface ?? ''] !== undefined && (next?.surface !== 'ある' || pieces[i + 1]?.kind === 'word'));
    // 炭酸の抜けた, 心地の良い: nothing has to follow the verb
    const does = subject || (base === 'の' && after.length === 1 && !!next && (/^(?:良い|よい)$/.test(next.surface) || (!!next.predicate && firstGloss(next.gloss ?? '').startsWith('to ') && (/(?:Past|Negative)$/.test(next.form ?? '') || !!pieces[i + 1]?.gloss?.includes('...')))));
    let english: Bit[] = [];
    let simple: Simple | null = null;
    const simply = (bits: Bit[], front: boolean, object: string | null): Simple => ({ before: null, core: bits, behind: null, front, object, placed: false, owned: mine });
    if (phrase) {
      const here = phraseHere(phrase);
      english = formed(here.gloss === 'time passes' && EVEN_IF(last) ? 'even if … time passes' : inForm(here.gloss, here.form, false, after.length > 0), firstGloss(here.gloss));
    }
    else if (foreign || (head.kind === 'word' && head.gloss)) {
      const counted = /^counter for (.+)/.exec(head.gloss ?? '');
      const number = /^[\d０-９]+$/.exec(pieces[start - 1]?.surface ?? '');
      const seconds = number && head.surface === '秒' ? `${number[0]} second${number[0] === '1' ? '' : 's'}` : null;
      const when_ = /^(?:頃|ころ)$/.test(head.surface) && pieces[start - 1]?.predicate ? 'the time when' : null;
      const meaning = seconds ?? when_ ?? (head.form ? undefined : WITH[head.surface + (after[0]?.surface ?? '')]) ?? (foreign ? head.surface : counted && number ? `${number[0]} ${counted[1].split(';')[0]}` : head.gloss?.startsWith('counter for occurrences') ? 'times' : inForm(doesWhat(head) ?? CORE[(head.base ?? []).map((p) => p.text).join('') || head.surface] ?? head.gloss ?? '', head.form, isDoneNoun(head), after.length > 0));
      const pronoun = noun ? PRONOUNS[meaning] : undefined;
      const leading = inOrder(lead.slice(mine ? 2 : 0).filter((p) => !HONORIFIC(p)).map((p) => firstGloss(p.gloss ?? '').replace(/^to like$/, 'favourite').replace(/^to love$/, 'beloved').replace(/^like th(?:is|at)$/, 'such')), meaning);
      const words_ = WHOLE[[...lead, head].map((p) => p.surface).join('')] ?? [...leading, leading.length > 0 || mine ? meaning.replace(/^(?:the|one's) /, '').replace(/^(?:my|your)self$/, 'self') : meaning].join(' ');
      const like = noun && after.some((p) => p.patterns?.some((id) => LIKE.has(id)));
      const there = THERE[head.surface];
      const wasThere = THERE[(head.base ?? []).map((p) => p.text).join('')];
      const asks = [...matters.keys()].find((from) => from >= start && from < start + lead.length + words.length);
      const evenHere = noun && base === 'で' && particle === 'でも' && !offers(pieces, pieces.indexOf(own as SongPiece));
      const nobody = noun && after[0]?.surface === 'も' ? ANY[head.surface] : undefined;
      if (nobody) {
        english = [{ text: nobody }];
      } else if (asks !== undefined) {
        // どんな私でも: "no matter what kind of me"; どこに of どこにいても: "no matter where"
        const rest = pieces[asks] === head ? [] : [...leading.slice(lead.indexOf(pieces[asks]) + 1), pronoun ? `kind of ${pronoun[1]}` : meaning];
        english = [{ text: matters.get(asks)?.meaning ?? '', glue: true }, ...(rest.length > 0 ? [{ text: rest.join(' ') }] : [])];
      } else if (evenHere) {
        // 会えない時でも: "even when"
        const place = particleEnglish('で', meaning, translation);
        const when = lead.length === 0 && /^(?:時|とき)$/.test(head.surface);
        english = [{ text: place && !when ? `even ${place}` : 'even', glue: true }, ...owner, { text: when ? 'when' : pronoun ? [...leading, pronoun[1]].join(' ') : words_ }];
      } else if (noun && particle === 'でも') {
        english = [...owner, { text: words_ }, { text: 'or something', glue: true }];
      } else if (there && !head.form) english = [{ text: there }];
      // 君がいない: "isn't there"; not 君といない or ここにいない
      else if (!phrase && ((head.base ?? []).map((p) => p.text).join('') || head.surface) === 'いる' && /^(?:が|も|は)$/.test(phrases.at(-1)?.particle ?? '') && /^(?:be|is|isn't|was|wasn't)(?: for me)?(?: and …)?$/.test(meaning)) english = formed(meaning.replace(/^be$/, 'is').replace(/^\S+/, '$& there'), 'be');
      else if (wasThere && !phrase && /^(?:is|isn't|was|wasn't|be)$/.test(meaning.replace(/ and …$/, ''))) english = formed(meaning.replace(/^\S+/, '$& there'), 'be');
      else if (particle === 'の' && LIKE_ADJECTIVE.test(meaning) && !like && after.length === 1) {
        english = [{ text: words_ }];
        simple = simply(english, true, null);
      } else if (base === 'の' && pronoun && !like && !does && after.length === 1) {
        english = [{ text: pronoun[0], glue: true }];
        simple = simply(english, true, pronoun[1]);
      } else if (like || (noun && after.some((p) => p.surface === 'まま'))) english = [{ text: like ? (after.some((p) => p.patterns?.includes('rashii')) ? 'true to' : 'like') : 'just as', glue: true }, ...owner, { text: pronoun ? pronoun[1] : words_ }];
      else {
        const more = /^より/.test(base ?? '') && /^(?:誰|だれ|何|なに)$/.test(head.surface);
        const before = more ? 'more than' : base && !does ? particleEnglish(base, meaning, translation, !UNTIL.test(head.surface)) : null;
        const behind = base && !closers.has(start + lead.length + words.length) ? (head.surface === 'こんなに' ? undefined : AFTER[base] ?? (after.slice(0, 2).some((p) => p.surface.endsWith('も') && p.surface !== 'でも' && p.kind === 'grammar') ? 'too' : undefined)) : undefined;
        // さえも: "even" has said it
        const text = pronoun && particle && !does && !['は', 'が', 'も'].includes(particle) ? [...leading, pronoun[1]].join(' ') : words_;
        // 君の前で: "in front of you"; その前に: "before that"
        const from = mine && lead.length === 2 ? PRONOUNS[firstGloss(pieces[start].gloss ?? '')][1] : lead.length === 1 ? { この: 'this', その: 'that', あの: 'that' }[lead[0].surface] : undefined;
        const place = from ? ownedPlace(head.surface, base, mine ? pieces[start].surface : '時') : null;
        const plain: Simple = {
          ...simply(place && from ? [{ text: place, glue: true }, { text: from }] : [...owner, ...formed(text, leading.length > 0 ? text : firstGloss(head.gloss ?? ''))], false, null),
          before: place && before !== 'from' ? null : before,
          behind: behind ?? null,
          placed: !!place,
          owned: !!place || mine,
        };
        english = saidSimply(plain);
        if (noun && !does && after.length <= 1) simple = plain;
      }
    }

    // ドキドキは不安に: with nothing after it, what it turns into
    const turns = lastStep.startsWith('に: adverb') && !later && Object.hasOwn(STATE_AS, firstGloss(head.gloss ?? '')) && phrases[phrases.length - 1]?.particle === 'は';
    if (turns) english = [{ text: STATE_AS[firstGloss(head.gloss ?? '')] }];
    // 何をしていても: "no matter what" has said the "even if"
    if (closers.has(i - after.length - 1) && EVEN_IF(last)) english = english.filter((b) => b.text !== 'even if').map((b) => (b.glue ? b : { ...b, text: b.text.replace(/^(?:even if )?… /, '') }));
    const when = after.some((p) => p.surface === 'と' && p.patterns?.includes('to-conditional'));
    if (when && english.length > 0) english = [{ text: lastStep === 'Negative' ? 'if' : 'when', glue: true }, ...english];
    const how = noun ? null : manner(after, head.form);
    if (how && english.length > 0) english = [{ text: how, glue: true }, ...english];
    // 泣いてばかり "do nothing but cry", 会ったばかり "just met"
    const all = verb && after.some((p) => p.surface === 'ばかり') ? (lastStep === 'Past' ? 'just' : 'do nothing but') : null;
    if (all && english.length > 0) english = [{ text: all, glue: true }, ...english];
    // 考えるより, なるまで, 溢れるほど: after a verb
    const than = verb ? after.find((p) => Object.hasOwn(AFTER_VERB, p.surface)) : undefined;
    if (than && english.length > 0) english = [{ text: than.surface === 'ほど' && MORE.test((phrase?.base ?? head.base ?? []).map((p) => p.text).join('') || head.surface) ? 'the more' : than.surface === 'まで' && lastStep.startsWith('Adverb') ? 'all the way' : AFTER_VERB[than.surface], glue: true }, ...english];
    // 味方だよ, 私なのに: "it is"
    const is = noun ? after.find((p, n) => p.surface === 'だ' || p.surface === 'です' || p.surface === 'だった' || p.surface === 'だから' || /^な(?:んだ|のだ)$/.test(p.surface) || (isNa(p) && /^(?:のに|んだ|の)$/.test(after[n + 1]?.surface ?? ''))) : undefined;
    if (is && english.length > 0 && !after.some((p) => /^(?:はず|ばかり)$/.test(p.surface)) && ![...lead, head].some((p) => Object.hasOwn(NO_MATTER, p.surface))) english = [{ text: is.surface === 'だった' ? 'it was' : 'it is', glue: true }, ...english.map((b) => (b.text === 'I' ? { ...b, text: 'me' } : b))];
    const around = after.some((p) => p.surface.startsWith('かも')) ? 'might' : after[0]?.surface === 'から' && lastStep === 'て-form' ? 'after' : asksFor && !lets ? 'please' : null;
    if (around && english.length > 0) english = [{ text: around, glue: true }, ...english];
    // 聴かせて: "let me hear"
    if (lets) english = english.filter((b) => b.text !== 'and').map((b) => (b.text === 'make someone' ? { ...b, text: 'let me' } : b));
    if (dont) english = english.map((b) => (b.glue && b.text === "isn't" ? { ...b, text: "don't be" } : b));
    // クセがあるじゃない, 見え出したじゃない: after a verb it asks to agree, and says no "not".
    const agrees = after.findIndex((p) => NOT_SO.test(p.surface) && !WAS_NOT.test(p.surface));
    const asked = agrees >= 0 && !after[agrees].surface.includes('なく') && ((p: SongPiece) => p.kind === 'word' && !!p.predicate && (p.gloss ?? '').startsWith('to '))(agrees === 0 ? last : after[agrees - 1]);
    if (asked && english.length > 0) english = [...english, { text: 'right?', glue: true }];
    const no = asked ? null : after.some((p) => WAS_NOT.test(p.surface)) ? "wasn't" : after.some((p) => NOT_SO.test(p.surface)) ? 'not' : null;
    if (no && english.length > 0) english = [{ text: no, glue: true }, ...english, ...(after.some((p) => /^(?:じゃ|では)なくて$/.test(p.surface)) ? [{ text: 'and', glue: true as const }] : [])];
    if (none && english.length > 0) english = [{ text: head.predicate && !/\btime$/.test(firstGloss(head.gloss ?? '')) ? 'not' : 'no', glue: true }, ...english, ...(lastOf(after[0]) === 'て-form' ? [{ text: 'and', glue: true as const }] : [])];
    // 美しさだけじゃない: "not only beauty"
    if (after.some((p) => p.surface.startsWith('だけ')) && english.length > 0 && !english.some((b) => b.text === 'only')) english = [...(no ? english.slice(0, 1) : []), { text: verb && !/^(?:ます-stem|さ:)/.test(stepsOf(head.form).at(-1) ?? '') ? 'just' : 'only', glue: true }, ...english.slice(no ? 1 : 0)];
    // 雨にだって
    if (after.findIndex((p) => p.surface === EVEN) > 0 && !english.some((b) => b.text.startsWith('even'))) english = [{ text: 'even', glue: true }, ...english];
    // Lineだけでも: "even only Line"
    if (after.some((p, n) => p.surface === 'でも' && after[n - 1]?.surface === 'だけ')) english = [{ text: 'even', glue: true }, ...english];
    // 一つずつ: "one by one"
    if (after[0]?.surface === 'ずつ') english = [{ text: words[0].surface === 'ちょっと' ? 'little' : english[0].text }, { text: 'by', glue: true }, { text: words[0].surface === 'ちょっと' ? 'little' : english[0].text }];
    const ending = around ? undefined : after.find((p) => AROUND[p.surface] && (p !== own || /^(?:なら|だから|のに)$/.test(p.surface)));
    if (ending && english.length > 0) english = [{ text: AROUND[ending.surface], glue: true }, ...english];
    const end = after.find((p) => Object.hasOwn(AT_END, p.surface));
    if (end && english.length > 0 && !english.some((b) => b.text === 'like')) english = [...english, { text: AT_END[end.surface], glue: true }];
    // A particle that stands alone.
    if (head.kind === 'grammar') {
      const says = head.surface === 'でも' ? (pieces[i]?.surface === 'いい' ? 'even if' : 'but') : head.surface === EVEN ? 'after all' : head.surface === 'ね' ? 'you know' : (head.gloss?.split(' / ')[0].replace(/ \([^)]*\)$/, '') ?? '');
      english = says ? [{ text: says, glue: true }] : [];
    }

    const tags = lead.flatMap((p) => (p.kind === 'grammar' ? afterTags(p, { before: undefined, noun: true, manner: null, matter: null, offers: false, goesOn: false }) : []));
    let ownTag: Tag | null = null;
    if (head.kind !== 'grammar') {
      const matter = closers.get(i - after.length - 1)?.meaning;
      // 決して: "never", with the "not" that has to come
      if (NOT_WITH.test(head.gloss ?? '')) tags.push(tag('… ない', 'with not', 'nai-ta'));
      const ending = formTags(phrase ? phraseHere(phrase).form : last.form).map((g) => (matter && g.patternId === 'temo' ? { ...g, says: matter } : asksFor && g.text === 'て' ? tag('て', 'please', 'te-kudasai') : turns ? tag('に', 'becomes', 'ni-target') : g));
      // 泣いてばかり, 出会ってから: the て is part of what follows
      if (last.kind === 'word') tags.push(...ending.filter((g) => g.text !== 'て' || !/^(?:ばかり|から)$/.test(after[0]?.surface ?? '')));
      if (none) tags.push(tag('ない', 'none', 'nai-ta'), ...formTags(after[0]?.form));
      after.forEach((piece, n) => {
        const at = i - after.length + n;
        // みたいに, ままで, だけで: the word before it has said it
        if ((n > 0 && /^[にで]$/.test(piece.surface)) || (none && n === 0)) return;
        const found = afterTags(piece, { before: n > 0 ? after[n - 1] : last, noun: noun && n === 0, manner: manner([piece], head.form), matter: closers.get(at)?.meaning ?? null, offers: offers(pieces, at), goesOn: later, does, next: after[n + 1]?.surface, ends: n === after.length - 1 && (!pieces[i] || pieces[i].kind === 'punct') });
        if (asked && NOT_SO.test(piece.surface)) found.splice(0, 1, tag(piece.surface, 'right?', 'janai'));
        if (piece === own) ownTag = found[0] ?? null;
        tags.push(...found);
      });
    }

    const parts: BlockPart[] = [...lead.flatMap((p) => partsOf(p).map((part): BlockPart => (p.kind === 'grammar' ? { ...part, glue: true } : part))), ...(head.kind === 'grammar' ? [] : words.flatMap((p) => (p === last ? endingParts(p) : partsOf(p))))];
    parts.push(...after.flatMap(partsOf).map((p) => ({ ...p, glue: true as const })));
    const text = pieces.slice(start, i).map((p) => p.surface).join('');
    phrases.push({
      block: { parts, text, english, tags, to: null },
      to: null,
      goesOn: after.some((p) => /^(?:から|ので|けど|のに|なら|し)$/.test(p.surface)) || GOES_ON.test(stepsOf(last.form).at(-1) ?? ''),
      word: head,
      said: [...lead, ...words].map((p) => p.surface).join(''),
      particle: does ? 'が' : base,
      // 素晴らしい恋しよう: no verb of its own.
      verb: verb && !(head.surface.endsWith('い') && !THERE[head.surface] && !head.form && !phrase && after.length === 0 && next?.kind === 'word') && !stepsOf(head.form).at(-1)?.startsWith('Adverb'),
      describes: verb && after.length === 0 && next?.kind === 'word' && !next.adverb && (!!last.patterns?.includes('noun-modification') || (THERE[last.surface] !== undefined && pieces[start - 1]?.surface === 'の')),
      owns: noun && !does && after[after.length - 1]?.surface === 'の' && !after[after.length - 1].patterns?.includes('n-desu') && !!next && next.kind !== 'punct' && hasJapanese(next.surface),
      ends: after.some((p) => /^(?:って|よ|ね|わ|ぞ|か|かな)$/.test(p.surface)),
      simple,
      own: ownTag,
      pair: false,
      pointed: lead.some((p) => /^[こそあど]/.test(p.surface)),
      described: lead.length > 0 && !mine,
    });
  }
  for (let n = 0; n + 1 < phrases.length; ) {
    const one = phrases[n].owns ? (joined(phrases[n], phrases[n + 1]) ?? forSake(phrases[n], phrases[n + 1])) : null;
    if (one) phrases.splice(n, 2, one);
    else n++;
  }
  for (let n = 0; n + 1 < phrases.length; ) {
    const [a, b] = [phrases[n], phrases[n + 1]];
    const one = helped(a, b) ?? mayDo(a, b) ?? triesTo(a, b) ?? notDoneYet(a, b) ?? nothingBut(a, b);
    if (one) phrases.splice(n, 2, one);
    else n++;
  }
  phrases.forEach((phrase, n) => {
    const { block, word } = phrase;
    // 浮いては沈む, 繰り返しては: again and again
    if (block.text === `${phrase.said}は` && stepsOf(word.form).at(-1) === 'て-form') {
      block.english = [...block.english.filter((b) => b.text !== 'and'), { text: 'and', glue: true }];
      block.tags = [...block.tags.filter((t) => t.text !== 'は' && t.text !== 'て'), tag('ては', 'again and again')];
    }
    // 会えたらいいのに: a wish, no "although"
    if (/^(?:いい|良い)のに$/.test(block.text) && /^(?:たら|ば)/.test(lastOf(phrases[n - 1]?.word))) {
      block.english = [{ text: 'it would be nice' }];
      block.tags = [tag('のに', 'I wish', 'noni')];
    }
    // 置いといて
    if (block.english.some((b) => b.text === 'put aside')) block.tags = block.tags.map((t) => (/^(?:とく|ておく)$/.test(t.text) ? tag(t.text, 'for now') : t));
    // 待つほど: the label says what the English does
    if (block.english[0]?.text === 'the more') block.tags = block.tags.map((t) => (t.text === 'ほど' ? tag('ほど', 'the more') : t));
    // ガチガチの alone: "stiff", not "of stiff"
    const alone = block.english.length === 2 && block.english[0].text === 'of' ? ALONE_NO[block.english[1].text] : undefined;
    if (alone) block.english = [{ text: alone }];
    // 始める alone: "start ..."
    block.english = block.english.map((b) => ({ ...b, text: b.text.replace(/ ?\.\.\.$/, '') }));
    // 理由もなく: "without reason"
    const before = phrases[n - 1];
    if (word.surface !== 'なく' && !(word.form && block.text === 'なく')) return;
    if (before?.particle !== 'も') return;
    before.block.english = before.block.english.filter((b) => b.text !== 'too');
    before.block.tags = before.block.tags.map((t) => (t.text === 'も' ? tag('も', 'any', 'mo-also') : t));
    block.english = [{ text: 'without', glue: true }];
    block.tags = [tag('なく', 'without')];
  });
  for (let n = 0; n + 1 < phrases.length; n++) {
    const [is, must] = [phrases[n], phrases[n + 1]];
    if (!/^(?:なきゃ|なくちゃ)$/.test(must.block.text) || !is.block.text.endsWith('じゃ')) continue;
    // 完璧じゃなきゃ: one ending, "must be perfect"
    const block: LineBlock = { ...is.block, parts: [...is.block.parts, ...must.block.parts.map((p) => ({ ...p, glue: true as const }))], text: is.block.text + must.block.text, english: [{ text: 'must be', glue: true }, ...is.block.english.filter((b) => !b.glue)], tags: [tag('じゃなきゃ', 'must be', 'nakereba')] };
    phrases.splice(n, 2, { ...is, block, ends: must.ends });
  }
  link(phrases);
  tied(phrases);
  // A phrase sung twice is said once.
  const kept = phrases.filter((phrase, n) => phrases.findIndex((p) => p.block.text === phrase.block.text) === n);
  return kept.map((phrase, n) => {
    const to = phrase.to === null ? -1 : kept.findIndex((p) => p.block.text === phrases[phrase.to as number].block.text);
    return { ...phrase.block, tags: once(phrase.block.tags), to: to > n ? to : null };
  });
}
