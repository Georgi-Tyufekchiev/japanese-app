import { baSaidFast, KANSAI_HARU, KANSAI_NEGATIVE, KANSAI_TOU, KANSAI_YORU, NN_NEGATIVE, NNAI, OLD_ADVERB, OLD_ATTRIBUTIVE, RANUKI, ROUGH_KANJI_E, ROUGH_UI, RU_AS_N, SHORT_CAUSATIVE, SPOKEN_NOUNS, TATTE, TE_KU, TE_TTE, TERASSHARU, VOLITIONAL_CLIPPED, ADJECTIVE_CUT } from '@/utils/deinflect';
import { breakDownSentence, type Piece } from '@/utils/sentence';
import type { Morpheme } from '@/utils/parse/lattice';
import type { Word } from '@/types/kanji';
import {
  closesPhrase,
  ENDING_RULES,
  fires,
  KANSAI_COPULA_FORMS,
  keepsMatch,
  LOANWORD_SIGNS,
  loanwordShaped,
  meetsCondition,
  READS_AS_SPEECH,
  ROUGH_MAE,
  roughMae,
  spokenEnding,
  SPAN_PHASES,
  SPEECH_IN_KATAKANA,
  speechContext,
  STRESS_RULES,
  stressedInside,
  copulaAfterPredicate,
  type Condition,
  type EndingContext,
  type FormContext,
  type FormRule,
  type KatakanaRunContext,
  type SpanRule,
  type SpeechContext,
} from '@/utils/spokenForms';

/**
 * The rules that keep a spoken form to the places it stands (docs/breakdown.md 7.6.7) are data (utils/spokenForms.ts): a rule
 * and its conditions. For every condition there are contexts where all hold (the form stands) and contexts where only that
 * one fails (it does not), and the test breaks each condition in turn (always true, always false) to prove those contexts
 * catch it. A new condition without a failing context here fails `every condition has a context where only it fails`.
 */

/** The conditions of the rule that do not hold in a context. */
function failing<C>(rule: FormRule<C>, context: C): string[] {
  return rule.conditions.filter((condition) => !condition.holds(context)).map((condition) => condition.id);
}

/** Runs `check` with the condition's `holds` replaced, and puts it back. */
function withHolds<C, T>(condition: Condition<C>, holds: (context: C) => boolean, check: () => T): T {
  const saved = condition.holds;
  condition.holds = holds;
  try {
    return check();
  } finally {
    condition.holds = saved;
  }
}

interface Cases<C> {
  /** Contexts where the form stands (every condition holds). */
  stands: C[];
  /** Per condition: contexts where only that condition fails. At least two where the condition has more than one way to fail. */
  blocked: Record<string, C[]>;
}

/** The whole check of one table: stands, blocked by exactly the named condition, and each condition caught when broken. */
function checkRule<C>(rule: FormRule<C>, cases: Cases<C>, judge: (context: C) => boolean = (context) => fires(rule, context)): number {
  expect(Object.keys(cases.blocked).sort()).toEqual(rule.conditions.map((condition) => condition.id).sort());
  expect(cases.stands.length).toBeGreaterThan(0);
  for (const context of cases.stands) {
    expect(failing(rule, context)).toEqual([]);
    expect(judge(context)).toBe(true);
  }
  let broken = 0;
  for (const condition of rule.conditions) {
    const blockers = cases.blocked[condition.id];
    expect(blockers.length).toBeGreaterThan(0);
    for (const context of blockers) {
      expect(failing(rule, context)).toEqual([condition.id]);
      expect(judge(context)).toBe(false);
    }
    // Always true: a context made for this condition then stands. Always false: the standing contexts stop standing.
    for (const context of blockers) expect(withHolds(condition, () => true, () => judge(context))).toBe(true);
    for (const context of cases.stands) expect(withHolds(condition, () => false, () => judge(context))).toBe(false);
    broken += 1;
  }
  return broken;
}

// ---------------------------------------------------------------------------------------------------------------------
// Stretches of text
// ---------------------------------------------------------------------------------------------------------------------

type Match = FormContext['matches'][number];
const match = (steps: string[], common?: boolean): Match => ({ match: { word: { common }, steps } });
const own = match([]);

const context = (over: Partial<FormContext> & { tail?: Record<number, string> }): FormContext => {
  const { tail = {}, ...rest } = over;
  const steps = rest.steps ?? [];
  return {
    text: '',
    after: '',
    charBefore: '',
    charAfter: '',
    charBeforeTail: (n: number) => tail[n] ?? '',
    matches: [match([...steps])],
    standsAlone: true,
    analysisReadsTeku: () => false,
    commandOrTeBeforeLast: () => false,
    ownWordInside: () => false,
    steps,
    word: { word: '', conjugation: '', kana: false, usuallyKana: false },
    ...rest,
  };
};
const verb = (conjugation: string, over: Partial<FormContext['word']> = {}): FormContext['word'] => ({ word: '', conjugation, kana: false, usuallyKana: false, ...over });

const TE_E = 'てえ: an い-adjective (rough たい)';
const BA_RYA = baSaidFast('りゃ', 'れば');
const BA_YA = baSaidFast('や', 'えば');
const SPOKEN_NOUN = SPOKEN_NOUNS[0].label;

/** The match a context judges, with the matches of the stretch; `plain` and `rival` add other readings of the stretch. */
const judging = (steps: string[], over: Partial<FormContext> & { others?: Match[]; tail?: Record<number, string> } = {}): FormContext => {
  const { others = [], ...rest } = over;
  return context({ steps, ...rest, matches: rest.matches ?? [match(steps), ...others] });
};

const SPAN_CASES: Record<string, Cases<FormContext>> = {
  'rough-tai': {
    stands: [
      judging([TE_E], { text: 'いてえ', word: verb('adj-i', { word: '痛い' }) }),
      judging(['Want to', TE_E], { text: '食いてえ', word: verb('v5u', { word: '食う' }) }),
      // The long and small-vowel forms of the same ending.
      judging(['てー: an い-adjective (rough たい)'], { text: 'いてー', word: verb('adj-i', { word: '痛い' }) }),
      judging(['てぇ: an い-adjective (rough たい)'], { text: 'いてぇ', word: verb('adj-i', { word: '痛い' }) }),
    ],
    blocked: {
      'first-step-an-adjective-with-kanji': [
        judging([TE_E], { text: 'ねむてえ', word: verb('adj-i', { word: 'ねむたい' }) }),
        judging([TE_E], { text: 'ぬるてえ', word: verb('adj-i', { word: 'ぬるたい' }) }),
      ],
      'second-step-want-to-of-a-godan-verb': [
        judging(['Want to', TE_E], { text: '見てえ', word: verb('v1', { word: '見る' }) }),
        judging(['Causative', TE_E], { text: '食わせてえ', word: verb('v5u', { word: '食う' }) }),
      ],
      'not-deeper-in-the-steps': [
        judging(['Causative', 'Want to', TE_E], { text: '食わせてえ', word: verb('v5u', { word: '食う' }) }),
        judging(['a', 'b', 'c', TE_E], { text: 'x', word: verb('v5u', { word: '食う' }) }),
      ],
    },
  },
  nnai: {
    stands: [judging([NNAI], { text: 'わかんない' }), judging([NNAI], { text: 'わかんない', others: [match([], false)] })],
    blocked: {
      'no-common-word-is-the-text': [judging([NNAI], { text: 'つまんない', others: [own] }), judging([NNAI], { text: 'つまんない', others: [match([], true)] })],
    },
  },
  ranuki: {
    stands: [judging([RANUKI], { text: '見れない' }), judging([RANUKI], { text: '見れない', others: [match(['Negative'], false)] })],
    blocked: {
      'no-common-word-reads-it-without': [judging([RANUKI], { text: 'くれない', others: [match(['Negative'])] }), judging([RANUKI], { text: 'くれない', others: [own] })],
    },
  },
  'nn-negative': {
    stands: [
      judging([NN_NEGATIVE], { text: '思わん', word: verb('v5u') }),
      judging([NN_NEGATIVE], { text: 'せん', charBefore: 'を', word: verb('vs-i'), others: [own] }),
      judging([NN_NEGATIVE], { text: '見ん', word: verb('v1') }),
      judging([NN_NEGATIVE], { text: 'やめん', word: verb('v1') }),
      judging([NN_NEGATIVE], { text: 'いん', word: verb('v5u') }),
      judging([NN_NEGATIVE], { text: '思わん', after: 'の', word: verb('v5u') }),
    ],
    blocked: {
      'not-a-word-of-its-own': [
        judging([NN_NEGATIVE], { text: 'やかん', word: verb('v5k'), others: [own] }),
        judging([NN_NEGATIVE], { text: 'せん', charBefore: '方', word: verb('vs-i'), others: [own] }),
      ],
      'not-the-old-will': [
        judging([NN_NEGATIVE], { text: '言わん', after: 'ばかり', word: verb('v5u') }),
        judging([NN_NEGATIVE], { text: '言わん', after: 'とする', word: verb('v5u') }),
      ],
      'not-masen': [judging([NN_NEGATIVE], { text: '行きません', word: verb('v5k') }), judging([NN_NEGATIVE], { text: '見ません', word: verb('v1') })],
      'on-a-verb': [judging([NN_NEGATIVE], { text: 'はかん', word: verb('adj-i') }), judging([NN_NEGATIVE], { text: 'はかん', word: verb('') })],
      'not-two-kana-of-an-ichidan-verb': [
        judging([NN_NEGATIVE], { text: 'ねん', word: verb('v1') }),
        judging([NN_NEGATIVE], { text: 'いん', word: verb('v1') }),
      ],
      'not-an-ichidan-ru-said-fast': [
        judging([NN_NEGATIVE], { text: 'やめん', after: 'の', word: verb('v1') }),
        judging([NN_NEGATIVE], { text: 'やめん', after: 'です', word: verb('v1') }),
        judging([NN_NEGATIVE], { text: 'やめん', after: 'だ', word: verb('v1') }),
        judging([NN_NEGATIVE], { text: 'やめん', after: 'じゃ', word: verb('v1') }),
        judging([NN_NEGATIVE], { text: 'やめん', after: 'なの', word: verb('v1') }),
        judging([NN_NEGATIVE], { text: 'やめん', after: 'なん', word: verb('v1') }),
      ],
    },
  },
  terassharu: {
    stands: [judging([TERASSHARU], { text: 'してらっしゃる' })],
    blocked: { 'no-word-of-its-own': [judging([TERASSHARU], { text: '行ってらっしゃい', others: [own] }), judging([TERASSHARU], { text: '行ってらっしゃい', others: [match([], false)] })] },
  },
  'old-attributive': {
    stands: [
      judging([OLD_ATTRIBUTIVE], { text: 'なき', charAfter: '花' }),
      judging([OLD_ATTRIBUTIVE], { text: '名なき', charAfter: 'を' }),
      judging([OLD_ATTRIBUTIVE], { text: 'おぼしき', charAfter: 'ム' }),
    ],
    blocked: {
      'no-word-of-its-own': [judging([OLD_ATTRIBUTIVE], { text: 'すき', charAfter: '花', others: [own] }), judging([OLD_ATTRIBUTIVE], { text: 'すき', charAfter: '花', others: [match([], false)] })],
      'kanji-in-the-text-or-a-noun-after': [judging([OLD_ATTRIBUTIVE], { text: 'なき', charAfter: 'を' }), judging([OLD_ATTRIBUTIVE], { text: 'なき', charAfter: '' })],
    },
  },
  'old-adverb': {
    stands: [judging([OLD_ADVERB], { text: '近う', tail: { 1: '近' } }), judging([OLD_ADVERB], { text: '美しゅう' })],
    blocked: {
      'no-word-of-its-own': [judging([OLD_ADVERB], { text: '近う', tail: { 1: '近' }, others: [own] }), judging([OLD_ADVERB], { text: '美しゅう', others: [match([], false)] })],
      'kanji-before-the-う': [judging([OLD_ADVERB], { text: 'ちかう', tail: { 1: 'か' } }), judging([OLD_ADVERB], { text: 'うつくしゅう' })],
    },
  },
  'ba-said-fast': {
    stands: [judging([BA_RYA], { text: 'そりゃ' }), judging([BA_YA], { text: '言や', tail: { 1: '言' } })],
    blocked: {
      'no-word-of-its-own': [judging([BA_RYA], { text: '見りゃ', others: [own] }), judging([BA_YA], { text: '言や', tail: { 1: '言' }, others: [match([], false)] })],
      'り-or-a-kanji-before-it': [judging([BA_YA], { text: 'いや', tail: { 1: 'い' } }), judging([BA_YA], { text: 'あや', tail: { 1: 'あ' } })],
    },
  },
  'spoken-noun': {
    stands: [judging([SPOKEN_NOUN], { text: 'オカン', standsAlone: true })],
    blocked: { 'whole-run-of-katakana': [judging([SPOKEN_NOUN], { text: 'オカン', standsAlone: false })] },
  },
  'ru-as-n': {
    stands: [
      judging([RU_AS_N], { text: '分かん', after: 'の' }),
      judging([RU_AS_N], { text: '触ん', after: 'な' }),
      judging([RU_AS_N], { text: '分かん', after: 'じゃない' }),
      judging([RU_AS_N], { text: '分かん', after: 'ねん' }),
      judging([RU_AS_N], { text: '分かん', after: 'や' }),
      judging([RU_AS_N], { text: 'すん', after: 'の', others: [own] }),
      judging([KANSAI_YORU, RU_AS_N], { text: 'しよん', after: 'ねん' }),
    ],
    blocked: {
      'no-other-reading-unless-する-or-よる': [
        judging([RU_AS_N], { text: '分かん', after: 'の', others: [own] }),
        judging([RU_AS_N], { text: '分かん', after: 'の', others: [match(['Negative'])] }),
      ],
      'before-の-な-じゃ-ねん-や': [
        judging([RU_AS_N], { text: '分かん', after: 'で' }),
        judging([RU_AS_N], { text: '分かん', after: 'なさい' }),
        judging([RU_AS_N], { text: '分かん', after: '' }),
      ],
      'a-kanji-stem-unless-する-or-よる': [
        judging([RU_AS_N], { text: 'すすん', after: 'の' }),
        judging([RU_AS_N], { text: 'わかん', after: 'な' }),
        // よん without the よる step, and the よる step without よん.
        judging([RU_AS_N], { text: 'しよん', after: 'ねん' }),
        judging([KANSAI_YORU, RU_AS_N], { text: 'しるん', after: 'ねん' }),
      ],
    },
  },
  'kansai-yoru': {
    stands: [judging([KANSAI_YORU], { text: '見よる' })],
    blocked: { 'no-other-reading': [judging([KANSAI_YORU], { text: '見よる', others: [own] }), judging([KANSAI_YORU], { text: '見よる', others: [match(['Past'])] })] },
  },
  'rough-kanji-e': {
    stands: [judging([ROUGH_KANJI_E], { text: '痛え', tail: { 1: '痛' } })],
    blocked: {
      'no-other-reading': [judging([ROUGH_KANJI_E], { text: '痛え', tail: { 1: '痛' }, others: [own] }), judging([ROUGH_KANJI_E], { text: '痛え', tail: { 1: '痛' }, others: [match(['Past'])] })],
      'kanji-right-before-the-え': [judging([ROUGH_KANJI_E], { text: 'うれしえ', tail: { 1: 'し' } }), judging([ROUGH_KANJI_E], { text: 'えええ', tail: { 1: 'え' } })],
    },
  },
  'rough-ui': {
    stands: [judging([ROUGH_UI], { text: 'わりい' }), judging([ROUGH_UI], { text: 'わりい', after: 'ね' }), judging([ROUGH_UI], { text: 'わりい', after: '、' })],
    blocked: {
      'no-other-reading': [judging([ROUGH_UI], { text: 'わりい', others: [own] }), judging([ROUGH_UI], { text: 'わりい', others: [match(['Past'])] })],
      'closes-the-phrase': [judging([ROUGH_UI], { text: 'わりい', after: 'と' }), judging([ROUGH_UI], { text: 'わりい', after: 'ばかり' })],
    },
  },
  'kansai-tou': {
    stands: [judging([KANSAI_TOU], { text: 'しとう' }), judging([KANSAI_TOU], { text: 'しとう', after: 'ね' }), judging([KANSAI_TOU], { text: 'しとう', after: 'から' })],
    blocked: { 'closes-the-phrase': [judging([KANSAI_TOU], { text: 'しとう', after: 'まく' }), judging([KANSAI_TOU], { text: 'しとう', after: 'と' })] },
  },
  'te-tte': {
    stands: [judging([TE_TTE], { text: '待ってっ', after: 'から' })],
    blocked: { 'before-から': [judging([TE_TTE], { text: '待ってっ', after: 'と' }), judging([TE_TTE], { text: '待ってっ', after: '' })] },
  },
  'kansai-negative': {
    stands: [judging([KANSAI_NEGATIVE], { text: '書かへん' })],
    blocked: { 'no-other-reading': [judging([KANSAI_NEGATIVE], { text: '書かへん', others: [own] }), judging([KANSAI_NEGATIVE], { text: '書かへん', others: [match(['Past'])] })] },
  },
  'kansai-haru': {
    stands: [judging([KANSAI_HARU], { text: '行かはる' })],
    blocked: { 'no-other-reading': [judging([KANSAI_HARU], { text: '行かはる', others: [own] }), judging([KANSAI_HARU], { text: '行かはる', others: [match(['Past'])] })] },
  },
  'te-ku': {
    stands: [
      judging([TE_KU], { text: '持ってく' }),
      judging([TE_KU], { text: 'もってった' }),
      judging([TE_KU], { text: 'もってったら' }),
      judging([TE_KU], { text: '待ってって', after: '言った', analysisReadsTeku: () => true }),
      judging([TE_KU], { text: '待ってって', after: 'から' }),
    ],
    blocked: {
      'no-other-reading': [judging([TE_KU], { text: '持ってく', others: [own] }), judging([TE_KU], { text: '持ってく', others: [match(['Past'])] })],
      'a-kanji-or-five-kana': [judging([TE_KU], { text: 'もってく' }), judging([TE_KU], { text: 'いってく' })],
      'not-a-quote-って': [judging([TE_KU], { text: '待ってって', after: '言った' }), judging([TE_KU], { text: '待ってって', after: ' 思う' }), judging([TE_KU], { text: '待ってって', after: '。' })],
    },
  },
  'short-causative': {
    stands: [judging(['Past', SHORT_CAUSATIVE, 'て-form'], { text: '書かして' }), judging([SHORT_CAUSATIVE, 'Past'], { text: '書かした' })],
    blocked: {
      'no-other-reading': [judging([SHORT_CAUSATIVE, 'て-form'], { text: '書かして', others: [own] }), judging([SHORT_CAUSATIVE, 'て-form'], { text: '書かして', others: [match(['Past'])] })],
      'a-kanji-stem': [judging([SHORT_CAUSATIVE, 'て-form'], { text: 'いらして' }), judging([SHORT_CAUSATIVE, 'Past'], { text: 'いらした' })],
      'before-て-or-た': [judging([SHORT_CAUSATIVE, 'Negative'], { text: '書かさない' }), judging([SHORT_CAUSATIVE], { text: '書かす' })],
    },
  },
  'volitional-clipped': {
    stands: [
      judging([VOLITIONAL_CLIPPED], { text: '行こ', word: verb('v5k') }),
      judging([VOLITIONAL_CLIPPED], { text: '行こ', after: 'か', word: verb('v5k') }),
      judging([VOLITIONAL_CLIPPED], { text: '行こっ', after: 'か', word: verb('v5k') }),
      judging([VOLITIONAL_CLIPPED], { text: '食べよ', word: verb('v1') }),
      judging([VOLITIONAL_CLIPPED], { text: 'しゃべろ', after: 'か', word: verb('v1', { kana: true }) }),
      judging([VOLITIONAL_CLIPPED], { text: 'おもろ', after: 'ね', word: verb('v5r', { usuallyKana: true }) }),
      judging([VOLITIONAL_CLIPPED], { text: '入れよ', word: verb('v5r') }),
    ],
    blocked: {
      'no-other-reading': [judging([VOLITIONAL_CLIPPED], { text: '行こ', word: verb('v5k'), others: [own] }), judging([VOLITIONAL_CLIPPED], { text: '行こっ', after: 'か', word: verb('v5k'), others: [match(['Past'])] })],
      'っ-only-before-か': [judging([VOLITIONAL_CLIPPED], { text: '行こっ', after: 'と', word: verb('v5k') }), judging([VOLITIONAL_CLIPPED], { text: '行こっ', after: '', word: verb('v5k') })],
      'the-verb-itself': [judging(['Potential', VOLITIONAL_CLIPPED], { text: '行け', word: verb('v5k') }), judging([VOLITIONAL_CLIPPED, 'Past'], { text: '行こた', word: verb('v5k') })],
      'in-kana-only-a-kana-word-of-three': [
        judging([VOLITIONAL_CLIPPED], { text: 'しゃべろ', word: verb('v1', { kana: false }) }),
        judging([VOLITIONAL_CLIPPED], { text: 'いこ', word: verb('v5k', { kana: true, usuallyKana: true }) }),
      ],
      'godan-kanji-stem-or-closing': [
        judging([VOLITIONAL_CLIPPED], { text: '食べよ', after: 'と', word: verb('v1') }),
        judging([VOLITIONAL_CLIPPED], { text: 'しゃべろ', after: 'あ', word: verb('v5r', { kana: true }) }),
      ],
      'not-a-command-or-て-form-and-よ': [
        judging([VOLITIONAL_CLIPPED], { text: '入れよ', word: verb('v5r'), commandOrTeBeforeLast: () => true }),
        judging([VOLITIONAL_CLIPPED], { text: '笑ってよ', word: verb('v5u'), commandOrTeBeforeLast: () => true }),
      ],
    },
  },
  'adjective-cut': {
    stands: [
      judging([ADJECTIVE_CUT], { text: '暗っ' }),
      judging([ADJECTIVE_CUT], { text: '若っ', after: 'って' }),
      judging([ADJECTIVE_CUT], { text: 'すごっ' }),
    ],
    blocked: {
      'no-other-reading': [judging([ADJECTIVE_CUT], { text: '暗っ', others: [own] }), judging([ADJECTIVE_CUT], { text: '暗っ', others: [match(['Past'])] })],
      'closing-or-before-って': [judging([ADJECTIVE_CUT], { text: '暗っ', after: 'と' }), judging([ADJECTIVE_CUT], { text: '暗っ', after: 'まく' })],
      'in-kana-three-kana-not-vowels': [judging([ADJECTIVE_CUT], { text: 'よっ' }), judging([ADJECTIVE_CUT], { text: 'おおっ' }), judging([ADJECTIVE_CUT], { text: 'あいっ' })],
    },
  },
  tatte: {
    stands: [judging([TATTE], { text: '言ったって', after: '仕方ない' }), judging([TATTE], { text: '言ったって', after: '、しょうがない' })],
    blocked: {
      'not-the-past-quoted': [judging([TATTE], { text: '越えたって', after: '。' }), judging([TATTE], { text: '取ったって', after: '言っていた' }), judging([TATTE], { text: '取ったって', after: '  思う' })],
      'no-word-of-its-own-inside': [judging([TATTE], { text: 'いたって', after: '仕方ない', ownWordInside: () => true })],
    },
  },
};

const spanRules = SPAN_PHASES.flatMap((phase) => phase.rules);
const phaseOf = (rule: SpanRule) => SPAN_PHASES.find((phase) => phase.rules.includes(rule))!.rules;

describe('the span rules (utils/spokenForms.ts SPAN_PHASES)', () => {
  it('has cases for every rule and no stray ones', () => {
    expect(Object.keys(SPAN_CASES).sort()).toEqual(spanRules.map((rule) => rule.id).sort());
  });

  it.each(spanRules.map((rule) => [rule.id, rule] as const))('%s: stands where all its conditions hold, and each condition keeps it from standing where it fails', (_id, rule) => {
    const cases = SPAN_CASES[rule.id];
    // The rule applies to the match, and the phase as a whole keeps or drops it.
    for (const stands of cases.stands) expect(rule.applies(stands.steps)).toBe(true);
    for (const blockers of Object.values(cases.blocked)) for (const blocked of blockers) expect(rule.applies(blocked.steps)).toBe(true);
    checkRule(rule, cases, (c) => keepsMatch(phaseOf(rule), c));
  });

  it('judges a match no rule applies to as standing', () => {
    expect(keepsMatch(phaseOf(spanRules[0]), context({ steps: ['Past'], word: verb('v1') }))).toBe(true);
  });

  it('lets the spoken-noun rule alone decide (its other steps are not asked)', () => {
    const spoken = SPAN_PHASES.find((phase) => phase.id === 'spoken')!.rules;
    // Steps that would fail the ru-as-n rule (nothing after) are not asked of a spoken noun.
    expect(keepsMatch(spoken, judging([SPOKEN_NOUN, RU_AS_N], { text: 'オカン', standsAlone: true, others: [own] }))).toBe(true);
    expect(keepsMatch(spoken, judging([SPOKEN_NOUN, RU_AS_N], { text: 'オカン', standsAlone: false }))).toBe(false);
  });

  it('asks every rule that applies to a match with several spoken steps', () => {
    const spoken = SPAN_PHASES.find((phase) => phase.id === 'spoken')!.rules;
    // The よる + ん of しよんねん: the よる rule wants no other reading, the ん rule wants the text and the particle.
    expect(keepsMatch(spoken, judging([KANSAI_YORU, RU_AS_N], { text: 'しよん', after: 'ねん' }))).toBe(true);
    expect(keepsMatch(spoken, judging([KANSAI_YORU, RU_AS_N], { text: 'しよん', after: 'で' }))).toBe(false);
    expect(keepsMatch(spoken, judging([KANSAI_YORU, RU_AS_N], { text: 'しよん', after: 'ねん', others: [own] }))).toBe(false);
  });

  it('knows where a phrase closes', () => {
    for (const after of ['', '。', ' ', 'よ', 'ね', 'や', 'ん', 'の', 'で', 'か', 'わ', 'けど', 'から']) expect(closesPhrase({ after })).toBe(true);
    for (const after of ['と', 'ばかり', 'こ', 'ー', 'けれど']) expect(closesPhrase({ after })).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Spoken endings
// ---------------------------------------------------------------------------------------------------------------------

const ending = (over: Partial<EndingContext>): EndingContext => ({ before: 'る', rest: '', next: '', opensTheLine: false, ...over });

const ENDING_CASES: Record<string, Cases<EndingContext>> = {
  'nn-no': {
    stands: [ending({ before: 'る', rest: 'だ' }), ending({ before: 'な', rest: 'ですか' }), ending({ before: '頭', rest: '中に' }), ending({ before: '俺', rest: 'ちの' }), ending({ before: '俺', rest: 'とこ' })],
    blocked: {
      'after-a-verb-ending-or-a-kanji-before-中': [ending({ before: 'ま', rest: 'だ' }), ending({ before: '頭', rest: 'ほか' }), ending({ before: 'ア', rest: '中' })],
      'not-before-だから-or-じゃないか': [ending({ before: 'る', rest: 'だから' }), ending({ before: 'る', rest: 'ですから' }), ending({ before: 'る', rest: 'じゃないか' }), ending({ before: 'る', rest: 'じゃないの' })],
    },
  },
  'kansai-ya': {
    stands: [
      ending({ before: 'ん', rest: '', next: '' }),
      ending({ before: '嫌', rest: 'な', next: 'な' }),
      ending({ before: '嫌', rest: 'ね', next: 'ね' }),
      ending({ before: '嫌', rest: 'けど', next: 'け' }),
      ending({ before: '嫌', rest: 'から', next: 'か' }),
      ending({ before: '嫌', rest: 'もん', next: 'も' }),
      ...[...'なねでわろしかと'].map((next) => ending({ before: '嫌', rest: next, next })),
      // Closing the phrase: a mark, a long vowel, a small っ or small vowel.
      ...[...'！ーっぁぃぅぇぉ'].map((next) => ending({ before: '嫌', rest: next, next })),
      ending({ before: '嫌', opensTheLine: true }),
    ],
    blocked: {
      'not-after-punctuation': [ending({ before: '、' }), ending({ before: ' ' })],
      'not-after-one-kana-opening-the-line': [ending({ before: 'ぐ', opensTheLine: true }), ending({ before: 'ア', opensTheLine: true })],
      'not-after-い-or-な': [ending({ before: 'い' }), ending({ before: 'な' }), ending({ before: 'ぃ' })],
      'not-before-しな-しま': [ending({ before: 'ん', rest: 'しない', next: 'し' }), ending({ before: 'ん', rest: 'しません', next: 'し' })],
      'closing-or-before-a-final-particle': [ending({ before: 'ん', rest: 'あ', next: 'あ' }), ending({ before: 'ん', rest: 'すき', next: 'す' })],
    },
  },
  'final-wa': {
    stands: [ending({ before: 'く' }), ending({ before: 'く', rest: 'ね', next: 'ね' }), ending({ before: 'く', rest: 'な', next: 'な' }), ending({ before: 'く', rest: 'よ', next: 'よ' }), ending({ before: '行', opensTheLine: true })],
    blocked: {
      'not-after-punctuation': [ending({ before: '、' }), ending({ before: '）' })],
      'not-after-one-kana-opening-the-line': [ending({ before: 'ぐ', opensTheLine: true }), ending({ before: 'ス', opensTheLine: true })],
      'closing-or-before-ね-な-よ': [ending({ before: 'く', rest: 'あ', next: 'あ' }), ending({ before: 'く', rest: 'かな', next: 'か' })],
    },
  },
  'eastern-be': {
    stands: [ending({ before: 'う' }), ending({ before: 'ー', rest: 'ね', next: 'ね' }), ending({ before: 'だ', rest: 'さ', next: 'さ' }), ending({ before: 'え', rest: 'な', next: 'な' }), ending({ before: 'い', rest: 'よ', next: 'よ' }), ending({ before: 'る', rest: 'さ', next: 'さ' })],
    blocked: {
      'not-after-one-kana-opening-the-line': [ending({ before: 'う', opensTheLine: true }), ending({ before: 'い', opensTheLine: true })],
      'after-a-verb-ending-or-だ': [ending({ before: 'ま' }), ending({ before: '指' }), ending({ before: 'ア' })],
      'closing-or-before-ね-な-よ-さ': [ending({ before: 'う', rest: 'あ', next: 'あ' }), ending({ before: 'う', rest: 'た', next: 'た' })],
    },
  },
};

describe('the spoken endings (ん for の, Kansai や, わ, the eastern べ)', () => {
  it('has cases for every rule and no stray ones', () => {
    expect(Object.keys(ENDING_CASES).sort()).toEqual(ENDING_RULES.map((rule) => rule.id).sort());
  });

  it.each(ENDING_RULES.map((rule) => [rule.id, rule] as const))('%s', (_id, rule) => {
    checkRule(rule, ENDING_CASES[rule.id], (c) => spokenEnding(rule.char, c) === rule.entry);
  });

  it('is no ending for any other character', () => {
    expect(spokenEnding('は', ending({}))).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Katakana
// ---------------------------------------------------------------------------------------------------------------------

const run = (over: Partial<KatakanaRunContext>): KatakanaRunContext => ({ run: 'ナニイッテルンダ', charBefore: '', overUnreadText: () => true, ...over });

const KATAKANA_RUN_CASES: Cases<KatakanaRunContext> = {
  stands: [run({}), run({ run: 'ナニイ' }), run({ run: 'ヲ' }), run({ run: 'ヲス' }), run({ run: 'ス', charBefore: '殺' }), run({ run: 'ナニ' , charBefore: '殺' })],
  blocked: {
    'not-shaped-like-a-loanword': [run({ run: 'ティッシュ' }), run({ run: 'ヴァイオリン' }), run({ run: 'スーパー' })],
    'not-a-word-said-twice': [run({ run: 'バテバテ' }), run({ run: 'ガンガン' })],
    'three-katakana-or-ヲ-or-after-a-kanji': [run({ run: 'ギリ', charBefore: 'の' }), run({ run: 'ガタ' })],
    'holds-text-the-breakdown-could-not-read': [run({ overUnreadText: () => false })],
  },
};

describe('speech written in katakana', () => {
  it('SPEECH_IN_KATAKANA', () => {
    checkRule(SPEECH_IN_KATAKANA, KATAKANA_RUN_CASES);
  });

  it('knows a loanword by any of its signs, each shown alone', () => {
    const exclusive: Record<string, string[]> = {
      'ヴ-or-a-kana-for-foreign-sounds': [...'ヴヵヶヷヸヹヺ'],
      'long-mark-inside': ['ナーナ', 'ガーン'],
      'small-vowel-not-drawing-out-the-kana-before': ['ティナ', 'ウィナ'],
    };
    const none = ['ナニイッテルンダ', 'ハァ', 'ハァァ', 'ナニー', 'ガンガン', 'ナーー'].filter((text) => !/ー(?!ー*$)/.test(text));
    expect(Object.keys(exclusive).sort()).toEqual(LOANWORD_SIGNS.map((sign) => sign.id).sort());
    for (const sign of LOANWORD_SIGNS) {
      for (const text of exclusive[sign.id]) {
        expect(LOANWORD_SIGNS.filter((other) => other.shows(text)).map((other) => other.id)).toEqual([sign.id]);
        expect(loanwordShaped(text)).toBe(true);
        // Broken: never shows, the text is no loanword; always shows, a text with none of the signs is.
        const saved = sign.shows;
        try {
          sign.shows = () => false;
          expect(loanwordShaped(text)).toBe(false);
          sign.shows = () => true;
          for (const plain of none) expect(loanwordShaped(plain)).toBe(true);
        } finally {
          sign.shows = saved;
        }
      }
    }
    for (const plain of none) expect(loanwordShaped(plain)).toBe(false);
  });
});

/** A piece for `READS_AS_SPEECH` contexts. */
const wordPiece = (text: string, start: number, over: { steps?: string[]; common?: boolean; spelling?: string } = {}): Piece =>
  ({ kind: 'word', text, start, furigana: [{ text }], alternatives: [], match: { word: { word: over.spelling ?? text, common: over.common ?? true }, steps: over.steps ?? [] } }) as unknown as Piece;
const grammarPiece = (text: string, start: number, kind = 'particle'): Piece => ({ kind: 'grammar', text, start, furigana: [{ text }], grammar: { kind, text } }) as unknown as Piece;
const unknownPiece = (text: string, start: number): Piece => ({ kind: 'unknown', text, start, furigana: [{ text }] }) as unknown as Piece;

// 'ナニイッテルンダ' (なに + いってる + んだ) with three runs of its own unread pieces before it: the line read as speech.
const TEXT = 'ナニイッテルンダ';
const WHOLE = [{ start: 0, end: 8 }];
const UNREAD_TWICE = [unknownPiece('ナニイ', 0), unknownPiece('ッテルンダ', 3)];
const SPEECH_AS = [wordPiece('なに', 0), wordPiece('いってる', 2, { steps: ['て-form'] }), grammarPiece('んだ', 6)];
const speech = (over: { as?: Piece[]; before?: Piece[]; runs?: { start: number; end: number }[]; text?: string }): SpeechContext =>
  speechContext(over.as ?? SPEECH_AS, over.before ?? UNREAD_TWICE, over.runs ?? WHOLE, over.text ?? TEXT);

const SPEECH_CASES: Cases<SpeechContext> = {
  stands: [
    speech({}),
    // A particle of one mora at a run's edge is fine for ヲ / を.
    speech({ as: [wordPiece('なに', 0), grammarPiece('を', 2), wordPiece('いってる', 3, { steps: ['て-form'] }), grammarPiece('んだ', 7)], text: 'ナニヲイッテルンダ', runs: [{ start: 0, end: 9 }] }),
    // The particle ヲ / を alone opens the run, and is all the grammar there is.
    speech({ as: [grammarPiece('を', 0), wordPiece('いってる', 1)], before: [unknownPiece('ヲイ', 0), unknownPiece('ッテル', 2)], runs: [{ start: 0, end: 5 }], text: 'ヲイッテル' }),
    speech({ as: [grammarPiece('ヲ', 0), wordPiece('いってる', 1)], before: [unknownPiece('ヲイ', 0), unknownPiece('ッテル', 2)], runs: [{ start: 0, end: 5 }], text: 'ヲイッテル' }),
    // Two one-mora pieces in seven are as many as are allowed (a third of the pieces).
    speech({
      as: [grammarPiece('なに', 0), grammarPiece('な', 2), grammarPiece('にな', 3), grammarPiece('にな', 5), grammarPiece('に', 7), grammarPiece('なに', 8), grammarPiece('なに', 10)],
      before: [unknownPiece('ナニ', 0), unknownPiece('ナニナニナニナニナニ', 2)],
      runs: [{ start: 0, end: 12 }],
      text: 'ナニナニナニナニナニナニ',
    }),
    // A piece may reach over kanji outside the run (殺ス).
    speech({ as: [wordPiece('殺す', 0, { steps: ['x'] })], before: [unknownPiece('殺', 0), unknownPiece('ス', 1)], runs: [{ start: 1, end: 2 }], text: '殺ス' }),
    // An ending of the grammar table that is a particle opening a run is fine.
    speech({ as: [grammarPiece('なに', 0), wordPiece('いってる', 2, { steps: ['て-form'] }), grammarPiece('んだ', 6)] }),
  ],
  blocked: {
    'no-unknown-piece-over-the-runs': [
      speech({ as: [...SPEECH_AS.slice(0, 2), unknownPiece('んだ', 6)], before: [unknownPiece('ナニイ', 0), unknownPiece('ッテル', 3), unknownPiece('ンダ', 6)] }),
    ],
    'no-piece-takes-kana-from-outside': [
      speech({ runs: [{ start: 0, end: 4 }] }),
      // Only the piece's last kana outside the run.
      speech({ runs: [{ start: 0, end: 5 }] }),
      speech({ as: [wordPiece('なにい', 0), wordPiece('ってる', 3, { steps: ['て-form'] }), grammarPiece('んだ', 6)], runs: [{ start: 0, end: 5 }] }),
    ],
    'no-one-mora-word-or-edge-piece': [
      speech({ as: [wordPiece('な', 0), wordPiece('にいって', 1, { steps: ['て-form'] }), grammarPiece('るんだ', 5)], before: [unknownPiece('ナニ', 0), unknownPiece('イッテルンダ', 2)] }),
      speech({ as: [grammarPiece('な', 0), wordPiece('にいってる', 1, { steps: ['て-form'] }), grammarPiece('んだ', 6)] }),
    ],
    'one-mora-pieces-few': [
      speech({ as: [wordPiece('なにい', 0), grammarPiece('っ', 3), grammarPiece('て', 4), wordPiece('るんだ', 5, { steps: ['x'] })], before: [unknownPiece('ナニ', 0), unknownPiece('イッテルンダ', 2)] }),
    ],
    'no-less-common-kanji-word': [
      speech({ as: [wordPiece('なに', 0), wordPiece('いってる', 2, { steps: ['て-form'], common: false, spelling: '行ってる' }), grammarPiece('んだ', 6)] }),
    ],
    'no-word-spelt-in-katakana': [
      speech({ as: [wordPiece('なに', 0), wordPiece('いってる', 2, { steps: ['て-form'], spelling: 'イッテル' }), grammarPiece('んだ', 6)] }),
    ],
    'has-grammar': [
      speech({ as: [wordPiece('なに', 0), wordPiece('いってる', 2), wordPiece('んだ', 6)] }),
      // An ending of the table (not a particle) at the start of a run is none (ヤンボー).
      speech({ as: [grammarPiece('やん', 0, 'copula'), wordPiece('ぼう', 2)], text: 'ヤンボー', runs: [{ start: 0, end: 4 }], before: [unknownPiece('ヤン', 0), unknownPiece('ボー', 2)] }),
    ],
    'fewer-unread-pieces': [
      // The line holds as much unread text as before, or more (an unknown piece outside the runs).
      speech({ as: [...SPEECH_AS, unknownPiece('あ', 8)], before: [unknownPiece('ナニイッテルンダ', 0)], text: 'ナニイッテルンダあ' }),
      speech({ as: [...SPEECH_AS, unknownPiece('あ', 8)], before: [], text: 'ナニイッテルンダあ' }),
    ],
  },
};

describe('a katakana run read as speech', () => {
  it('READS_AS_SPEECH', () => {
    checkRule(READS_AS_SPEECH, SPEECH_CASES);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Emphasis inside a word
// ---------------------------------------------------------------------------------------------------------------------

/** `also`: more texts the rule applies to (each member of a class its pattern names). */
const STRESS_CASES: Record<string, { text: string; plain: string; not?: string[]; also?: string[] }> = {
  'katakana-small-tsu-after-the-first': { text: 'ウッソ', plain: 'ウソ', not: ['ウソ', 'ソウッ', 'あッい'] },
  'katakana-long-mark-before-い': { text: 'ヤバーい', plain: 'ヤバい', not: ['ヤバい', 'やばーい', 'ヤバーイ'] },
  'small-tsu-between-kanji': { text: '最っ高', plain: '最高', not: ['最高', '最っこう', 'さっ高'] },
  'katakana-word-said-twice-with-ッ': { text: 'コリッコリ', plain: 'コリコリ', not: ['コリッゴリ', 'コリコリ', 'コリッ'] },
  'adjective-stem-cut-off-with-っ': { text: 'すっご', plain: 'すごっ', not: ['すご', 'すっ'] },
  'rough-え-short-after-kanji': { text: '危ねっ', plain: '危ねえ', not: ['危ね', '危あっ', 'ねっ'], also: [...'けげせぜてでねべぺめれ'].map((kana) => `危${kana}っ`) },
};

describe('emphasis inside a word', () => {
  it('has cases for every rule and no stray ones', () => {
    expect(Object.keys(STRESS_CASES).sort()).toEqual(STRESS_RULES.map((rule) => rule.id).sort());
  });

  it.each(STRESS_RULES.map((rule) => [rule.id, rule] as const))('%s: where it applies, where it does not, and broken', (_id, rule) => {
    const { text, plain, not = [], also = [] } = STRESS_CASES[rule.id];
    expect(stressedInside(text)).toEqual([plain]);
    for (const other of also) expect(stressedInside(other)).toHaveLength(1);
    for (const other of not) expect(stressedInside(other)).toEqual([]);
    const saved = { when: rule.when, unless: rule.unless };
    try {
      rule.when = /(?!)/;
      expect(stressedInside(text)).toEqual([]);
      rule.when = /(?:)/;
      for (const other of not) expect(stressedInside(other)).not.toEqual([]);
    } finally {
      rule.when = saved.when;
    }
  });

  it('keeps い-adjective stems with a quote apart: ったって stays a quote', () => {
    const rule = STRESS_RULES.find((r) => r.id === 'adjective-stem-cut-off-with-っ')!;
    expect(rule.unless).toBeDefined();
    for (const quote of ['うった', 'はって', 'いっと']) {
      expect(rule.when.test(quote)).toBe(true);
      expect(stressedInside(quote)).toEqual([]);
    }
    const saved = rule.unless;
    try {
      rule.unless = /(?!)/;
      for (const quote of ['うった', 'はって', 'いっと']) expect(stressedInside(quote)).not.toEqual([]);
    } finally {
      rule.unless = saved;
    }
  });

  it('knows the rough めえ of まえ', () => {
    for (const [text, plain] of [['おめえ', 'おまえ'], ['てめー', 'てまえ']]) expect(roughMae(text)).toBe(plain);
    for (const text of ['おめ', 'あめえ', 'おめえー', 'めえ']) expect(roughMae(text)).toBeNull();
    const saved = ROUGH_MAE.when;
    try {
      ROUGH_MAE.when = /(?!)/;
      expect(roughMae('おめえ')).toBeNull();
      ROUGH_MAE.when = /(?:)/;
      expect(roughMae('あめえ')).not.toBeNull();
    } finally {
      ROUGH_MAE.when = saved;
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// The Kansai だった (utils/spokenForms.ts KANSAI_COPULA_FORMS and copulaAfterPredicate)
// ---------------------------------------------------------------------------------------------------------------------

describe('the Kansai だった conditions', () => {
  const [past, ifForm, sometimes] = KANSAI_COPULA_FORMS;
  // Per form and per key of its condition: what the key lets through and what it stops.
  const KEYS: [typeof past, keyof typeof past.condition, [string, string], [string, string][]][] = [
    [past, 'after', ['ほんま', 'んや'], [['ほんま', 'ー'], ['ほんま', 'ーー']]],
    [ifForm, 'notBefore', ['ほんま', ''], [['そう', ''], ['どう', ''], ['ああ', ''], ['こう', '']]],
    [sometimes, 'notBefore', ['ほんま', ''], [['そう', ''], ['こう', '']]],
  ];
  it.each(KEYS)('%#: each key of the condition stops what it is for, and no other', (form, key, [before, after], blockers) => {
    expect(Object.keys(form.condition)).toEqual([key]);
    expect(meetsCondition(form.condition, before, after)).toBe(true);
    for (const [b, a] of blockers) expect(meetsCondition(form.condition, b, a)).toBe(false);
    // Without the key the blocked text stands (the key is what stops it).
    const without = { ...form.condition, [key]: undefined };
    for (const [b, a] of blockers) expect(meetsCondition(without, b, a)).toBe(true);
  });

  it('stands after a word said before だ and not after anything else', () => {
    for (const word of ['ほんま', 'ほんと', 'ほんとう', 'そう', 'ちゃう', 'ええ', 'ん', '意味', '子ども', '子供', '夢', '嘘', '冗談', '本当', '本物', '偽物', '勘違い']) {
      expect(copulaAfterPredicate(`これは${word}`, false)).toBe(true);
    }
    for (const word of ['宿題', 'を', 'よく', 'て', '雨', '']) expect(copulaAfterPredicate(word, false)).toBe(false);
    // An adjectival noun of the dictionary right before it stands as well; only the last six characters count.
    expect(copulaAfterPredicate('これは宿題', true)).toBe(true);
    expect(copulaAfterPredicate(`そう${'あ'.repeat(6)}`, false)).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Through the breakdown: a small lexicon (the glue that builds the contexts in utils/sentence.ts)
// ---------------------------------------------------------------------------------------------------------------------

let nextId = 1;
/** A dictionary word: `conjugation` is its part-of-speech class, none for a noun. */
function entry(spelling: string, reading: string, conjugation: string | null = null, pos: string[] = [conjugation ?? 'n']): Word {
  nextId += 1;
  return {
    id: nextId,
    word: spelling,
    reading,
    furigana: [],
    senses: [{ pos, glosses: [spelling], misc: [] }],
    meaning: spelling,
    jlpt: null,
    vocabJlpt: null,
    rank: 0,
    conjugation,
    usage: 10,
    pitch: [],
    common: true,
  } as unknown as Word;
}
const LEXICON: Word[] = [
  ...(
    [
      ['食う', 'くう', 'v5u'], ['見る', 'みる', 'v1'], ['痛い', 'いたい', 'adj-i'], ['分かる', 'わかる', 'v5r'], ['する', 'する', 'vs-i'], ['食べる', 'たべる', 'v1'],
      ['行く', 'いく', 'v5k-s'], ['言う', 'いう', 'v5u'], ['書く', 'かく', 'v5k'], ['悪い', 'わるい', 'adj-i'], ['暗い', 'くらい', 'adj-i'], ['近い', 'ちかい', 'adj-i'],
      ['くれる', 'くれる', 'v1'], ['つまる', 'つまる', 'v5r'], ['つまんない', 'つまんない', 'adj-i'], ['やかん', 'やかん', null], ['焼く', 'やく', 'v5k'], ['持つ', 'もつ', 'v5t'],
      ['待つ', 'まつ', 'v5t'], ['無い', 'ない', 'adj-i'], ['名', 'な', null], ['花', 'はな', null], ['会う', 'あう', 'v5u'], ['入る', 'はいる', 'v5r'], ['入れる', 'いれる', 'v1'],
      ['行ってらっしゃい', 'いってらっしゃい', null, ['int']], ['お母さん', 'おかあさん', null], ['悪寒', 'おかん', null], ['何', 'なに', null], ['選ぶ', 'えらぶ', 'v5b'],
      ['誰', 'だれ', null], ['嫌', 'いや', 'adj-na'], ['怒る', 'おこる', 'v5r'], ['良い', 'いい', 'adj-ix'], ['頭', 'あたま', null], ['中', 'なか', null], ['指', 'ゆび', null],
      ['殺す', 'ころす', 'v5s'], ['処方', 'しょほう', null], ['千', 'せん', null], ['勉強', 'べんきょう', 'vs'],
    ] as [string, string, string | null, string[]?][]
  ).map(([spelling, reading, conjugation, pos]) => entry(spelling, reading, conjugation, pos)),
];
const lookup = (term: string): Word[] => LEXICON.filter((word) => word.word === term || word.reading === term);
const piecesOf = (line: string): Piece[] => breakDownSentence(line, lookup);

/** Whether the line has a word piece with this text whose steps the rule applies to. */
const wordStands = (line: string, text: string, rule: SpanRule): boolean =>
  piecesOf(line).some((piece) => piece.kind === 'word' && piece.text === text && rule.applies(piece.match.steps));

const SPAN_LINES: [id: string, stands: [line: string, text: string], blocked: [line: string, text: string][]][] = [
  ['rough-tai', ['食いてえ', '食いてえ'], [['見てえ', '見てえ']]],
  ['nnai', ['わかんない', 'わかんない'], [['つまんない', 'つまんない']]],
  ['ranuki', ['見れない', '見れない'], [['くれない', 'くれない']]],
  ['nn-negative', ['焼かんで', '焼かん'], [['やかん', 'やかん']]],
  // せん is a word of its own after a kanji (処方せん), the negative of する after anything else.
  ['nn-negative', ['勉強をせん', 'せん'], [['処方せん', 'せん']]],
  ['terassharu', ['してらっしゃる', 'してらっしゃる'], [['行ってらっしゃい', '行ってらっしゃい']]],
  ['old-attributive', ['名もなき花', 'なき'], [['名もなきを', 'なき']]],
  ['old-adverb', ['近う', '近う'], [['ちかう', 'ちかう']]],
  ['ba-said-fast', ['言や', '言や'], [['あや', 'あや']]],
  ['spoken-noun', ['オカン', 'オカン'], [['ミオカンナ', 'オカン'], ['オカンナ', 'オカン']]],
  ['ru-as-n', ['分かんの', '分かん'], [['分かんで', '分かん']]],
  ['rough-kanji-e', ['痛えな', '痛え'], [['いたえ', 'いたえ']]],
  ['rough-ui', ['わりい', 'わりい'], [['わりいと', 'わりい']]],
  ['te-tte', ['待ってっから', '待ってっ'], [['待ってっと', '待ってっ']]],
  ['te-ku', ['持ってく', '持ってく'], [['もってく', 'もってく']]],
  ['volitional-clipped', ['行こか', '行こ'], [['食べよと', '食べよ'], ['入れよ', '入れよ']]],
  ['adjective-cut', ['暗っ', '暗っ'], [['暗っと', '暗っ']]],
  ['tatte', ['言ったって仕方ない', '言ったって'], [['言ったって。', '言ったって']]],
  ['short-causative', ['書かして', '書かして'], []],
];

describe('the span rules through the breakdown', () => {
  it.each(SPAN_LINES.map((row) => [row[0], row] as const))('%s: stands in its line, not in the line that fails it', (id, [, [standsLine, standsText], blocked]) => {
    const rule = spanRules.find((candidate) => candidate.id === id)!;
    expect(wordStands(standsLine, standsText, rule)).toBe(true);
    for (const [line, text] of blocked) expect(wordStands(line, text, rule)).toBe(false);
  });
});

/** Whether the line has a grammar piece with this text holding the ending's entry (shown as written). */
const endingStands = (line: string, text: string, id: string): boolean =>
  piecesOf(line).some(
    (piece) => piece.kind === 'grammar' && piece.text === text && piece.furigana.map((part) => part.text).join('') === text && piece.grammar === ENDING_RULES.find((rule) => rule.id === id)!.entry,
  );

describe('the spoken endings through the breakdown', () => {
  it.each([
    ['nn-no', '怒るん？', 'ん', ['怒るんだから']],
    ['nn-no', '頭ん中', 'ん', ['頭ん']],
    ['kansai-ya', '嫌やな', 'や', ['いいや', '、や']],
    ['final-wa', '行くわ', 'わ', ['ぐわ', '！ぐわ', '行くわあ']],
    ['final-wa', 'あぐわ', 'わ', []],
    ['eastern-be', 'いいべ', 'べ', ['指べ', 'ぐべ']],
  ] as [string, string, string, string[]][])('%s: stands in %s, not in the lines that fail it', (id, line, text, blocked) => {
    expect(endingStands(line, text, id)).toBe(true);
    for (const other of blocked) expect(endingStands(other, text, id)).toBe(false);
  });
});

describe('katakana speech through the breakdown', () => {
  it('reads ナニイッテルンダ as words, and not a loanword, a word said twice or two katakana', () => {
    const kinds = (line: string) => piecesOf(line).map((piece) => piece.kind);
    expect(piecesOf('ナニイッテルンダ').map((piece) => piece.text)).toEqual(['ナニ', 'イッテル', 'ンダ']);
    for (const line of ['ティッテルンダ', 'ギリ', 'ガンガン', 'スーパーイッテルンダ']) expect(kinds(line)).not.toContain('grammar');
    expect(piecesOf('ナニヲイッテルンダ').map((piece) => piece.text)).toEqual(['ナニ', 'ヲ', 'イッテル', 'ンダ']);
    // Two katakana after a kanji are speech (殺ス: 殺す), but not when the kanji comes after them.
    expect(piecesOf('殺ス').map((piece) => piece.kind)).toEqual(['word']);
    expect(piecesOf('ス殺').map((piece) => piece.kind)).not.toEqual(['word']);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Rules that stay inline in utils/sentence.ts (they work on the pieces or the characters, not on a stretch's matches):
// each with the line where it fires and the lines where it must not.
// ---------------------------------------------------------------------------------------------------------------------

const INLINE: Word[] = [
  ...(
    [
      ['無い', 'ない', 'adj-i'], ['危ない', 'あぶない', 'adj-i'], ['どうして', 'どうして', null, ['adv']], ['いつも', 'いつも', null, ['adv']], ['最高', 'さいこう', null], ['サプライズ', 'サプライズ', null],
      ['ちょっと', 'ちょっと', null, ['adv']], ['気', 'き', null], ['目', 'め', null], ['米', 'べい', null], ['おお', 'おお', null, ['int']], ['へえ', 'へえ', null, ['int']], ['えっと', 'えっと', null, ['int']],
      ['パッと', 'ぱっと', null, ['adv']], ['ふらっと', 'ふらっと', null, ['adv']], ['つけっぱなし', 'つけっぱなし', null], ['行く', 'いく', 'v5k-s'], ['花', 'はな', null],
    ] as [string, string, string | null, string[]?][]
  ).map(([spelling, reading, conjugation, pos]) => entry(spelling, reading, conjugation, pos)),
];
const inlineLookup = (term: string): Word[] => INLINE.filter((word) => word.word === term || word.reading === term);
const inline = (line: string) => breakDownSentence(line, inlineLookup).filter((piece) => piece.kind !== 'punctuation');
const spelled = (line: string): string[] => inline(line).map((piece) => (piece.kind === 'word' ? `${piece.text}=${piece.match.word.word}` : piece.kind === 'grammar' ? `${piece.text}#grammar` : piece.text));

describe('the rules that stay in utils/sentence.ts', () => {
  it.each([
    // [rule, line where it fires, the piece it gives, lines where it must not fire]
    ['a long mark inside a word (なーい: ない)', 'なーい', 'なーい=無い', ['べー', 'ぬーい']],
    ['a long mark inside a word, with kanji (危なーい)', '危なーい', '危なーい=危ない', ['危ぬーい']],
    ['a っ before a mora (いっつも: いつも)', 'いっつも', 'いっつも=いつも', ['あっい', 'いっと']],
    ['a long vowel for う (どーして: どうして)', 'どーして', 'どーして=どうして', ['どーしま']],
    ['a っ between kanji (最っ高: 最高)', '最っ高', '最っ高=最高', ['最っ花']],
    ['a wave dash read as a long mark (サプラ～イズ, え～っと)', 'サプラ～イズ', 'サプラ～イズ=サプライズ', ['サプラ～ズ']],
    ['a wave dash before っ (え～っと)', 'え～っと', 'え～っと=えっと', ['花～っと']],
    ['a closing wave dash joined to the word (へえ～)', 'へえ～', 'へえ～=へえ', ['花～']],
    ['a small vowel drawing a word out (ちょっとぉ)', 'ちょっとぉ', 'ちょっとぉ=ちょっと', ['ちょっとあ']],
    ['a one-kanji word said with its own vowel drawn out (気い, 目え)', '気い', '気い=気', ['気う', '気え']],
    ['a one-kanji word said with its own vowel drawn out (目え)', '目え', '目え=目', ['目い', '目あ']],
    ['an interjection with a closing っ (おおっ)', 'おおっ', 'おおっ=おお', ['おおあ']],
    ['an interjection with ーっ (おおーっ)', 'おおーっ', 'おおーっ=おお', ['おおーあ']],
    ['a katakana mimetic cut off with ッ and its と (フラッと: ふらっと)', 'フラッと', 'フラッと=ふらっと', ['フラッあ']],
    ['a katakana mimetic cut off with ッ before て (パッて: パッと)', 'パッて', 'パッ=パッと', ['ガンッて']],
    ['っぱなし cut short (つけっぱ)', 'つけっぱ', 'つけっぱ=つけっぱなし', ['けっぱ', 'つけぱ']],
    ['っと after a volitional う (行こうっと)', '行こうっと', 'っと#grammar', ['行きっと', '行くっと']],
  ] as [string, string, string, string[]][])('%s', (_rule, line, piece, others) => {
    expect(spelled(line)).toContain(piece);
    for (const other of others) expect(spelled(other)).not.toContain(piece);
  });

  it('keeps a quote て after ッ to katakana (ガンッて), not hiragana', () => {
    const quote = (line: string) => inline(line).some((piece) => piece.kind === 'grammar' && piece.text === 'て' && piece.grammar.meaning.includes('quot'));
    expect(quote('ガンッて')).toBe(true);
    expect(quote('がんっと')).toBe(false);
    expect(quote('ンて')).toBe(false);
  });

  it('gives ヶ between kanji (霞ヶ関) its own piece, and not beside anything else', () => {
    const ke = (line: string) => inline(line).some((piece) => piece.kind === 'grammar' && piece.text === 'ヶ');
    expect(ke('霞ヶ関')).toBe(true);
    expect(ke('三ヶ所')).toBe(true);
    expect(ke('アヶ関')).toBe(false);
    expect(ke('霞ヶア')).toBe(false);
    expect(ke('ヶ関')).toBe(false);
  });
});

describe('the analysis of the line (Onigi Reader) through the breakdown', () => {
  const morpheme = (surface: string, start: number, lemma: string): Morpheme => ({ surface, start, pos: ['動詞', '一般'], lemma, reading: '', cType: '', cForm: '', unknown: false });
  const quoted = (hybrid?: { morphemes: Morpheme[] }) =>
    breakDownSentence('持ってって言った', (term) => LEXICON.filter((word) => word.word === term || word.reading === term), undefined, undefined, hybrid).some(
      (piece) => piece.kind === 'word' && piece.text === '持ってって' && piece.match.steps.includes(TE_KU),
    );

  it('reads てくる as a quote (持って + って) unless the analysis reads てく there', () => {
    expect(quoted()).toBe(false);
    expect(quoted({ morphemes: [morpheme('持っ', 0, '持つ'), morpheme('て', 2, 'て'), morpheme('って', 3, 'て'), morpheme('言っ', 5, '言う'), morpheme('た', 7, 'た')] })).toBe(false);
    expect(quoted({ morphemes: [morpheme('持っ', 0, '持つ'), morpheme('て', 2, 'てく'), morpheme('って', 3, 'て'), morpheme('言っ', 5, '言う'), morpheme('た', 7, 'た')] })).toBe(true);
    // A てく that starts outside the stretch is not there.
    expect(quoted({ morphemes: [morpheme('持っ', 0, '持つ'), morpheme('て', 2, 'て'), morpheme('って', 3, 'て'), morpheme('言っ', 5, 'てく'), morpheme('た', 7, 'た')] })).toBe(false);
  });
});
