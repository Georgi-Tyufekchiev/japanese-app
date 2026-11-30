import type { WordGroup } from '@/types/words';

/**
 * Conjugation of verbs and adjectives from their JMdict code (words.conjugation): godan v5*, ichidan v1,
 * 来る vk, する verbs vs-i / vs-s, ずる verbs vz, i-adjectives adj-i / adj-ix, na-adjectives adj-na,
 * の-adjectives adj-no (普通の: no forms of their own, only their の) and nouns that take する (vs); and nouns with the
 * copula (`NOUN_CODE`, not a JMdict class: 学生です, 学生じゃありませんでした; `formsCode` picks it for a word). Every
 * form is built for the written word and its reading in parallel, so the table can show kanji with the reading
 * underneath and speak the reading.
 */

/** The code `conjugate()` takes for a noun's forms with the copula (no word has it as its class). */
export const NOUN_CODE = 'n';

/**
 * The code to conjugate a word by: its class, or `NOUN_CODE` for a noun (its first sense a noun or pronoun, or an
 * の-adjective, which is a noun with the copula: 普通です); null for anything else (adverbs, expressions…).
 */
export function formsCode(word: { conjugation: string | null; senses: readonly { pos: readonly string[] }[] }): string | null {
  if (word.conjugation !== null && word.conjugation !== 'adj-no') return word.conjugation;
  if (word.conjugation === 'adj-no') return NOUN_CODE;
  const pos = word.senses[0]?.pos ?? [];
  return pos.includes('n') || pos.includes('pn') ? NOUN_CODE : null;
}

/** Learner-facing group of a conjugation code; null for words that don't conjugate. */
export function wordGroup(code: string | null): WordGroup | null {
  if (!code) return null;
  // 行く, ある and 下さる are u-verbs with one or two irregular forms (see utils/grammarNotes.ts).
  if (code === 'vk') return 'irregular';
  if (/^v5/.test(code)) return 'u-verb';
  if (/^v1/.test(code) || code === 'vz') return 'ru-verb';
  if (code === 'vs-i' || code === 'vs-s') return 'suru-verb';
  if (code === 'vs') return 'suru-noun';
  if (code === 'adj-i' || code === 'adj-ix') return 'i-adjective';
  if (code === 'adj-na') return 'na-adjective';
  if (code === 'adj-no') return 'no-adjective';
  return null;
}

/**
 * What goes between the word and a noun, for the headword's full form: な (静かな), の (普通の) or nothing.
 * Only the word's own class counts, not the senses' codes (a noun that also takes の stays a noun).
 */
export function adjectiveLinker(code: string | null): 'な' | 'の' | '' {
  if (code === 'adj-na') return 'な';
  if (code === 'adj-no') return 'の';
  return '';
}

export const WORD_GROUP_LABELS: Record<WordGroup, string> = {
  'u-verb': 'u-verb',
  'ru-verb': 'ru-verb',
  irregular: 'irregular verb (来る)',
  'suru-verb': 'する verb',
  'suru-noun': 'noun + する',
  'i-adjective': 'い-adjective',
  'na-adjective': 'な-adjective',
  'no-adjective': 'の-adjective',
};

export function isVerbGroup(group: WordGroup): boolean {
  return group !== 'i-adjective' && group !== 'na-adjective' && group !== 'no-adjective';
}

/** A form written two ways: with the word's kanji, and in kana. */
export interface Spelled {
  written: string;
  reading: string;
}

export interface ConjugatedForm extends Spelled {
  key: string;
  /** Name of the form, e.g. "Polite", "て-form". */
  label: string;
  /** What it means, in English, e.g. "don't eat". */
  meaning: string;
  /** Basic forms come first and are shown to beginners; the rest sit under "More forms". */
  basic: boolean;
  /** Not what the regular rule of its group gives (行って, not 行いて; よくない, not いくない). */
  irregular?: boolean;
}

const A_ROW: Record<string, string> = { う: 'わ', く: 'か', ぐ: 'が', す: 'さ', つ: 'た', ぬ: 'な', ぶ: 'ば', む: 'ま', る: 'ら' };
const I_ROW: Record<string, string> = { う: 'い', く: 'き', ぐ: 'ぎ', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', る: 'り' };
const E_ROW: Record<string, string> = { う: 'え', く: 'け', ぐ: 'げ', す: 'せ', つ: 'て', ぬ: 'ね', ぶ: 'べ', む: 'め', る: 'れ' };
const O_ROW: Record<string, string> = { う: 'お', く: 'こ', ぐ: 'ご', す: 'そ', つ: 'と', ぬ: 'の', ぶ: 'ぼ', む: 'も', る: 'ろ' };
/** Godan て-form endings (past: て -> た, で -> だ). */
const TE: Record<string, string> = { う: 'って', つ: 'って', る: 'って', む: 'んで', ぶ: 'んで', ぬ: 'んで', く: 'いて', ぐ: 'いで', す: 'して' };

const spelled = (written: string, reading: string): Spelled => ({ written, reading });
const add = (base: Spelled, suffix: string): Spelled => spelled(base.written + suffix, base.reading + suffix);
const drop = (base: Spelled, count: number): Spelled =>
  spelled(base.written.slice(0, -count), base.reading.slice(0, -count));
const past = (te: string) => te.replace(/て$/, 'た').replace(/で$/, 'だ');

/**
 * The stems a verb conjugates from. `negative` takes ない, `masu` takes ます, `te` is the て-form,
 * `potential` / `passive` / `causative` are full ichidan verbs, `volitional`, `imperative` and `ba`
 * are complete forms.
 */
interface VerbStems {
  dictionary: Spelled;
  negative: Spelled;
  masu: Spelled;
  te: Spelled;
  potential: Spelled;
  passive: Spelled;
  causative: Spelled;
  volitional: Spelled;
  imperative: Spelled;
  ba: Spelled;
  /** ある: the negative is plain ない. */
  plainNegative?: Spelled;
}

/** The final kana each godan code ends in (v5k-s: 行く, v5r-i: ある, v5aru: 下さる, v5u-s: 問う). */
const GODAN_ENDINGS: Record<string, string> = { u: 'う', k: 'く', g: 'ぐ', s: 'す', t: 'つ', n: 'ぬ', b: 'ぶ', m: 'む', r: 'る' };

function godanStems(word: Spelled, code: string): VerbStems | null {
  const end = word.reading.slice(-1);
  const expected = GODAN_ENDINGS[code === 'v5aru' ? 'r' : code.charAt(2)];
  if (end !== expected || word.written.slice(-1) !== end) return null;
  const stem = drop(word, 1);
  const te = code === 'v5k-s' ? 'って' : code === 'v5u-s' ? 'うて' : TE[end];
  const masu = code === 'v5aru' ? 'い' : I_ROW[end];
  return {
    dictionary: word,
    negative: add(stem, A_ROW[end]),
    masu: add(stem, masu),
    te: add(stem, te),
    potential: add(stem, `${E_ROW[end]}る`),
    passive: add(stem, `${A_ROW[end]}れる`),
    causative: add(stem, `${A_ROW[end]}せる`),
    volitional: add(stem, `${O_ROW[end]}う`),
    imperative: add(stem, code === 'v5aru' ? 'い' : E_ROW[end]),
    ba: add(stem, `${E_ROW[end]}ば`),
    // ある -> ない (事がある -> 事がない).
    plainNegative: code === 'v5r-i' && word.reading.endsWith('ある') ? add(drop(word, 2), 'ない') : undefined,
  };
}

function ichidanStems(word: Spelled, code: string): VerbStems | null {
  if (!word.reading.endsWith('る') || !word.written.endsWith('る')) return null;
  const stem = drop(word, 1);
  return {
    dictionary: word,
    negative: stem,
    masu: stem,
    te: add(stem, 'て'),
    potential: add(stem, 'られる'),
    passive: add(stem, 'られる'),
    causative: add(stem, 'させる'),
    volitional: add(stem, 'よう'),
    imperative: add(stem, code === 'v1-s' ? '' : 'ろ'),
    ba: add(stem, 'れば'),
  };
}

/** 来る (also in compounds: やって来る, 持ってくる). The kanji stays; its reading changes. */
function kuruStems(word: Spelled): VerbStems | null {
  if (!word.reading.endsWith('くる')) return null;
  const kanji = word.written.endsWith('来る');
  if (!kanji && !word.written.endsWith('くる')) return null;
  const before = spelled(word.written.slice(0, -2), word.reading.slice(0, -2));
  const form = (reading: string, suffix: string) =>
    spelled(before.written + (kanji ? '来' : reading) + suffix, before.reading + reading + suffix);
  return {
    dictionary: word,
    negative: form('こ', ''),
    masu: form('き', ''),
    te: form('き', 'て'),
    potential: form('こ', 'られる'),
    passive: form('こ', 'られる'),
    causative: form('こ', 'させる'),
    volitional: form('こ', 'よう'),
    imperative: form('こ', 'い'),
    ba: form('く', 'れば'),
  };
}

/**
 * vs-s verbs (one kanji + する) that lean godan, like 愛す: 愛さない, 愛さず, 愛そう, 愛せる. The others keep
 * the する forms of the written language: 関しない, 関せず, 関しよう, 関しうる. Each kanji is here because its さ
 * negative outnumbers its し negative in the Japanese Tatoeba sentences, UD Japanese GSD / PUD and the lyrics
 * in .etl-cache (Step 5 of the data-quality plan, Nov 2026): 愛 15 to 1, 適 5-0, 害 4-1, 解 3-0, 辞 2-0, 託 2-0,
 * 介 1-0, 属 1-0, 略 さず 1-0, 訳 4-0 (訳しない there is 言い訳). The し forms are attested for 達 (0-8), 値 (0-11),
 * 屈 (0-5), 要 (0-3, 要せず), 罰 (0-2) and 発 (2-3); a verb with no evidence keeps the し forms, which every
 * dictionary gives a vs-s verb, so the table never shows a さ form nobody uses (関さない). Readings are for
 * utils/deinflect.ts, which finds the godan-only forms (愛そう, 愛せ) of these verbs alone.
 */
export const GODAN_LEANING_SURU: readonly [kanji: string, reading: string][] = [
  ['愛', 'あい'],
  ['適', 'てき'],
  ['害', 'がい'],
  ['解', 'かい'],
  ['辞', 'じ'],
  ['託', 'たく'],
  ['介', 'かい'],
  ['属', 'ぞく'],
  ['属', 'しょく'],
  ['略', 'りゃく'],
  ['訳', 'やく'],
];
const GODAN_LEANING_KANJI = new Set(GODAN_LEANING_SURU.map(([kanji]) => kanji));
const KANJI = /[㐀-鿿々]/;

/**
 * する and verbs ending in する (愛する, 損する). vs-s verbs (one kanji + する) take せ before ず and in the command
 * (関せず, 関せよ: 愛せよ outnumbers 愛せ in the corpus too) and しうる for "can"; the godan-leaning ones take さ in
 * the negative, そう and せる (愛さない, 愛そう, 愛せる). A vs-s word whose stem ends in kana (こうする, ポイする) is
 * a phrase + する and conjugates like する (こうしない, ポイしろ).
 */
function suruStems(word: Spelled, code: string): VerbStems | null {
  if (!word.reading.endsWith('する') || !word.written.endsWith('する')) return null;
  const before = drop(word, 2);
  const stemEnd = before.written.slice(-1);
  const literary = code === 'vs-s' && KANJI.test(stemEnd);
  const godan = literary && GODAN_LEANING_KANJI.has(stemEnd);
  return {
    dictionary: word,
    negative: add(before, godan ? 'さ' : 'し'),
    masu: add(before, 'し'),
    te: add(before, 'して'),
    potential: before.reading === '' ? spelled('できる', 'できる') : add(before, godan ? 'せる' : literary ? 'しうる' : 'できる'),
    passive: add(before, 'される'),
    causative: add(before, 'させる'),
    volitional: add(before, godan ? 'そう' : 'しよう'),
    imperative: add(before, literary ? 'せよ' : 'しろ'),
    ba: add(before, 'すれば'),
  };
}

function verbStems(word: Spelled, code: string): VerbStems | null {
  if (/^v5/.test(code)) return godanStems(word, code);
  if (/^v1/.test(code)) return ichidanStems(word, code);
  if (code === 'vk') return kuruStems(word);
  if (code === 'vs-i' || code === 'vs-s') return suruStems(word, code);
  // 信ずる conjugates like 信じる today.
  if (code === 'vz' && word.reading.endsWith('ずる') && word.written.endsWith('ずる')) {
    const stems = ichidanStems(add(drop(word, 2), 'じる'), 'v1');
    return stems && { ...stems, dictionary: word };
  }
  if (code === 'vs') return suruStems(add(word, 'する'), 'vs-i');
  return null;
}

function verbForms(stems: VerbStems): ConjugatedForm[] {
  const negative = stems.plainNegative ?? add(stems.negative, 'ない');
  const te = stems.te;
  const ta = spelled(past(te.written), past(te.reading));
  const form = (key: string, label: string, meaning: string, value: Spelled, basic = false): ConjugatedForm => ({
    key,
    label,
    meaning,
    basic,
    ...value,
  });
  return [
    form('dictionary', 'Dictionary form', 'plain, present / future', stems.dictionary, true),
    form('masu', 'Polite', 'polite, present / future', add(stems.masu, 'ます'), true),
    form('nai', 'Negative', "plain: doesn't / won't", negative, true),
    form('masen', 'Polite negative', "polite: doesn't / won't", add(stems.masu, 'ません'), true),
    form('ta', 'Past', 'plain: did', ta, true),
    form('mashita', 'Polite past', 'polite: did', add(stems.masu, 'ました'), true),
    form('nakatta', 'Past negative', "plain: didn't", spelled(`${negative.written.slice(0, -1)}かった`, `${negative.reading.slice(0, -1)}かった`), true),
    form('masendeshita', 'Polite past negative', "polite: didn't", add(stems.masu, 'ませんでした'), true),
    form('te', 'て-form', 'and… / please… (with ください)', te, true),
    form('teiru', 'て-form + いる', 'is doing / has done', add(te, 'いる')),
    form('tai', 'Want to', 'want to…', add(stems.masu, 'たい')),
    form('mashou', "Let's (polite)", "let's…", add(stems.masu, 'ましょう')),
    form('volitional', "Let's (plain)", "let's… / I'll…", stems.volitional),
    form('potential', 'Potential', 'can…', stems.potential),
    form('tara', 'たら conditional', 'if / when…', spelled(`${ta.written}ら`, `${ta.reading}ら`)),
    form('ba', 'ば conditional', 'if…', stems.ba),
    form('imperative', 'Command', 'do it! (blunt)', stems.imperative),
    form('passive', 'Passive', 'is done (to someone)', stems.passive),
    form('causative', 'Causative', 'make / let someone…', stems.causative),
  ];
}

function iAdjectiveForms(word: Spelled, code: string): ConjugatedForm[] | null {
  if (!word.reading.endsWith('い') || !word.written.endsWith('い')) return null;
  // いい conjugates from よい (いい -> よくない); 格好いい -> 格好よくない.
  // いい conjugates from よい; a kanji spelling keeps its kanji (気持ち良い -> 気持ち良くない, read きもちよくない).
  const yoi = code === 'adj-ix' && word.reading.endsWith('いい');
  const base = spelled(
    yoi && word.written.endsWith('いい') ? `${word.written.slice(0, -2)}よ` : word.written.slice(0, -1),
    yoi ? `${word.reading.slice(0, -2)}よ` : word.reading.slice(0, -1),
  );
  // よい / いい and ない insert さ: よさそう, なさそう.
  const takesSa = (base.reading.endsWith('よ') && (code === 'adj-ix' || base.reading === 'よ')) || base.reading === 'な';
  const form = (key: string, label: string, meaning: string, suffix: string, basic = false): ConjugatedForm => ({
    key,
    label,
    meaning,
    basic,
    ...add(base, suffix),
  });
  return [
    { key: 'plain', label: 'Plain', meaning: 'is …', basic: true, ...word },
    { key: 'desu', label: 'Polite', meaning: 'is … (polite)', basic: true, ...add(word, 'です') },
    form('kunai', 'Negative', "isn't …", 'くない', true),
    form('katta', 'Past', 'was …', 'かった', true),
    form('kunakatta', 'Past negative', "wasn't …", 'くなかった', true),
    form('kute', 'て-form', '… and', 'くて', true),
    form('ku', 'Adverb', '…ly (e.g. 早く: quickly)', 'く'),
    form('kunaidesu', 'Polite negative', "isn't … (polite)", 'くないです'),
    form('kattadesu', 'Polite past', 'was … (polite)', 'かったです'),
    form('kunakattadesu', 'Polite past negative', "wasn't … (polite)", 'くなかったです'),
    form('kunaru', 'Become', 'becomes …', 'くなる'),
    form('kereba', 'ば conditional', 'if it is …', 'ければ'),
    form('kattara', 'たら conditional', 'if / when it is …', 'かったら'),
    form('sou', 'Looks', 'looks …', takesSa ? 'さそう' : 'そう'),
    form('sugiru', 'Too', 'too …', base.reading === 'な' ? 'さすぎる' : 'すぎる'),
    form('sa', 'Noun', '…ness (e.g. 高さ: height)', 'さ'),
  ];
}

function naAdjectiveForms(word: Spelled): ConjugatedForm[] {
  const form = (key: string, label: string, meaning: string, suffix: string, basic = false): ConjugatedForm => ({
    key,
    label,
    meaning,
    basic,
    ...add(word, suffix),
  });
  return [
    form('da', 'Plain', 'is …', 'だ', true),
    form('desu', 'Polite', 'is … (polite)', 'です', true),
    form('na', 'Before a noun', 'a … (thing)', 'な', true),
    form('janai', 'Negative', "isn't …", 'じゃない', true),
    form('datta', 'Past', 'was …', 'だった', true),
    form('janakatta', 'Past negative', "wasn't …", 'じゃなかった', true),
    form('de', 'て-form', '… and', 'で', true),
    form('ni', 'Adverb', '…ly (e.g. 静かに: quietly)', 'に'),
    form('dewaarimasen', 'Polite negative', "isn't … (formal)", 'ではありません'),
    form('deshita', 'Polite past', 'was … (polite)', 'でした'),
    form('dewaarimasendeshita', 'Polite past negative', "wasn't … (formal)", 'ではありませんでした'),
    form('ninaru', 'Become', 'becomes …', 'になる'),
    form('nara', 'なら conditional', 'if it is …', 'なら'),
    form('dattara', 'たら conditional', 'if / when it is …', 'だったら'),
    form('sou', 'Looks', 'looks …', 'そう'),
    form('sugiru', 'Too', 'too …', 'すぎる'),
  ];
}

/** A noun with the copula: the forms a な-adjective takes at the end of a sentence (学生だ, 学生でした). */
function nounForms(word: Spelled): ConjugatedForm[] {
  const form = (key: string, label: string, meaning: string, suffix: string, basic = false): ConjugatedForm => ({
    key,
    label,
    meaning,
    basic,
    ...add(word, suffix),
  });
  return [
    form('da', 'Plain', 'is …', 'だ', true),
    form('desu', 'Polite', 'is … (polite)', 'です', true),
    form('janai', 'Negative', "isn't …", 'じゃない', true),
    form('datta', 'Past', 'was …', 'だった', true),
    form('janakatta', 'Past negative', "wasn't …", 'じゃなかった', true),
    form('dewaarimasen', 'Polite negative', "isn't … (formal)", 'ではありません'),
    form('deshita', 'Polite past', 'was … (polite)', 'でした'),
    form('dewaarimasendeshita', 'Polite past negative', "wasn't … (formal)", 'ではありませんでした'),
  ];
}

/**
 * All forms of a word, basic ones first; empty when the word doesn't conjugate or its spelling doesn't
 * end the way its class expects (so no wrong form is ever shown).
 */
export function conjugate(written: string, reading: string, code: string | null): ConjugatedForm[] {
  const forms = regularForms(written, reading, code);
  const regular = code ? REGULAR_CLASS[code] : undefined;
  if (regular) {
    const expected = new Map(regularForms(written, reading, regular).map((f) => [f.key, f.reading]));
    return forms.map((f) => (expected.has(f.key) && expected.get(f.key) !== f.reading ? { ...f, irregular: true } : f));
  }
  // する and 来る themselves: every form but the dictionary form is irregular.
  if (code === 'vk' || (code === 'vs-i' && reading === 'する')) {
    return forms.map((f) => (f.key === 'dictionary' ? f : { ...f, irregular: true }));
  }
  return forms;
}

/** Classes with exceptions, and the regular class whose forms they are compared with. */
const REGULAR_CLASS: Record<string, string> = {
  'v5k-s': 'v5k',
  'v5r-i': 'v5r',
  v5aru: 'v5r',
  'v5u-s': 'v5u',
  'v1-s': 'v1',
  'adj-ix': 'adj-i',
};

function regularForms(written: string, reading: string, code: string | null): ConjugatedForm[] {
  if (!code) return [];
  const word = spelled(written, reading);
  if (code === 'adj-i' || code === 'adj-ix') return iAdjectiveForms(word, code) ?? [];
  if (code === 'adj-na') return naAdjectiveForms(word);
  if (code === NOUN_CODE) return nounForms(word);
  const stems = verbStems(word, code);
  if (!stems) return [];
  const forms = verbForms(stems);
  // A noun + する is listed by its noun; its forms start with the する verb.
  return code === 'vs' ? forms.map((f) => (f.key === 'dictionary' ? { ...f, label: 'With する' } : f)) : forms;
}

/**
 * The part of a form that stays like the dictionary word and the part that changed or was added:
 * 書く -> 書かない is 書 + かない; 静か -> 静かな is 静か + な.
 */
export function splitForm(dictionary: string, form: string): { stem: string; ending: string } {
  const a = Array.from(dictionary);
  const b = Array.from(form);
  let shared = 0;
  while (shared < a.length && shared < b.length && a[shared] === b[shared]) shared += 1;
  return { stem: b.slice(0, shared).join(''), ending: b.slice(shared).join('') };
}
