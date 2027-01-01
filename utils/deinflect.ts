import { conjugate, GODAN_LEANING_SURU } from '@/utils/conjugation';

/**
 * Undoes conjugation: 食べられなかった -> 食べる (ru-verb) via potential / passive -> negative -> past.
 * Used by the sentence breakdown to find dictionary words inside conjugated text.
 *
 * The rules are generated from utils/conjugation.ts (each form of a template verb or adjective becomes
 * "replace this ending with the dictionary ending"), plus a few patterns the table doesn't show
 * (〜ている, 〜てしまう, 〜ながら, 〜ずに ...). A rule knows what its form conjugates like, so rules chain:
 * 書かなかった -> 書かない (an い-adjective-like form) -> 書く.
 */

/** A conjugation class (a words.conjugation code) or what a form inflects like; 'final' forms don't inflect. */
type FormType = string;

interface Rule {
  from: string;
  to: string;
  /** What the form being undone inflects like; 'final' only matches the text as written. */
  inType: FormType;
  /** The class of the result. */
  outType: string;
  label: string;
}

export interface Deinflection {
  /** The candidate dictionary form. */
  term: string;
  /** Its conjugation class, or null when nothing was undone (any word matches). */
  type: string | null;
  /** Steps from the dictionary form to the text, e.g. ['Potential / passive', 'Negative', 'Past']. */
  steps: string[];
}

/**
 * Template words per class, written in kana (and 来る with its kanji, whose reading changes; the vs-s verbs with
 * theirs, which decides their forms), with the forms whose rules the template leaves out.
 */
const TEMPLATES: [code: string, word: string, reading?: string, skip?: string[]][] = [
  ['v1', 'たべる'],
  ['v1-s', 'くれる'],
  ['v5u', 'かう'],
  ['v5k', 'かく'],
  ['v5g', 'およぐ'],
  ['v5s', 'はなす'],
  ['v5t', 'まつ'],
  ['v5n', 'しぬ'],
  ['v5b', 'あそぶ'],
  ['v5m', 'よむ'],
  ['v5r', 'かえる'],
  ['v5k-s', 'いく'],
  ['v5r-i', 'ある'],
  ['v5aru', 'くださる'],
  ['v5u-s', 'とう'],
  ['vk', 'くる'],
  ['vk', '来る', 'くる'],
  ['vs-i', 'する'],
  // vs-s: 関しない, 関しよう, 関せよ, 関しうる; 愛さない, 愛せる for every vs-s verb, as before (発さず is in the
  // corpus too). 愛そう only for the godan-leaning verbs (below): 熱そう is 熱い "looks hot", not 熱する.
  ['vs-s', '関する', 'かんする'],
  ['vs-s', '愛する', 'あいする', ['volitional']],
  ['vz', 'しんずる'],
  ['adj-i', 'たかい'],
  ['adj-ix', 'いい'],
  ['adj-na', 'しずか'],
];

/** What each conjugated form itself inflects like (so rules can chain); everything else is final. */
const FORM_TYPES: Record<string, FormType> = {
  nai: 'adj-i',
  tai: 'adj-i',
  kunai: 'adj-i',
  janai: 'adj-i',
  potential: 'v1',
  passive: 'v1',
  causative: 'v1',
  teiru: 'v1',
  sugiru: 'v1',
  kunaru: 'v5r',
  ninaru: 'v5r',
  sou: 'adj-na',
  te: 'te',
  kute: 'te',
  de: 'te',
};

/** Kansai and western ておる as とる (しとる: is doing). */
export const KANSAI_TORU = 'とる: is …ing (Kansai ている)';
/** Kobe's とう for ている (しとう), kept to the end of a phrase in utils/sentence.ts. */
export const KANSAI_TOU = 'とう: is …ing (Kansai ている)';
/** The Kansai negative へん / ひん (行かへん, 見いひん, せえへん). */
export const KANSAI_NEGATIVE = 'へん: not (Kansai ない)';
/** The light Kansai honorific はる after the negative or ます-stem (行かはる, 言わはる). */
export const KANSAI_HARU = 'はる: does, honorific (Kansai なさる)';
/** The る of a verb said as ん before の / な / だ (分かんの, 触んな, 何すんだ). */
export const RU_AS_N = 'ん: dictionary form (casual る)';
/** ていく with the い dropped (持ってく, 持ってった). */
export const TE_KU = 'てく: … and go (casual ていく)';
/** The Kansai past that explains, かったんだ said かってん (ぶれへんかってん, よかってん). */
export const KANSAI_KATTEN = 'かってん: was, explaining (Kansai かったんだ)';
/** An い-adjective's stem cut off with っ, exclaiming (暗っ, すごっ, 若っ). */
export const ADJECTIVE_CUT = 'っ: how …! (the stem, exclaiming)';
/** てる said てっ before から (待ってっから). */
export const TE_TTE = 'てっ: is …ing (casual てる)';
/** A godan verb's short causative す in speech (書かして, 笑わす: 書かせて, 笑わせる). */
export const SHORT_CAUSATIVE = 'す: make / let (casual せる)';
/** The volitional with its う dropped (行こ, 帰ろ, 行こか). */
export const VOLITIONAL_CLIPPED = "Let's / I'll, う dropped (casual)";
/** The western よる after the ます-stem, an action going on (しよる, しよんねん: している), docs/breakdown.md 7.6.8. */
export const KANSAI_YORU = 'よる: is …ing (Kansai ている)';
/** A rough い-adjective whose い is said え after its kanji (痛え: 痛い), kept to some places by utils/sentence.ts. */
export const ROUGH_KANJI_E = 'え: an い-adjective (rough い)';
/** A rough い-adjective whose -ui is said -ii (わりい: 悪い, さみい: 寒い), kept to some places by utils/sentence.ts. */
export const ROUGH_UI = 'いい: an い-adjective (rough うい)';

/**
 * Spoken nouns written in katakana whose dictionary word is another spelling (docs/breakdown.md 7.4): the text as written, the
 * dictionary word it stands for and the label. They stand only as a whole run of katakana (`SPOKEN_NOUN_LABELS`, utils/sentence.ts),
 * and only in katakana: in hiragana おかん is also 悪寒 "a chill".
 */
export const SPOKEN_NOUNS: readonly { written: string; term: string; label: string }[] = [
  { written: 'オカン', term: 'お母さん', label: 'オカン: mom (Kansai お母さん)' },
  { written: 'オトン', term: 'お父さん', label: 'オトン: dad (Kansai お父さん)' },
];
/** The labels of `SPOKEN_NOUNS`, for the places utils/sentence.ts keeps them to. */
export const SPOKEN_NOUN_LABELS: ReadonlySet<string> = new Set(SPOKEN_NOUNS.map((noun) => noun.label));

/** Patterns after a verb's ます-stem (書き + ながら), as [ending, inflects like, label]. */
const MASU_STEM: [string, FormType, string][] = [
  ['ながら', 'final', 'ながら: while …ing'],
  ['なさい', 'final', 'なさい: do … (instruction)'],
  ['すぎる', 'v1', 'すぎる: too much'],
  ['やすい', 'adj-i', 'やすい: easy to'],
  ['にくい', 'adj-i', 'にくい: hard to'],
  ['そう', 'adj-na', 'そう: looks like it will'],
  // Rough contempt for what someone does (言ってきやがって, 舐めやがって).
  ['やがる', 'v5r', 'やがる: dares to … (rough, contempt)'],
  // The light Kansai honorific (行きはる; also after the negative stem, below).
  ['はる', 'v5r', KANSAI_HARU],
  ['よる', 'v5r', KANSAI_YORU],
];

/**
 * "Must": after the plain negative (起きない -> 起きなければならない). The ones ending in ない inflect as it does
 * (戻らないといけなくて, 行かなければならなかった); the polite ones end the form.
 */
const MUST_ENDINGS: string[] = [
  'なければならない',
  'なければなりません',
  'なければいけない',
  'なければいけません',
  'なくてはいけない',
  'なくてはいけません',
  'なくてはならない',
  'なきゃいけない',
  'なくちゃいけない',
  'なきゃならない',
  'なくちゃならない',
  // ないと + いけない / ならない / だめ: the spoken "must" (戻らないといけない, 行かないとだめ).
  'ないといけない',
  'ないといけません',
  'ないとならない',
  'ないとだめ',
  'ないとダメ',
  // Kansai: 言わなあかん, 行かんとあかん (あかん: no good).
  'なあかん',
  'んとあかん',
];

/** The step of "must" (起きなければならない, 戻らないといけない). */
const MUST = 'なければならない: must';

/** The step of ざる, ず's form before a noun (〜ざるを得ない). */
export const ZARU = 'ざる: not (written style, before a noun)';
/** The step of 〜ざるを得ない (行かざるを得ない). */
export const ZARU_WO_ENAI = "ざるを得ない: can't help but … (written style)";

/** Patterns after the negative stem (書か + ずに). */
const NAI_STEM: [string, FormType, string][] = [
  ['ずに', 'final', 'ずに: without …ing'],
  ['ず', 'final', 'ず: not (written style)'],
  ['ぬ', 'final', 'ぬ: not (older style, songs)'],
  ['なきゃ', 'final', 'なきゃ: must (casual)'],
  ['なくちゃ', 'final', 'なくちゃ: must (casual)'],
  // ず before a noun, written style (見ざる), and in 〜ざるを得ない "can't help but" (行かざるをえなかった).
  ['ざる', 'final', ZARU],
  ['ざるを得ない', 'adj-i', ZARU_WO_ENAI],
  ['ざるをえない', 'adj-i', ZARU_WO_ENAI],
  // Kyoto's はる after the negative stem (行かはる, 言わはる).
  ['はる', 'v5r', KANSAI_HARU],
  ['よる', 'v5r', KANSAI_YORU],
];

/** The step of ん for ない (思わん, 知らん, 見ん, せん): the older or western negative. */
export const NN_NEGATIVE = 'ん: not (casual ない)';
/** The step of the potential with ら dropped (信じれる, 見れない, 来れる). */
export const RANUKI = 'Potential (can, ら dropped)';
/** The step of ていらっしゃる with the い dropped (してらっしゃる). */
export const TERASSHARU = 'てらっしゃる: is …ing, honorific (casual ていらっしゃる)';

/** The step of ちまう, the rough てしまう (潰れちまえ). */
export const CHIMAU = 'ちまう: completely (rough てしまう)';


/** Helpers after the て-form, as [after て, after で, inflects like, label]. */
const TE_HELPERS: [string, string, FormType, string][] = [
  ['ている', 'でいる', 'v1', 'ている: is …ing / has …'],
  ['てる', 'でる', 'v1', 'てる: is …ing (casual ている)'],
  // てる before の / だ in fast speech: 何してんの.
  ['てん', 'でん', 'final', 'てる: is …ing (casual ている)'],
  // and before から: 待ってっから, なめてっから (utils/sentence.ts keeps it there).
  ['てっ', 'でっ', 'final', TE_TTE],
  // ていらっしゃる with the い dropped, as ている -> てる: 何をしてらっしゃるの, してらっしゃい.
  ['てらっしゃる', 'でらっしゃる', 'v5aru', TERASSHARU],
  ['てしまう', 'でしまう', 'v5u', 'てしまう: completely / regrettably'],
  ['ちゃう', 'じゃう', 'v5u', 'ちゃう: completely (casual てしまう)'],
  // The rougher ちまう: 潰れちまえ, 死んじまった, しちまう.
  ['ちまう', 'じまう', 'v5u', CHIMAU],
  ['ておく', 'でおく', 'v5k', 'ておく: in advance'],
  ['とく', 'どく', 'v5k', 'とく: in advance (casual ておく)'],
  // ておいで "come …" said fast: 帰っといで (docs/breakdown.md 7.6.8).
  ['といで', 'どいで', 'final', 'といで: come … (casual ておいで)'],
  ['てある', 'である', 'v5r-i', 'てある: has been done'],
  ['てみる', 'でみる', 'v1', 'てみる: try …ing'],
  ['てくる', 'でくる', 'vk', 'てくる: … and come / starts to'],
  ['ていく', 'でいく', 'v5k-s', 'ていく: … and go / goes on'],
  ['てゆく', 'でゆく', 'v5k-s', 'ていく: … and go / goes on'],
  ['てもらう', 'でもらう', 'v5u', 'てもらう: have someone …'],
  ['てくれる', 'でくれる', 'v1-s', 'てくれる: someone … for me'],
  ['てあげる', 'であげる', 'v1', 'てあげる: … for someone'],
  ['てほしい', 'でほしい', 'adj-i', 'てほしい: want someone to …'],
  ['てください', 'でください', 'final', 'てください: please …'],
  ['てもいい', 'でもいい', 'final', 'てもいい: may …'],
  ['てはいけない', 'ではいけない', 'final', 'てはいけない: must not …'],
  ['てはいけません', 'ではいけません', 'final', 'てはいけない: must not …'],
  ['ちゃいけない', 'じゃいけない', 'final', 'てはいけない: must not …'],
  ['ちゃだめ', 'じゃだめ', 'final', 'てはいけない: must not …'],
  ['ちゃダメ', 'じゃダメ', 'final', 'てはいけない: must not …'],
  // ていく with the い dropped: 持ってく, 持ってった (casual).
  ['てく', 'でく', 'v5k-s', TE_KU],
  // Kansai and western speech: ておる as とる (しとる, 待っとる), in Kobe とう (しとう); utils/sentence.ts keeps とう to the end
  // of a phrase. てはる: is …ing, the light Kansai honorific (言うてはる).
  ['とる', 'どる', 'v5r', KANSAI_TORU],
  ['とう', 'どう', 'final', KANSAI_TOU],
  ['てはる', 'ではる', 'v5r', 'てはる: is …ing, honorific (Kansai ていらっしゃる)'],
  // ては in speech: 逃げちゃ (ダメだ), 飲んじゃ.
  ['ちゃ', 'じゃ', 'final', 'ちゃ: if … (casual ては)'],
  ['ちゃあ', 'じゃあ', 'final', 'ちゃ: if … (casual ては)'],
  ['ても', 'でも', 'final', 'ても: even if …'],
];

/**
 * Learner labels for the forms of utils/conjugation.ts used as steps. Past negatives are left out: they
 * chain as Negative -> Past, which shows how they are built.
 */
const STEP_LABELS: Record<string, string> = {
  masu: 'Polite',
  masen: 'Polite negative',
  mashita: 'Polite past',
  masendeshita: 'Polite past negative',
  mashou: "Let's (polite)",
  nai: 'Negative',
  ta: 'Past',
  te: 'て-form',
  tai: 'Want to',
  volitional: "Let's / I'll",
  potential: 'Potential (can)',
  passive: 'Passive',
  causative: 'Causative (make / let)',
  tara: 'たら: if / when',
  ba: 'ば: if',
  imperative: 'Command',
  desu: 'Polite',
  kunai: 'Negative',
  katta: 'Past',
  kute: 'て-form',
  ku: 'Adverb (く)',
  kunaidesu: 'Polite negative',
  kattadesu: 'Polite past',
  kunaru: 'Becomes',
  kereba: 'ば: if',
  kattara: 'たら: if / when',
  sou: 'そう: looks',
  sugiru: 'すぎる: too',
  sa: 'さ: …ness (noun)',
  da: 'だ: is',
  na: 'な: before a noun',
  janai: 'Negative',
  datta: 'Past',
  de: 'で: … and',
  ni: 'に: adverb',
  dewaarimasen: 'Polite negative',
  deshita: 'Polite past',
  // ではありませんでした can't chain (ありません is no adjective): its own step, as the verbs' ませんでした.
  dewaarimasendeshita: 'Polite past negative',
  ninaru: 'Becomes',
  nara: 'なら: if',
  dattara: 'たら: if / when',
};

/**
 * "replace `form`'s ending with `base`'s": strips the longest shared beginning, keeping at least one
 * character of the form (くれる -> くれ becomes れ -> れる; 来る -> 来 becomes 来 -> 来る).
 */
function suffixRule(base: string, form: string): { from: string; to: string } | null {
  let shared = 0;
  while (shared < base.length && shared < form.length && base[shared] === form[shared]) shared += 1;
  if (shared === form.length) shared -= 1;
  const from = form.slice(shared);
  return from ? { from, to: base.slice(shared) } : null;
}

/** The step of past + って (言ったって): "even if", the casual ても. */
export const TATTE = 'たって: even if … (casual ても)';
/** The step of んない for らない (わかんない). */
export const NNAI = 'んない: not (casual らない)';
/** The step of past + ろう or ろ (分かったろ): the casual ただろう. */
export const TARO = 'たろう: probably …, right? (casual ただろう)';
/** The step of an い-adjective's old き before a noun (思しき, 良き). */
export const OLD_ATTRIBUTIVE = 'き: before a noun (old い)';
/** The step of an い-adjective's old adverb (近う, 早う, 美しゅう). */
export const OLD_ADVERB = 'う: adverb (old く)';
/** The step of ば said fast: `said` for `long` (見りゃ for 見れば, 言や for 言えば). */
export const baSaidFast = (said: string, long: string) => `${said}: if (casual ${long})`;
/** Every label of ば said fast. */
export const BA_SAID_FAST: readonly string[] = ['りゃ', 'りゃあ'].map((s) => baSaidFast(s, 'れば')).concat(['や', 'やあ'].map((s) => baSaidFast(s, 'えば')));

function buildRules(): Rule[] {
  const rules = new Map<string, Rule>();
  const add = (rule: Rule) => {
    const key = `${rule.from}|${rule.to}|${rule.inType}|${rule.outType}`;
    const existing = rules.get(key);
    // くれ, いらっしゃい: the order and the ます-stem look alike, and said on their own they are the order.
    const both = existing ? [existing.label, rule.label] : [];
    if (both.includes('Command') && both.includes('ます-stem')) existing!.label = 'Command';
    // ru-verbs' potential and passive are the same form.
    else if (existing && existing.label !== rule.label) existing.label = 'Potential / passive';
    else if (!existing) rules.set(key, rule);
  };

  for (const [code, word, reading = word, skip = []] of TEMPLATES) {
    const forms = conjugate(word, reading, code);
    for (const form of forms) {
      const label = STEP_LABELS[form.key];
      if (!label || skip.includes(form.key)) continue;
      const change = suffixRule(word, form.written);
      if (change) add({ ...change, inType: FORM_TYPES[form.key] ?? 'final', outType: code, label });
      // ば said fast: れば as りゃ (見りゃ, すりゃ, 高けりゃ, 殺されてりゃ), and a う-verb's えば as や (言や), each also drawn out
      // with あ (見りゃあ, 言やあ). utils/sentence.ts keeps や to a kanji stem and both behind a word of their own (そりゃ).
      if (form.key === 'ba' || form.key === 'kereba') {
        for (const [long, short] of [['れば', 'りゃ'], ['えば', 'や']]) {
          if (!form.written.endsWith(long) || (short === 'や' && code !== 'v5u')) continue;
          for (const said of [short, `${short}あ`]) {
            const fast = suffixRule(word, form.written.slice(0, -long.length) + said);
            if (fast) add({ ...fast, inType: 'final', outType: code, label: baSaidFast(said, long) });
          }
        }
      }
    }
    const stemOf = (key: string, ending: string) => {
      const found = forms.find((f) => f.key === key)?.written;
      return found?.endsWith(ending) ? found.slice(0, -ending.length) : null;
    };
    const masuStem = stemOf('masu', 'ます');
    const naiStem = stemOf('nai', 'ない');
    const patterns: [string | null, [string, FormType, string][]][] = [
      [masuStem, code.startsWith('adj') ? [] : MASU_STEM],
      [naiStem, code.startsWith('adj') || code === 'v5r-i' ? [] : NAI_STEM],
    ];
    for (const [stem, endings] of patterns) {
      if (stem === null) continue;
      for (const [ending, inType, label] of endings) {
        // する takes せ before ず / ぬ / ざる: せず, せぬ, せざる (not しず). ずる verbs take ぜ, and じ as じる verbs do: 信ぜず, 信じず.
        const before = /^[ずぬざ]/.test(ending) && stem.endsWith(code === 'vz' ? 'じ' : 'し') && (code === 'vz' || code.startsWith('vs'));
        const written = before ? [`${stem.slice(0, -1)}${code === 'vz' ? 'ぜ' : 'せ'}`, ...(code === 'vz' ? [stem] : [])] : [stem];
        for (const w of written) {
          const change = suffixRule(word, w + ending);
          if (change) add({ ...change, inType, outType: code, label });
        }
      }
    }
    // ずる verbs' written command: 信ぜよ (as well as 信じろ).
    if (code === 'vz' && naiStem?.endsWith('じ')) {
      const change = suffixRule(word, `${naiStem.slice(0, -1)}ぜよ`);
      if (change) add({ ...change, inType: 'final', outType: code, label: STEP_LABELS.imperative });
    }
    // "Can" of the vs-s verbs, also written し得る and inflected as しえる: 関しうる, 関し得ない, 関しえない.
    const canForm = forms.find((f) => f.key === 'potential')?.written;
    if (code === 'vs-s' && canForm?.endsWith('しうる')) {
      for (const can of ['し得る', 'しえる']) {
        const change = suffixRule(word, `${canForm.slice(0, -3)}${can}`);
        if (change) add({ ...change, inType: 'v1', outType: code, label: STEP_LABELS.potential });
      }
    }
    // The ます-stem on its own: 見に行く, 書き終わる. ru-verbs' stem is the verb without る, which no
    // ending rule can describe, so it is a rule with an empty ending.
    if (masuStem !== null && !code.startsWith('adj')) {
      const change = code === 'v1' ? { from: '', to: 'る' } : suffixRule(word, masuStem);
      if (change) add({ ...change, inType: 'final', outType: code, label: 'ます-stem' });
    }
    // Past + り: 食べたり飲んだり (doing things like eating and drinking).
    const past = forms.find((f) => f.key === 'ta')?.written;
    if (past) {
      const change = suffixRule(word, `${past}り`);
      if (change) add({ ...change, inType: 'final', outType: code, label: 'たり: things like …ing' });
      // Past + って in speech: 言ったって, 泣いたって, 読んだって (even if, the casual ても). 行ったって言ってた is the
      // past quoted; utils/sentence.ts keeps that split (`quotedPast`).
      const tatte = suffixRule(word, `${past}って`);
      if (tatte) add({ ...tatte, inType: 'final', outType: code, label: TATTE });
    }
    // The volitional with its う dropped (行こ, 帰ろ, 行こか, 乾杯しよ) or said as っ before か (しよっか, 行こっか, 行ってこよっかな);
    // utils/sentence.ts keeps each to its place.
    const volitional = forms.find((f) => f.key === 'volitional')?.written;
    if (volitional?.endsWith('う') && !code.startsWith('adj')) {
      for (const clipped of ['', 'っ']) {
        const change = suffixRule(word, volitional.slice(0, -1) + clipped);
        if (change) add({ ...change, inType: 'final', outType: code, label: VOLITIONAL_CLIPPED });
      }
    }
    // Past + ろう, the past's own "probably", and its clipped ろ in speech: 分かったろ, 殺してたろ, 高かったろう (= ただろう).
    const anyPast = past ?? forms.find((f) => f.key === 'katta')?.written;
    // An い-adjective's past + り, and so every negative's (見てなかったり, 使わなかったり, 高かったり).
    if (!past && anyPast) {
      const change = suffixRule(word, `${anyPast}り`);
      if (change) add({ ...change, inType: 'final', outType: code, label: 'たり: things like …ing' });
    }
    for (const end of anyPast ? ['ろう', 'ろ'] : []) {
      const change = suffixRule(word, `${anyPast}${end}`);
      if (change) add({ ...change, inType: 'final', outType: code, label: TARO });
    }
    // い-adjectives' old forms, still met in set phrases and period speech: き before a noun (思しき, 良き, 亡き), and the
    // adverb's く as う (近う寄れ, 早う, 美しゅう; also before ございます). utils/sentence.ts keeps both to spans a word
    // of its own doesn't explain, き before a noun or a kanji and う after a kanji.
    if (code === 'adj-i') {
      // The stem cut off with っ, exclaiming (暗っ, すごっ); utils/sentence.ts keeps it to the end of a phrase.
      add({ from: 'っ', to: 'い', inType: 'final', outType: code, label: ADJECTIVE_CUT });
      add({ from: 'き', to: 'い', inType: 'final', outType: code, label: OLD_ATTRIBUTIVE });
      add({ from: 'う', to: 'い', inType: 'final', outType: code, label: OLD_ADVERB });
      // The old presumptive かろう (高かろう, うまかろう: surely …), and the て-form with っ (届かなくって, 早くって; 7.6.8).
      add({ from: 'かろう', to: 'い', inType: 'final', outType: code, label: 'かろう: surely … (old だろう)' });
      add({ from: 'くって', to: 'い', inType: 'final', outType: code, label: 'くって: and / because (casual くて)' });
      // Rough: 痛え (痛い), the い said え after the kanji; わりい (悪い), -うい said -いい (7.6.8). utils/sentence.ts places both.
      add({ from: 'え', to: 'い', inType: 'final', outType: code, label: ROUGH_KANJI_E });
      for (const [said, plain] of [['りい', 'るい'], ['みい', 'むい'], ['じい', 'ずい'], ['ちい', 'つい']]) {
        add({ from: said, to: plain, inType: 'final', outType: code, label: ROUGH_UI });
      }
      add({ from: 'しゅう', to: 'しい', inType: 'final', outType: code, label: OLD_ADVERB });
    }
    // The potential with ら dropped (ら抜き): 信じれる, 見れない, 来れる, inflecting like an ichidan verb. Only ichidan
    // verbs and 来る in kanji: これ in kana is "this", and くれる is a word of its own.
    const potential = forms.find((f) => f.key === 'potential')?.written;
    if (potential?.endsWith('られる') && (code === 'v1' || (code === 'vk' && word !== reading))) {
      const ranuki = `${potential.slice(0, -3)}れる`;
      const change = code === 'vk' ? { from: ranuki, to: word } : suffixRule(word, ranuki);
      if (change) add({ ...change, inType: 'v1', outType: code, label: RANUKI });
    }
    // The polite forms of ございます, an expression with no class of its own: 申し訳ございません, ございました.
    if (code === 'v5aru' && masuStem !== null) {
      for (const key of ['masen', 'mashita', 'masendeshita', 'mashou']) {
        const written = forms.find((f) => f.key === key)?.written;
        if (!written?.startsWith(masuStem)) continue;
        add({ from: `ござい${written.slice(masuStem.length)}`, to: 'ございます', inType: 'final', outType: 'exp', label: STEP_LABELS[key] });
        // ございましたら: if there is (質問がございましたら).
        if (key === 'mashita') add({ from: `ござい${written.slice(masuStem.length)}ら`, to: 'ございます', inType: 'final', outType: 'exp', label: STEP_LABELS.tara });
      }
    }
    // Godan short causative-passive: 書かされる (made to write).
    if (code.startsWith('v5') && naiStem !== null && code !== 'v5r-i') {
      const change = suffixRule(word, `${naiStem}される`);
      if (change) add({ ...change, inType: 'v1', outType: code, label: 'Made to (causative passive)' });
      // The short causative in speech, inflecting as a す-verb: 書かして, 笑わしてんの, 謝らしてもらって (書かせて).
      const short = suffixRule(word, `${naiStem}す`);
      if (short) add({ ...short, inType: 'v5s', outType: code, label: SHORT_CAUSATIVE });
    }
  }
  // The godan-leaning vs-s verbs' own forms, for these verbs alone (utils/conjugation.ts): 愛そう, and the godan
  // command 愛せ beside 愛せよ. In kanji and in kana; 感情を害そう ends in 害そう.
  for (const [kanji, kana] of GODAN_LEANING_SURU) {
    const volitional = conjugate(`${kanji}する`, `${kana}する`, 'vs-s').find((f) => f.key === 'volitional');
    for (const [stem, form] of [[kanji, volitional?.written], [kana, volitional?.reading]]) {
      if (form) add({ from: form, to: `${stem}する`, inType: 'final', outType: 'vs-s', label: STEP_LABELS.volitional });
      add({ from: `${stem}せ`, to: `${stem}する`, inType: 'final', outType: 'vs-s', label: STEP_LABELS.imperative });
    }
  }
  for (const [afterTe, afterDe, inType, label] of TE_HELPERS) {
    add({ from: afterTe, to: 'て', inType, outType: 'te', label });
    add({ from: afterDe, to: 'で', inType, outType: 'te', label });
  }
  for (const must of MUST_ENDINGS) {
    add({ from: must, to: 'ない', inType: must.endsWith('ない') ? 'adj-i' : 'final', outType: 'adj-i', label: MUST });
  }
  // Rough spoken negative: 知らねえ, 分かんねー (= 知らない, 分からない).
  for (const rough of ['ねえ', 'ねー', 'ねぇ']) {
    add({ from: rough, to: 'ない', inType: 'final', outType: 'adj-i', label: 'ねえ: not (rough ない)' });
  }
  // らない said fast: わかんない, つまんなかった, わかんねえ (= 分からない). It inflects like the ない it stands for.
  add({ from: 'んない', to: 'らない', inType: 'adj-i', outType: 'adj-i', label: NNAI });
  // ん for ない, the older or western negative: 思わん, 知らん, 見ん, 来ん, せん (しない), and its past 知らんかった. It stands for
  // the ない, so the Negative step follows as for ない. The explanatory ん (行くんだ) never matches: 行くない is no form.
  // utils/sentence.ts keeps it from words of their own (やかん) and the ichidan る said as ん (やめんの).
  // The past goes through the ん form itself ('nn', which no word matches): 知らんかった -> 知らん -> 知らない.
  add({ from: 'んかった', to: 'ん', inType: 'final', outType: 'nn', label: 'Past' });
  for (const inType of ['final', 'nn']) {
    add({ from: 'ん', to: 'ない', inType, outType: 'adj-i', label: NN_NEGATIVE });
    add({ from: 'せん', to: 'しない', inType, outType: 'adj-i', label: NN_NEGATIVE });
    // The Kansai negative: へん after the negative stem (行かへん, 食べへん, 分からへん), ひん after an い-row one (見いひん,
    // いーひん), and する / 来る's own (せえへん, こーへん, けえへん, 来えへん); its past through the ん form (行かへんかった).
    for (const neg of ['へん', 'ひん', 'いひん', 'ぃひん', 'ーひん']) add({ from: neg, to: 'ない', inType, outType: 'adj-i', label: KANSAI_NEGATIVE });
    for (const neg of ['せえへん', 'せーへん', 'せぇへん', 'しいひん', 'しーひん']) add({ from: neg, to: 'しない', inType, outType: 'adj-i', label: KANSAI_NEGATIVE });
    for (const neg of ['こーへん', 'こえへん', 'けえへん', 'けーへん', 'きいひん', 'きーひん']) add({ from: neg, to: 'こない', inType, outType: 'adj-i', label: KANSAI_NEGATIVE });
    for (const neg of ['来えへん', '来ぇへん', '来ーへん', '来へん', '来いひん']) add({ from: neg, to: '来ない', inType, outType: 'adj-i', label: KANSAI_NEGATIVE });
  }
  // The Kansai negative's く and ん's, as ない's (見えへんくなる, 分からんくて: 見えなくなる, 分からなくて; 7.6.8): the adjective's own
  // rules leave 見えへんい, 分からんい.
  for (const neg of ['へんい', 'ひんい']) add({ from: neg, to: 'ない', inType: 'adj-i', outType: 'adj-i', label: KANSAI_NEGATIVE });
  add({ from: 'んい', to: 'ない', inType: 'adj-i', outType: 'adj-i', label: NN_NEGATIVE });
  // The Kansai past that explains: かってん for かったんだ (ぶれへんかってん, よかってん).
  add({ from: 'んかってん', to: 'ん', inType: 'final', outType: 'nn', label: KANSAI_KATTEN });
  add({ from: 'かってん', to: 'い', inType: 'final', outType: 'adj-i', label: KANSAI_KATTEN });
  // すいません's past, as すみません's (すいませんでした).
  add({ from: 'いませんでした', to: 'いません', inType: 'final', outType: 'exp', label: STEP_LABELS.masendeshita });
  // ん's past + ら: if not (応えられんかったら, 行かへんかったら).
  add({ from: 'んかったら', to: 'ん', inType: 'final', outType: 'nn', label: STEP_LABELS.tara });
  // A verb's る said as ん before の, な, だ (分かんの, 触んな, 何すんだ, やめんの); utils/sentence.ts keeps it to those places.
  for (const outType of ['v1', 'v5r', 'vk', 'vs-i']) add({ from: 'ん', to: 'る', inType: 'final', outType, label: RU_AS_N });
  // Rough い-adjectives: うるせえ (うるさい), すげー (すごい), やべえ (やばい), 食いてえ (食いたい). The ending's vowels run
  // together into a long え. ね is left to the ねえ rule above: negatives are known by its label. え itself is left out
  // (ええ is "yes"), and so are kanji stems (凄え, 痛え): no kana to read the vowel from. もい is left out: おめー is お前.
  const E_ROW = 'けげせぜてでべぺめれ';
  const A_ROW = 'かがさざただばぱまら';
  const O_ROW = 'こごそぞとどぼぽ ろ';
  for (let i = 0; i < E_ROW.length; i += 1) {
    for (const long of ['え', 'ー', 'ぇ']) {
      for (const before of [A_ROW[i], O_ROW[i]].filter((k) => k !== ' ')) {
        add({ from: `${E_ROW[i]}${long}`, to: `${before}い`, inType: 'final', outType: 'adj-i', label: `${E_ROW[i]}${long}: an い-adjective (rough ${before}い)` });
      }
    }
  }
  // みてえ is the rough みたい ("like"), which has no conjugation class.
  for (const long of ['え', 'ー', 'ぇ']) {
    add({ from: `みて${long}`, to: 'みたい', inType: 'final', outType: 'any', label: `みて${long}: like (rough みたい)` });
  }
  // よい and ない insert さ: 良さそう, なさすぎる.
  add({ from: 'さそう', to: 'い', inType: 'adj-na', outType: 'adj-i', label: 'そう: looks' });
  add({ from: 'さすぎる', to: 'い', inType: 'v1', outType: 'adj-i', label: 'すぎる: too' });
  // い-adjectives' formal negative: 高くありません(でした).
  add({ from: 'くありません', to: 'い', inType: 'final', outType: 'adj-i', label: 'Polite negative' });
  add({ from: 'くありませんでした', to: 'い', inType: 'final', outType: 'adj-i', label: 'Polite past negative' });
  return [...rules.values()];
}

const RULES = buildRules();
/** Rules by the last character of their ending, so each text only checks rules that can match. */
const RULES_BY_LAST = new Map<string, Rule[]>();
/** Rules with an empty ending (the ru-verb stem) apply to any text. */
const ANY_TEXT_RULES: Rule[] = [];
for (const rule of RULES) {
  if (!rule.from) {
    ANY_TEXT_RULES.push(rule);
    continue;
  }
  const last = rule.from.slice(-1);
  RULES_BY_LAST.set(last, [...(RULES_BY_LAST.get(last) ?? []), rule]);
}

const MAX_STEPS = 7;
/** Spoken forms that utils/sentence.ts keeps to some places only (docs/breakdown.md 7.6.7). */
export const PLACED_SPOKEN: ReadonlySet<string> = new Set([
  RU_AS_N,
  ...SPOKEN_NOUN_LABELS,
  KANSAI_TOU,
  KANSAI_NEGATIVE,
  KANSAI_HARU,
  VOLITIONAL_CLIPPED,
  TE_KU,
  ADJECTIVE_CUT,
  SHORT_CAUSATIVE,
  KANSAI_YORU,
  ROUGH_KANJI_E,
  ROUGH_UI,
  TE_TTE,
]);
/** Steps made from a verb's ます-stem. */
const MASU_BASED: ReadonlySet<string | undefined> = new Set([
  'ます-stem',
  ...MASU_STEM.map(([, , label]) => label),
  ...['masu', 'masen', 'mashita', 'masendeshita', 'mashou'].map((key) => STEP_LABELS[key]),
]);

/**
 * Every way `text` could be a conjugated form: candidate dictionary forms with their class and the
 * steps that lead to the text. Always includes `text` itself (type null). Candidates are not checked
 * against the dictionary.
 */
export function deinflect(text: string): Deinflection[] {
  const results: Deinflection[] = [{ term: text, type: null, steps: [] }];
  const seen = new Set([`${text}|`]);
  const spokenNoun = SPOKEN_NOUNS.find((noun) => noun.written === text);
  if (spokenNoun) results.push({ term: spokenNoun.term, type: 'any', steps: [spokenNoun.label] });
  for (let i = 0; i < results.length; i += 1) {
    const current = results[i];
    if (current.steps.length >= MAX_STEPS) continue;
    for (const rule of [...(RULES_BY_LAST.get(current.term.slice(-1)) ?? []), ...ANY_TEXT_RULES]) {
      if (current.type !== null && current.type !== rule.inType) continue;
      if (!current.term.endsWith(rule.from) || current.term.length === rule.from.length && rule.to === '') continue;
      const term = current.term.slice(0, current.term.length - rule.from.length) + rule.to;
      // ある's negative is ない: あらない is never a word (あんない is あんな + い…, not ある + んない).
      if (/[あ有在]らない$/.test(term)) continue;
      // "Must" needs a verb before it: なければならなかった alone is not ある's.
      if (rule.label === MUST && term === 'ない') continue;
      // じゃん is "isn't it?" (静かじゃん), not じゃない's negative; くん is 君 (田中くん).
      if (rule.label === NN_NEGATIVE && /(じゃ|く)な(い|かった)$/.test(term)) continue;
      // てく's ます-stem is てくる's (言ってきやがって, 持ってきます: come, not go); とる's is a word's (もんどり, not もんで + とる).
      if ((rule.label === TE_KU || rule.label === KANSAI_TORU) && MASU_BASED.has(current.steps[0])) continue;
      // へん / ひん alone are no negative (変, 辺, 品): it needs a verb's stem before it.
      if (rule.label === KANSAI_NEGATIVE && term === 'ない') continue;
      const steps = [rule.label, ...current.steps];
      // A spoken form kept only in some places (utils/sentence.ts) never hides the standard way to the same word (書かせ is
      // the causative's stem as well as 書かす's command).
      const key = `${term}|${rule.outType}${steps.some((step) => PLACED_SPOKEN.has(step)) ? '|spoken' : ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({ term, type: rule.outType, steps });
    }
  }
  return results;
}

/** Codes of a class that a deinflected type matches (行く is v5k-s but takes the regular v5k rules too). */
export function matchesConjugation(type: string | null, code: string | null): boolean {
  // 'any': a rule whose result is a word without a conjugation class (みてえ -> みたい).
  if (type === null || type === 'any') return true;
  // 'exp': an expression with no class (ございません -> ございます).
  if (type === 'exp') return code === null;
  if (code === null || type === 'te' || type === 'final') return false;
  if (type === code) return true;
  // って is the て-form of 行く alone: なって is no 泣く, きって no 聞いて. (The うて of 問う is Kansai for every う-verb: 言うて.)
  if (type === 'v5k-s') return false;
  if (/^v5./.test(type) && code.startsWith(type.slice(0, 3))) return true; // v5k ~ v5k-s, v5r ~ v5r-i / v5aru
  if (type === 'v5r' && code === 'v5aru') return true;
  if (type === 'v1' && code === 'v1-s') return true;
  if (type === 'adj-i' && code === 'adj-ix') return true;
  if (type === 'vs-i' && code === 'vs-s') return true;
  // 普通 (の-adjective) still takes だ, じゃない, だった, に like a な-adjective.
  if (type === 'adj-na' && code === 'adj-no') return true;
  return false;
}

/** Every step label the rules produce (grammar patterns refer to them). */
export const STEP_LABELS_IN_USE: ReadonlySet<string> = new Set(RULES.map((rule) => rule.label));
