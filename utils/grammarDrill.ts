import { conjugate, wordGroup, type Spelled } from '@/utils/conjugation';
import type { Random } from '@/utils/daily/seed';
import { findPattern, getPattern } from '@/utils/grammarPatterns';
import type { Piece } from '@/utils/sentence';

/**
 * The rules of the lesson grammar drill (docs/grammar-drill.md, Exercise rules): which point of a broken-down sentence
 * can be blanked, and which choices go with it. Pure: anything that needs the corpus (is this particle attested in this
 * slot) is passed in. The tables are internal and pinned by tests (grammarDrill.test.ts); the app never shows them.
 */

// ── Sentences the drill leaves out ───────────────────────────────────────────

/**
 * Corpus sentences read and found wanting, by id: null drops the whole sentence; a list names the particle blanks not to
 * ask in it. Anything a rule can catch is a rule instead.
 */
export const UNFIT_SENTENCES: ReadonlyMap<number, readonly string[] | null> = new Map<number, readonly string[] | null>([
  [79951, null], // 目やに cut into 目 + や + に
  [1089547, null], // 会いしましょう is not Japanese
  [85252, null], // a proverb
  [187856, null], // far above N5
  [7016618, null], // far above N5
  [11871060, null], // far above N5
  [187592, null], // するにも: far above N5
  [11922043, null], // 耳にする: far above N5
  [218174, null], // 頭にくる: an idiom
  [79842, null], // an embedded question
  [206045, null], // the English is garbled
  [143886, null], // the English is not what the Japanese says
  [229316, null], // 結構でした is as right
  [229460, null], // nothing says the tense
  [9944505, ['の', 'も']], // 黄色までもある, 黄色にもある
  [9171527, ['の']], // このメガネ私から
  [84184, ['の']], // 部屋まで掃除が終わりました
  [124362, ['の']], // 冬で静かな夜
  [202152, ['で']], // 後から会いましょう
  [4569333, ['に']], // クラスで友達いる
  [10918361, ['から']], // 来年に勤めます
]);

/** Whether the drill may blank this particle of sentence `id` (`null`: whether it may use the sentence at all). */
export function isFitSentence(id: number, particle: string | null = null): boolean {
  const out = UNFIT_SENTENCES.get(id);
  if (out === undefined) return true;
  return out !== null && (particle === null || !out.includes(particle));
}

// ── Fill the particle ────────────────────────────────────────────────────────

/** The patterns whose blanked piece is a particle, with the particle pieces each one blanks (grammar-table texts). */
export const PARTICLE_PATTERNS: readonly { id: string; particles: readonly string[] }[] = [
  { id: 'wa-topic', particles: ['は'] },
  { id: 'mo-also', particles: ['も'] },
  { id: 'no-possessive', particles: ['の'] },
  { id: 'ka-question', particles: ['か'] },
  { id: 'ni-target', particles: ['に'] },
  { id: 'to-and', particles: ['と'] },
  { id: 'kara-made', particles: ['から', 'まで'] },
  { id: 'he-direction', particles: ['へ'] },
  { id: 'wo-object', particles: ['を'] },
  { id: 'de-place', particles: ['で'] },
  { id: 'ga-subject', particles: ['が'] },
  { id: 'ya-nado', particles: ['や'] },
  { id: 'dake', particles: ['だけ'] },
  { id: 'yori-comparison', particles: ['より'] },
];

/** Never offered as a distractor: the focus particles and the sentence-final ones. */
export const NEVER_DISTRACTORS: readonly string[] = ['は', 'も', 'だけ', 'か', 'ね', 'よ'];

/**
 * Only ever the answer, never a distractor: より can follow almost any noun (昨日より曇りだった is a sentence too), so
 * offering it against another particle may offer a right answer.
 */
export const ANSWER_ONLY: readonly string[] = ['より'];

/** Particles that can stand in each other's slot: never offered against each other. */
export const CONFUSABLE_GROUPS: readonly (readonly string[])[] = [
  ['は', 'が', 'も', 'だけ', 'を'],
  ['に', 'へ', 'まで'],
  ['と', 'や', 'に'], // に lists too: ビールに枝豆
  ['の', 'が'],
  ['から', 'を'],
  ['が', 'で'], // who does it is often where it is done: どこで売っていますか, どこが売っていますか
  ['は', 'に'], // a time or a place as the topic: 冬は / 冬に雪が多い
  ['は', 'で'],
  ['が', 'から'], // テストが / テストから始まる
  ['まで', 'も'], // まで is "even" as well
  ['まで', 'を'],
  ['まで', 'が'],
  ['まで', 'で'], // 月曜日で / 月曜日まで大丈夫
  ['の', 'と', 'や'], // two nouns link either way: 私の兄, 私や兄
  ['か', 'の'], // の asks too: 毎日飲みますの？
];

/** Without English nothing says which way: 駅から歩きます, 駅まで歩きます. */
const DIRECTIONS: readonly string[] = ['に', 'へ', 'から', 'まで'];

/** Particles that can stand in each other's slot before some words only, by the dictionary form of the verb or adjective. */
const CONFUSABLE_BEFORE: readonly { pair: readonly [string, string]; verbs: ReadonlySet<string> }[] = [
  // where it is, and where it happens: 庭に / 庭で咲いている; 5時に / 5時で終わる
  { pair: ['に', 'で'], verbs: new Set(['する', '願う', '忘れる', '咲く', '立つ', '座る', '止まる', '停まる', '泊まる', '泊る', '寝る', '眠る', '集まる', '生まれる', '降る', '倒れる', '並ぶ', '浮かぶ', '書く', '勤める', '終わる', '閉まる', '分かれる', '見つける', '見つかる']) },
  // near it, from whom, from when: ここに / ここから近い, 友達に / 友達から借りる, 8時に / 8時から始まる
  { pair: ['に', 'から'], verbs: new Set(['する', '乗る', '近い', '遠い', '貰う', 'もらう', '頂く', 'いただく', '借りる', '習う', '教わる', '聞く', '届く', '来る', '始まる', '始める', '開く']) },
  // where it is got or seen: どこで / どこから買う
  { pair: ['から', 'で'], verbs: new Set(['買う', '売る', '借りる', '入る', '入れる', '取る', '見る', '見える', '聞く', '始まる', '始める']) },
  // the way gone, and where: 川を / 川で泳ぐ
  { pair: ['を', 'で'], verbs: new Set(['降りる', '下りる', '降る', '泳ぐ', '歩く', '走る', '飛ぶ', '散歩', '旅行', '滑る', '遊ぶ']) },
  { pair: ['を', 'に'], verbs: new Set(['登る', '上る', '触る', '触れる', '向く', '頼る', '頼む']) },
  // who can: 彼に / 彼ができる
  { pair: ['に', 'が'], verbs: new Set(['できる', '出来る', '分かる', '見える', '聞こえる']) },
  // as far as, and from where: ここから / ここまで遠い
  { pair: ['から', 'まで'], verbs: new Set(['近い', '遠い']) },
  // 話が違う, 話と違う
  { pair: ['が', 'と'], verbs: new Set(['違う']) },
];

/** The only distractors of a lesson-notes line (it has no English to narrow it down). */
export const NOTES_DISTRACTORS: readonly string[] = ['を', 'に', 'で', 'へ', 'が', 'と', 'から', 'まで', 'の'];

const lessonOf = (id: string): number => getPattern(id)?.mnn ?? Infinity;

/** A number or a count (四つ, 二人): も after one is "as many as", a later point. */
const COUNT = /^[0-9０-９一二三四五六七八九十百千万何数]|つ$/;
/** Words that と or に only turns into an adverb (いろいろと, お風呂先に入る). */
const BEFORE_ADVERBIAL: Readonly<Record<string, readonly string[]>> = { 'to-and': ['ゆっくり', 'はっきり', 'しっかり', 'きちんと'], 'ni-target': ['先'] };
/** Set phrases whose に is no target or place: [noun, verb]. */
const NI_IDIOMS: readonly (readonly [string, string])[] = [
  ['頭', '来る'],
  ['耳', 'する'],
  ['手', '入る'],
  ['気', 'なる'],
  ['気', 'する'],
  ['気', '入る'],
];

/** The particle is part of an adverb, a set phrase or a copula, not the point `patternId` names. */
function isOtherPoint(pieces: readonly Piece[], index: number, patternId: string): boolean {
  const before = pieces[index - 1];
  const next = pieces[index + 1];
  // これが郵便局で、: the て-form of です.
  if (patternId === 'de-place') return next?.text === '、';
  if (patternId === 'mo-also') return COUNT.test(before.text);
  if (patternId !== 'to-and' && patternId !== 'ni-target') return false;
  if (BEFORE_ADVERBIAL[patternId].includes(before.text)) return true;
  // な-adjectives: いろいろと, 簡単に.
  if (before.kind === 'word' && wordGroup(before.match.word.conjugation) === 'na-adjective') return true;
  return patternId === 'ni-target' && next?.kind === 'word' && NI_IDIOMS.some(([noun, verb]) => before.text === noun && next.match.word.word === verb);
}

export interface ParticleBlank {
  kind: 'particle';
  patternId: string;
  /** Index of the blanked piece in the breakdown's pieces (punctuation included). */
  index: number;
  answer: string;
}

/** Copula and sentence endings: a が after them joins two clauses ("but"), it doesn't mark a subject. */
function isPredicate(piece: Piece): boolean {
  if (piece.kind === 'grammar') return piece.grammar.kind === 'copula' || piece.grammar.kind === 'ending';
  if (piece.kind !== 'word') return false;
  if (piece.match.steps.length > 0) return true;
  const group = wordGroup(piece.match.word.conjugation);
  // A noun that takes する (勉強が) and a な-adjective on its own (好きが) are nouns there.
  return group !== null && group !== 'suru-noun' && group !== 'na-adjective' && group !== 'no-adjective';
}

/** A word that never conjugates here (a noun, a な-adjective's stem, a number): what an の before it can always link to. */
function isNominal(piece: Piece | undefined): boolean {
  if (!piece || piece.kind !== 'word' || piece.match.steps.length > 0) return false;
  const group = wordGroup(piece.match.word.conjugation);
  return group === null || group === 'suru-noun' || group === 'no-adjective' || group === 'na-adjective';
}

/** The particle patterns that may follow a predicate: 行くか, 行くより, 行くだけ. */
const AFTER_ANYTHING: ReadonlySet<string> = new Set(['ka-question', 'yori-comparison', 'dake']);

/** Only punctuation after piece `index`. */
const endsSentence = (pieces: readonly Piece[], index: number): boolean => pieces.slice(index + 1).every((p) => p.kind === 'punctuation');

/**
 * Whether piece `index` can be blanked for `patternId`: a particle piece of that pattern (never a joined piece such as
 * には, では or ですか) that the pattern's detection finds there, right after a word (not after punctuation). が only where
 * the piece before isn't a predicate (降っていますが is "but"), か only at the end of the sentence (お茶かコーヒー is "or").
 */
export function isParticleBlank(pieces: readonly Piece[], index: number, patternId: string): boolean {
  const entry = PARTICLE_PATTERNS.find((p) => p.id === patternId);
  const pattern = getPattern(patternId);
  const piece = pieces[index];
  if (!entry || !pattern || !piece || piece.kind !== 'grammar' || !entry.particles.includes(piece.text)) return false;
  const before = pieces[index - 1];
  if (!before || before.kind === 'punctuation') return false;
  // Every one of these but か, より and だけ is taught after a noun: the で of 忘れないで is no place, the に of 見に行く no
  // destination. 遅くまで, 美しさは and 始めから are nouns made of an adjective or a verb.
  const made = before.kind === 'word' ? before.match.steps.join() : '';
  const noun = made === 'Adverb (く)' || made.startsWith('さ: ') || (made === 'ます-stem' && patternId !== 'ni-target');
  if (!AFTER_ANYTHING.has(patternId) && isPredicate(before) && !noun) return false;
  // 肉の中で一番: the で of the superlative, a later lesson with its own page.
  if (patternId === 'de-place' && pieces.slice(index + 1).some((p) => p.kind === 'word' && /^(?:一番|いちばん|最も|もっとも)$/.test(p.text))) return false;
  if (patternId === 'ga-subject' && isPredicate(before)) return false;
  // の of "of" links two nouns: after a verb or an adjective it makes a noun of it (見るのも, 大変なのは), a later lesson.
  if (patternId === 'no-possessive' && !isNominal(before)) return false;
  if (patternId === 'ka-question' && !endsSentence(pieces, index)) return false;
  if (isOtherPoint(pieces, index, patternId)) return false;
  return findPattern(pattern, pieces).includes(index);
}

/** Every particle blank in a sentence whose pattern is taught by lesson `upTo` or before, in sentence order. */
export function particleBlanks(pieces: readonly Piece[], upTo: number): ParticleBlank[] {
  const blanks: ParticleBlank[] = [];
  for (const { id } of PARTICLE_PATTERNS) {
    if (lessonOf(id) > upTo) continue;
    pieces.forEach((piece, index) => {
      if (isParticleBlank(pieces, index, id)) blanks.push({ kind: 'particle', patternId: id, index, answer: piece.text });
    });
  }
  return blanks.sort((a, b) => a.index - b.index);
}

/** The particles of the particle patterns taught by lesson `upTo` or before, in table order. */
export function particlesUpTo(upTo: number): string[] {
  const out: string[] = [];
  for (const { id, particles } of PARTICLE_PATTERNS) {
    if (lessonOf(id) <= upTo) for (const particle of particles) if (!out.includes(particle)) out.push(particle);
  }
  return out;
}

const confusable = (a: string, b: string): boolean => CONFUSABLE_GROUPS.some((group) => group.includes(a) && group.includes(b));

/**
 * The particles that may be offered against `answer` before the corpus is asked: those of lessons ≤ `upTo`, less the
 * answer, the never-offered ones and its confusables (notes lines: only from NOTES_DISTRACTORS). The caller checks
 * these against the corpus (`word_bigrams`, the sentence text: see `particleSlot`) and passes the result to
 * `buildParticleChoices`.
 */
export function particleDistractorCandidates(answer: string, upTo: number, fromNotes = false): string[] {
  return particlesUpTo(upTo).filter(
    (p) =>
      p !== answer &&
      !NEVER_DISTRACTORS.includes(p) &&
      !ANSWER_ONLY.includes(p) &&
      !confusable(p, answer) &&
      (!fromNotes || (NOTES_DISTRACTORS.includes(p) && !(DIRECTIONS.includes(p) && DIRECTIONS.includes(answer)))),
  );
}

/** The verb the noun of a particle at `index` goes with: the next one, up to the end of its clause. */
function verbAfter(pieces: readonly Piece[], index: number): Piece | null {
  for (const piece of pieces.slice(index + 1)) {
    if (piece.kind === 'punctuation') return null;
    if (piece.kind !== 'word') continue;
    const group = wordGroup(piece.match.word.conjugation);
    if (piece.match.steps.length > 0 || (group !== null && !isNominal(piece)) || piece.match.word.conjugation === 'vs') return piece;
  }
  return null;
}

/** The particles that would be as right as `answer` before this verb. */
export function alsoRightBefore(pieces: readonly Piece[], index: number, answer: string): string[] {
  // 何で is "why", 何と is "what?!": beside 何の.
  const after = answer === 'の' && pieces[index - 1]?.text === '何' ? ['で', 'と'] : [];
  // 角部屋で / に お願いします
  const asks = (answer === 'で' || answer === 'に') && pieces[index + 1]?.text.startsWith('お願い');
  if (asks) after.push(answer === 'で' ? 'に' : 'で');
  const verb = verbAfter(pieces, index);
  if (verb?.kind !== 'word') return after;
  // Before a verb or adjective: お皿は / まで ("even") / から ("starting with") 洗う.
  if (answer === 'は') after.push('まで', 'から');
  const can = verb.match.steps.some((step) => step.startsWith('Potential'));
  const before = CONFUSABLE_BEFORE.filter(({ pair, verbs }) => pair.includes(answer) && (verbs.has(verb.match.word.word) || verbs.has(verb.match.word.reading) || (can && pair.includes('が'))));
  return [...after, ...before.map(({ pair }) => (pair[0] === answer ? pair[1] : pair[0]))];
}

/**
 * Whether a noun follows piece `index`: then の is never offered against the answer there, since NのN is always
 * grammatical (私＿学生じゃありません: 私の学生 would be a sentence too).
 */
export const followedByNoun = (pieces: readonly Piece[], index: number): boolean => isNominal(pieces[index + 1]);

/** What surrounds a blank, for the corpus check: the pieces beside it and the sentence text on either side. */
export interface ParticleSlot {
  before: Piece | null;
  after: Piece | null;
  /** The sentence text before the blank and after it. */
  left: string;
  right: string;
}

export function particleSlot(text: string, pieces: readonly Piece[], index: number): ParticleSlot {
  const piece = pieces[index];
  return {
    before: pieces[index - 1] ?? null,
    after: pieces[index + 1] ?? null,
    left: text.slice(0, piece.start),
    right: text.slice(piece.start + piece.text.length),
  };
}

export interface Choices {
  answer: string;
  /** 3 or 4 choices, the answer among them, in the order to show. */
  choices: string[];
}

/**
 * The choices for a particle blank, or null when fewer than 3 can be offered (the item is dropped). `attested` says
 * whether the corpus has a candidate in this slot (then it could be right too, and is never offered); `nounAfter`
 * that a noun follows the blank (`followedByNoun`: then の is never offered).
 */
export function buildParticleChoices({
  answer,
  upTo,
  rng,
  fromNotes = false,
  attested = () => false,
  nounAfter = false,
}: {
  answer: string;
  upTo: number;
  rng: Random;
  fromNotes?: boolean;
  attested?: (particle: string) => boolean;
  nounAfter?: boolean;
}): Choices | null {
  const pool = particleDistractorCandidates(answer, upTo, fromNotes).filter((p) => !attested(p) && !(nounAfter && p === 'の'));
  if (pool.length < 2) return null;
  const distractors = rng.shuffle(pool).slice(0, 3);
  return { answer, choices: rng.shuffle([answer, ...distractors]) };
}

// ── Choose the form ──────────────────────────────────────────────────────────

/** What a form is built on: verbs and い-adjectives by `conjugate()`, な-adjectives and nouns with the copula. */
type FormGroup = 'verb' | 'adj-i' | 'adj-na' | 'noun';

/** A form of one class: `${group}:${conjugate() key}` (verb:mashita, adj-i:kattadesu, noun:deshita). */
export type FormId = `${FormGroup}:${string}`;

export interface FormShape {
  register: 'plain' | 'polite';
  tense: 'present' | 'past';
  polarity: 'positive' | 'negative';
  mood: 'statement' | 'desire' | 'volitional';
}

const shape = (register: FormShape['register'], tense: FormShape['tense'], polarity: FormShape['polarity'], mood: FormShape['mood'] = 'statement'): FormShape => ({
  register,
  tense,
  polarity,
  mood,
});

/** The copula's forms, the same for a な-adjective and a noun. */
const COPULA_SHAPES: Readonly<Record<string, FormShape>> = {
  da: shape('plain', 'present', 'positive'),
  janai: shape('plain', 'present', 'negative'),
  datta: shape('plain', 'past', 'positive'),
  janakatta: shape('plain', 'past', 'negative'),
  desu: shape('polite', 'present', 'positive'),
  dewaarimasen: shape('polite', 'present', 'negative'),
  deshita: shape('polite', 'past', 'positive'),
  dewaarimasendeshita: shape('polite', 'past', 'negative'),
};

const copulaShapes = (group: 'adj-na' | 'noun'): Record<FormId, FormShape> =>
  Object.fromEntries(Object.entries(COPULA_SHAPES).map(([key, s]) => [`${group}:${key}`, s]));

/** The sentence-final forms the drill asks, and what each one is. */
export const FORM_SHAPES: Readonly<Record<FormId, FormShape>> = {
  'verb:dictionary': shape('plain', 'present', 'positive'),
  'verb:nai': shape('plain', 'present', 'negative'),
  'verb:ta': shape('plain', 'past', 'positive'),
  'verb:nakatta': shape('plain', 'past', 'negative'),
  'verb:tai': shape('plain', 'present', 'positive', 'desire'),
  'verb:volitional': shape('plain', 'present', 'positive', 'volitional'),
  'verb:masu': shape('polite', 'present', 'positive'),
  'verb:masen': shape('polite', 'present', 'negative'),
  'verb:mashita': shape('polite', 'past', 'positive'),
  'verb:masendeshita': shape('polite', 'past', 'negative'),
  'verb:mashou': shape('polite', 'present', 'positive', 'volitional'),
  'adj-i:plain': shape('plain', 'present', 'positive'),
  'adj-i:kunai': shape('plain', 'present', 'negative'),
  'adj-i:katta': shape('plain', 'past', 'positive'),
  'adj-i:kunakatta': shape('plain', 'past', 'negative'),
  'adj-i:desu': shape('polite', 'present', 'positive'),
  'adj-i:kunaidesu': shape('polite', 'present', 'negative'),
  'adj-i:kattadesu': shape('polite', 'past', 'positive'),
  'adj-i:kunakattadesu': shape('polite', 'past', 'negative'),
  ...copulaShapes('adj-na'),
  ...copulaShapes('noun'),
};

/**
 * The patterns that teach each form, the one it practises first (`formPattern`); a form counts from the latest lesson
 * among them (a plain たい needs both 〜たい and the plain forms), or from `from` where the learner's sources say so
 * (noun and adjective past forms: MNN 12 summary).
 * Noun present forms from L1 (desu, janai), polite verb forms from L4 (masu), ましょう from L6 (masenka), adjective
 * present forms from L8 (adjectives), noun and adjective past forms from L12, plain forms from L20 (nai-ta).
 */
export const FORM_TAUGHT_BY: Readonly<Record<FormId, { patterns: readonly string[]; from?: number }>> = {
  'verb:dictionary': { patterns: ['nai-ta'] },
  'verb:nai': { patterns: ['nai-ta'] },
  'verb:ta': { patterns: ['nai-ta'] },
  'verb:nakatta': { patterns: ['nai-ta'] },
  'verb:tai': { patterns: ['tai', 'nai-ta'] },
  'verb:volitional': { patterns: ['volitional', 'nai-ta'] },
  'verb:masu': { patterns: ['masu'] },
  'verb:masen': { patterns: ['masu'] },
  'verb:mashita': { patterns: ['masu'] },
  'verb:masendeshita': { patterns: ['masu'] },
  'verb:mashou': { patterns: ['masenka'] },
  'adj-i:plain': { patterns: ['nai-ta', 'adjectives'] },
  'adj-i:kunai': { patterns: ['nai-ta', 'adjectives'] },
  'adj-i:katta': { patterns: ['nai-ta', 'adjectives'] },
  'adj-i:kunakatta': { patterns: ['nai-ta', 'adjectives'] },
  'adj-i:desu': { patterns: ['adjectives'] },
  'adj-i:kunaidesu': { patterns: ['adjectives'] },
  'adj-i:kattadesu': { patterns: ['adjectives'], from: 12 },
  'adj-i:kunakattadesu': { patterns: ['adjectives'], from: 12 },
  'adj-na:da': { patterns: ['nai-ta', 'adjectives'] },
  'adj-na:janai': { patterns: ['nai-ta', 'adjectives'] },
  'adj-na:datta': { patterns: ['nai-ta', 'adjectives'] },
  'adj-na:janakatta': { patterns: ['nai-ta', 'adjectives'] },
  'adj-na:desu': { patterns: ['adjectives'] },
  'adj-na:dewaarimasen': { patterns: ['adjectives'] },
  'adj-na:deshita': { patterns: ['adjectives'], from: 12 },
  'adj-na:dewaarimasendeshita': { patterns: ['adjectives'], from: 12 },
  'noun:da': { patterns: ['desu', 'nai-ta'] },
  'noun:janai': { patterns: ['janai', 'nai-ta'] },
  'noun:datta': { patterns: ['desu', 'nai-ta'] },
  'noun:janakatta': { patterns: ['janai', 'nai-ta'] },
  'noun:desu': { patterns: ['desu'] },
  'noun:dewaarimasen': { patterns: ['janai'] },
  'noun:deshita': { patterns: ['desu'], from: 12 },
  'noun:dewaarimasendeshita': { patterns: ['janai'], from: 12 },
};

/** The lesson from which a form counts as taught; null when the drill never asks it. */
export function formTaughtAt(form: FormId): number | null {
  const taught = FORM_TAUGHT_BY[form];
  if (!taught) return null;
  if (taught.from !== undefined) return taught.from;
  return Math.max(...taught.patterns.map(lessonOf));
}

/** Verbs of state: no "want to" or "let's" (readings). */
export const STATIVE_VERBS: readonly string[] = ['ある', 'いる', 'わかる', 'できる'];
const NOT_FOR_STATIVES: readonly string[] = ['verb:tai', 'verb:mashou', 'verb:volitional'];

const signature = (form: FormId): string => {
  const s = FORM_SHAPES[form];
  return `${s.tense}|${s.polarity}|${s.mood}`;
};

function formGroup(code: string | null): FormGroup | null {
  const group = wordGroup(code);
  if (group === null || group === 'no-adjective') return null;
  if (group === 'i-adjective') return 'adj-i';
  if (group === 'na-adjective') return 'adj-na';
  return 'verb';
}

/**
 * How a sentence spells the negatives that have two spellings with the same meaning: じゃ or では (学生じゃありません,
 * 学生ではありません), and ありません or ないです (高くありません, 高くないです; 学生じゃないです). Each is one form
 * (one signature): a blank is recognised in any spelling, and its other choices keep the answer's spelling, so two
 * spellings of one form are never offered side by side.
 */
export interface FormStyle {
  dewa: boolean;
  naidesu: boolean;
}

/** The spelling offered when the answer doesn't show one: MNN's 高くないです and 学生じゃありません. */
const DEFAULT_STYLE: Readonly<Record<FormGroup, FormStyle>> = {
  verb: { dewa: false, naidesu: false },
  'adj-i': { dewa: false, naidesu: true },
  'adj-na': { dewa: false, naidesu: false },
  noun: { dewa: false, naidesu: false },
};

/** Every style, the group's default first. */
function stylesOf(group: FormGroup): FormStyle[] {
  const first = DEFAULT_STYLE[group];
  const all = [false, true].flatMap((dewa) => [false, true].map((naidesu) => ({ dewa, naidesu })));
  return [first, ...all.filter((s) => s.dewa !== first.dewa || s.naidesu !== first.naidesu)];
}

function copula(style: FormStyle): Record<string, string> {
  const ja = style.dewa ? 'では' : 'じゃ';
  return {
    da: 'だ',
    janai: `${ja}ない`,
    datta: 'だった',
    janakatta: `${ja}なかった`,
    desu: 'です',
    dewaarimasen: style.naidesu ? `${ja}ないです` : `${ja}ありません`,
    deshita: 'でした',
    dewaarimasendeshita: style.naidesu ? `${ja}なかったです` : `${ja}ありませんでした`,
  };
}

/** A form of a word the drill asks (FORM_SHAPES), spelled with the word's kanji and in kana. */
export interface DrillForm extends Spelled {
  id: FormId;
}

/** A word whose forms the drill asks, as `conjugate()` takes it (`code` null for a noun). */
export interface FormLemma {
  written: string;
  reading: string;
  code: string | null;
}

/**
 * The forms of a word the drill asks, in one spelling style: `conjugate()`'s forms, each spelled both ways where it
 * has two (`FormStyle`; the table lists one). Verbs as `conjugate()` gives them; い-adjectives from its stem (so いい
 * gives よくなかったです); な-adjectives as the word + the copula; a noun as the copula alone (the noun stays in the
 * sentence and is the hint).
 */
export function predicateForms(group: FormGroup, lemma: FormLemma, style: FormStyle = DEFAULT_STYLE[group]): DrillForm[] {
  if (group === 'noun' || group === 'adj-na') {
    const word = group === 'noun' ? { written: '', reading: '' } : lemma;
    return Object.entries(copula(style)).map(([key, suffix]) => ({ id: `${group}:${key}` as FormId, written: word.written + suffix, reading: word.reading + suffix }));
  }
  const forms = conjugate(lemma.written, lemma.reading, lemma.code);
  if (group === 'verb') {
    return forms.filter((f) => `verb:${f.key}` in FORM_SHAPES).map((f) => ({ id: `verb:${f.key}` as FormId, written: f.written, reading: f.reading }));
  }
  const plain = forms.find((f) => f.key === 'plain');
  const kunai = forms.find((f) => f.key === 'kunai');
  if (!plain || !kunai) return [];
  const base = { written: kunai.written.slice(0, -3), reading: kunai.reading.slice(0, -3) };
  const suffixes: Record<string, string> = {
    kunai: 'くない',
    katta: 'かった',
    kunakatta: 'くなかった',
    kunaidesu: style.naidesu ? 'くないです' : 'くありません',
    kattadesu: 'かったです',
    kunakattadesu: style.naidesu ? 'くなかったです' : 'くありませんでした',
  };
  return [
    { id: 'adj-i:plain', written: plain.written, reading: plain.reading },
    { id: 'adj-i:desu', written: `${plain.written}です`, reading: `${plain.reading}です` },
    ...Object.entries(suffixes).map(([key, suffix]) => ({ id: `adj-i:${key}` as FormId, written: base.written + suffix, reading: base.reading + suffix })),
  ];
}

/** Nouns that make a grammar pattern with the copula (はずです, つもりです, そうです…): never a noun item. */
const NOT_A_NOUN_HEAD: ReadonlySet<string> = new Set(['はず', 'つもり', 'ところ', 'わけ', 'もの', 'こと', 'よう', 'ため', 'まま', 'ほう', 'そう', 'こう', 'ああ', 'どう']);
const NOUN_POS: ReadonlySet<string> = new Set(['noun', 'pronoun', 'suffix']);

/** A noun as the sentence writes it: no class that conjugates, no steps, and a noun to the analysis when there is one. */
function isNounHead(piece: Piece): boolean {
  if (piece.kind !== 'word' || piece.match.steps.length > 0) return false;
  const group = wordGroup(piece.match.word.conjugation);
  if (group !== null && group !== 'suru-noun' && group !== 'no-adjective') return false;
  if (piece.pos !== undefined && !NOUN_POS.has(piece.pos)) return false;
  return !NOT_A_NOUN_HEAD.has(piece.text) && !NOT_A_NOUN_HEAD.has(piece.match.word.reading);
}

export interface FormBlank {
  kind: 'form';
  /** Index of the first blanked piece in the breakdown's pieces. */
  index: number;
  /** How many pieces the blank covers (the breakdown can split a form: 静か + じゃありません, 学生 + じゃ + ありませんでした). */
  count: number;
  form: FormId;
  /** The blanked text, exactly as the sentence says it: the answer. */
  answer: string;
  /**
   * The hint: the dictionary form, written as the sentence writes the word (with its kanji, or in kana); for a noun
   * item (only the copula is blanked) the noun.
   */
  hint: Spelled;
  /** The word the form is of. */
  lemma: FormLemma;
  /** Whether the sentence writes the form with the word's kanji (`written`) or in kana (`reading`). */
  spelling: 'written' | 'reading';
  /** The answer's spelling of the two-way negatives; the other choices keep it. */
  style: FormStyle;
}

const textOf = (pieces: readonly Piece[], from: number, to: number): string =>
  pieces
    .slice(from, to + 1)
    .map((p) => p.text)
    .join('');

/** The form of `forms` the text is, in either spelling. */
function findForm(forms: readonly DrillForm[], text: string): { form: DrillForm; spelling: 'written' | 'reading' } | null {
  const written = forms.find((f) => f.written === text);
  if (written) return { form: written, spelling: 'written' };
  const read = forms.find((f) => f.reading === text);
  return read ? { form: read, spelling: 'reading' } : null;
}

/**
 * The sentence-final predicate as a form blank, or null: only with an English line, only when the pieces before the
 * closing punctuation are exactly one of the drill's forms (`predicateForms`) of a verb or adjective (one piece, or up
 * to three where the breakdown splits the form, the longest found), or a noun followed by exactly one of the copula's forms (then only
 * the copula is blanked, and the noun is the hint).
 */
export function formBlank(pieces: readonly Piece[], english: string | null | undefined): FormBlank | null {
  if (!english || english.trim() === '') return null;
  let end = pieces.length - 1;
  while (end >= 0 && pieces[end].kind === 'punctuation') end -= 1;
  // The longest run first: 学生 + じゃ + ありませんでした is the noun's past negative, not ある's.
  for (let start = Math.max(0, end - 2); start <= end; start += 1) {
    const head = pieces[start];
    if (head.kind !== 'word') continue;
    const { word } = head.match;
    const group = formGroup(word.conjugation);
    // ありません after じゃ / では is the copula's, never the verb ある.
    const copulaAru = word.reading === 'ある' && /(じゃ|では)$/.test(textOf(pieces, Math.max(0, start - 2), start - 1));
    if (group !== null && !copulaAru) {
      const lemma: FormLemma = { written: word.word, reading: word.reading, code: word.conjugation };
      const text = textOf(pieces, start, end);
      for (const style of stylesOf(group)) {
        const forms = predicateForms(group, lemma, style);
        const found = findForm(forms, text);
        if (!found) continue;
        const dictionary = forms.find((f) => f.id === 'verb:dictionary' || f.id === 'adj-i:plain');
        const hint: Spelled = dictionary ? { written: dictionary.written, reading: dictionary.reading } : { written: word.word, reading: word.reading };
        return {
          kind: 'form',
          index: start,
          count: end - start + 1,
          form: found.form.id,
          answer: text,
          hint: found.spelling === 'written' ? hint : { written: hint.reading, reading: hint.reading },
          lemma,
          spelling: found.spelling,
          style,
        };
      }
    }
    // A noun that ends a run of nouns (三 + 十 + 路, 日本人 + 学生) may be a fragment of a compound: no hint to show.
    if (start < end && isNounHead(head) && !isNominal(pieces[start - 1])) {
      const lemma: FormLemma = { written: word.word, reading: word.reading, code: null };
      const text = textOf(pieces, start + 1, end);
      for (const style of stylesOf('noun')) {
        const found = findForm(predicateForms('noun', lemma, style), text);
        if (!found) continue;
        const kana = head.text === word.reading && head.text !== word.word;
        return {
          kind: 'form',
          index: start + 1,
          count: end - start,
          form: found.form.id,
          answer: text,
          hint: kana ? { written: word.reading, reading: word.reading } : { written: head.text, reading: word.reading },
          lemma,
          spelling: 'written',
          style,
        };
      }
    }
  }
  return null;
}

/** What will be done, said or offered: 行く, 行こう. */
const isPlan = (s: FormShape): boolean => s.tense === 'present' && s.polarity === 'positive' && s.mood !== 'desire';
const NEGATES = /\bnot\b|n['’]t\b/i;
const INVITES = /\blet['’]?s\b|\blet us\b|\bshall we\b|\bwhy don['’]t we\b/i;

const PAST_WORDS = new Set(
  ('was were did had went came saw said made took got gave told found left bought read put knew thought became ate met lost broke fell began wrote ran ' +
    'spoke slept caught sat won kept spent taught built cut hit set let could would heard brought sent paid stood felt held forgot drank drove grew hurt ' +
    'rose sold sang shook threw wore woke understood chose drew flew hid rang stole swam tore bit blew led lent lay meant quit shut sank spread stuck ' +
    'struck swept hung bent burst shot rode crept undertook shone fought sought froze bore beat bred dug dealt fed fled laid overcame overslept shrank ' +
    'slid spun sprang stank strode swore swung wept withdrew wound been gone done used').split(' '),
);
/** Does the English say it is over? A past tense or a perfect anywhere in it. */
export const saysPast = (english: string): boolean =>
  (english.toLowerCase().match(/[a-z]+/g) ?? []).some((w) => PAST_WORDS.has(w) || /[a-z]{2}ed$/.test(w)) || /\b(?:have|has|haven|hasn|didn|wasn|weren|couldn|wouldn|hadn)\b|['’]ve\b/i.test(english);

/**
 * The choices for a form blank at lesson `upTo`, or null when fewer than 3 can be offered or the answer's form isn't
 * taught yet: other forms of the same word in the answer's register and spelling style, each with its own tense,
 * polarity and mood, each taught by lesson `upTo`; no たい, ましょう or volitional for a verb of state.
 */
export function buildFormChoices(blank: FormBlank, upTo: number, rng: Random, english: string | null = null): Choices | null {
  const answerShape = FORM_SHAPES[blank.form];
  // わかりました is "I understand" and 感動した "I admire": the English does not say it is past, so わかります is as right.
  if (answerShape.tense === 'past' && english !== null && !saysPast(english)) return null;
  // "This coffee is not hot enough" for ぬるいです: the English points to the negative.
  if (answerShape.polarity === 'positive' && english !== null && NEGATES.test(english)) return null;
  const invites = english !== null && INVITES.test(english);
  const taughtAt = formTaughtAt(blank.form);
  if (taughtAt === null || taughtAt > upTo) return null;
  const stative = blank.form.startsWith('verb:') && STATIVE_VERBS.includes(blank.lemma.reading);
  if (stative && NOT_FOR_STATIVES.includes(blank.form)) return null;
  const group = blank.form.slice(0, blank.form.indexOf(':')) as FormGroup;
  const register = FORM_SHAPES[blank.form].register;
  const seen = new Set([signature(blank.form)]);
  const texts = new Set([blank.answer]);
  const pool: string[] = [];
  for (const f of predicateForms(group, blank.lemma, blank.style)) {
    const text = blank.spelling === 'written' ? f.written : f.reading;
    if (FORM_SHAPES[f.id].register !== register) continue;
    const at = formTaughtAt(f.id);
    if (at === null || at > upTo || (stative && NOT_FOR_STATIVES.includes(f.id))) continue;
    if (seen.has(signature(f.id)) || texts.has(text)) continue;
    // "I'll introduce you" is 紹介しよう and 紹介する; only "let's" tells them apart.
    if (!invites && isPlan(answerShape) && isPlan(FORM_SHAPES[f.id])) continue;
    seen.add(signature(f.id));
    texts.add(text);
    pool.push(text);
  }
  if (pool.length < 2) return null;
  const distractors = rng.shuffle(pool).slice(0, 3);
  return { answer: blank.answer, choices: rng.shuffle([blank.answer, ...distractors]) };
}

/** Every point of a sentence the drill can blank at lesson `upTo`: its particle blanks, then its form blank. */
export function drillPoints(pieces: readonly Piece[], upTo: number, english: string | null | undefined): (ParticleBlank | FormBlank)[] {
  const form = formBlank(pieces, english);
  const formTaught = form !== null && (formTaughtAt(form.form) ?? Infinity) <= upTo;
  return [...particleBlanks(pieces, upTo), ...(form && formTaught ? [form] : [])];
}

/** The pattern a form blank practises (for misses and "longest ago"): the first of its teachers. */
export const formPattern = (form: FormId): string => FORM_TAUGHT_BY[form].patterns[0];
