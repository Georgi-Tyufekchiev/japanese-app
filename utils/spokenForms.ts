import {
  ADJECTIVE_CUT,
  BA_SAID_FAST,
  KANSAI_HARU,
  KANSAI_NEGATIVE,
  KANSAI_TOU,
  KANSAI_YORU,
  NN_NEGATIVE,
  NNAI,
  OLD_ADVERB,
  OLD_ATTRIBUTIVE,
  PLACED_SPOKEN,
  RANUKI,
  ROUGH_KANJI_E,
  ROUGH_UI,
  RU_AS_N,
  SHORT_CAUSATIVE,
  SPOKEN_NOUN_LABELS,
  TATTE,
  TE_KU,
  TE_TTE,
  TERASSHARU,
  VOLITIONAL_CLIPPED,
} from '@/utils/deinflect';
import { EASTERN_BE, FINAL_WA, KANSAI_YA, NN_NO, type GrammarEntry } from '@/utils/grammar';
import { toHiragana } from '@/utils/parse/lattice';
import type { Piece } from '@/utils/sentence';

/**
 * Spoken forms that stand only in some places, as data (docs/breakdown.md 7.4, 7.6.7): the entry a form shows and the
 * conditions of the text round it. utils/sentence.ts reads the tables; utils/__tests__/sentence.readings.test.ts and
 * utils/__tests__/spokenForms.rules.test.ts pin where each one fires and where it must not: every condition has a line that
 * breaks only it, and the test neutralises each condition in turn to prove that line catches it.
 */

/**
 * What a condition looks at: the text before the form (`before`, up to `BEFORE_LENGTH` characters) and after it (`after`).
 * A form fires when `before` matches, `notBefore` does not, `after` matches and `notAfter` does not (those that are given).
 */
export interface SpokenCondition {
  before?: RegExp;
  notBefore?: RegExp;
  after?: RegExp;
  notAfter?: RegExp;
}

/** How many characters before the form a condition's `before` is tested against. */
export const BEFORE_LENGTH = 6;

/** Whether the text around a form meets a condition. */
export function meetsCondition(condition: SpokenCondition, before: string, after: string): boolean {
  const near = before.slice(-BEFORE_LENGTH);
  return (
    (condition.before === undefined || condition.before.test(near)) &&
    (condition.notBefore === undefined || !condition.notBefore.test(near)) &&
    (condition.after === undefined || condition.after.test(after)) &&
    (condition.notAfter === undefined || !condition.notAfter.test(after))
  );
}

/**
 * The Kansai だった: や + った (そうやった: it was so). The same kana is やる "do" in やった (宿題をやった, よくやった, 見てやった,
 * そうやって), so a form stands as the copula only after a word that can be said before だ and never takes an object:
 * `COPULA_PREDICATES` (or an adjectival noun, `afterAdjectivalNoun` in utils/sentence.ts), and not at the start of a line or
 * after a particle, a て-form or an adverb. There, 宿題やった and 雨やった stay やる's.
 */
export interface KansaiCopulaForm {
  entry: GrammarEntry;
  condition: SpokenCondition;
}

/** Words said right before the Kansai copula: ほんま, そう, the explaining ん, nouns that say what something was. */
export const COPULA_PREDICATES = /(?:ほんま|ほんと|ほんとう|そう|ちゃう|ええ|ん|意味|子ども|子供|夢|嘘|冗談|本当|本物|偽物|勘違い)$/;
/** Where そう, こう, ああ and どう are the manner (そうやって: "like that"), so やったら, やって are やる's. */
const MANNER = /(?:そう|こう|ああ|どう)$/;

const copula = (text: string, meaning: string, note: string): GrammarEntry => ({ kind: 'copula', text, meaning, note });

export const KANSAI_COPULA_FORMS: readonly KansaiCopulaForm[] = [
  {
    entry: copula('やった', 'was (Kansai だった)', 'Kansai だった: was (ほんまやった: it was true; そうやったんや: so that was it).'),
    condition: { after: /^(?!ー)/ },
  },
  {
    entry: copula('やったら', 'if it is (Kansai だったら)', 'Kansai だったら: if it is / was (ほんまやったら: if it is true).'),
    condition: { notBefore: MANNER },
  },
  {
    entry: copula('やったり', 'sometimes it is (Kansai だったり)', 'Kansai だったり: one thing, then another.'),
    condition: { notBefore: MANNER },
  },
];

/**
 * Whether the text before a Kansai copula form says something that stands before だ: a word of `COPULA_PREDICATES`, or (the
 * caller knows from the dictionary) an adjectival noun just before it.
 */
export function copulaAfterPredicate(before: string, afterAdjectivalNoun: boolean): boolean {
  return afterAdjectivalNoun || COPULA_PREDICATES.test(before.slice(-BEFORE_LENGTH));
}

// ---------------------------------------------------------------------------------------------------------------------
// The rules of utils/sentence.ts' breakdown that keep a spoken form to the places it stands, one named condition each.
// A form stands where every condition of its rule holds. The phases run in the order they are listed.
// ---------------------------------------------------------------------------------------------------------------------

/** A kanji (or 々, 〆). */
export const KANJI = /[\p{Script=Han}々〆]/u;
/** Anything that is not part of a word: punctuation, brackets, spaces, symbols. */
export const PUNCTUATION = /[\s\p{P}\p{S}]/u;
export const isKanji = (ch: string): boolean => KANJI.test(ch);
export const hasKanji = (text: string): boolean => Array.from(text).some(isKanji);

/** One thing that must hold for a form to stand; `id` says what (the tests name it). */
export interface Condition<C> {
  readonly id: string;
  holds: (context: C) => boolean;
}
/** A form's conditions: it stands where all of them hold. */
export interface FormRule<C> {
  readonly id: string;
  readonly conditions: readonly Condition<C>[];
}
const when = <C>(id: string, holds: (context: C) => boolean): Condition<C> => ({ id, holds });
/** Whether every condition of the rule holds. */
export const fires = <C>(rule: FormRule<C>, context: C): boolean => rule.conditions.every((condition) => condition.holds(context));

/**
 * Past + って as "even if" (言ったって仕方ない) unless it is the past quoted: at the end of the sentence (越えたって。, hearsay
 * or a question back), before a verb of saying, thinking or hearing (取ったって言っていた, 間違っていたって思う), or 〜って感じ.
 * 〜ってこと / わけ / 本当, 〜ってんだ; and before いる (並んでたっている: 立っている in kana). A common word of its own that
 * ends there wins too (いたって = 至って, also inside はいたって, but not 泣いたって: a kanji before it is a verb's stem).
 * A comma is not the end (言ったって、しょうがない); ってば is insisting (言ったってば！). Spaces after it are skipped (lyrics
 * and subtitles put them between phrases). Then the split stays past + って.
 */
export const QUOTED_AFTER =
  /^(?:ば?[よねなさわぞぜかの]*(?:[。！？!?…」』]|$)|言|云|い[うっわえるたまて]|ゆう|思|おも|聞|き[いく]|伝|つた|話|はな[すし]|感じ|かんじ|ん|こと|事|わけ|訳|本当|ほんと)/u;

/** Verbs whose て + 行く is one thing said: take (along), follow. */
const ALONG: ReadonlySet<string> = new Set(['持つ', '連れる', '付く']);

// --- Stretches of text: the matches that carry a spoken step ------------------------------------------------------------

/** What a rule asks about a stretch of text (a span) and the match it judges. */
export interface FormContext {
  /** The stretch's text, and the text after it to the end of the line. */
  text: string;
  after: string;
  /** The character before the stretch and the one right after it ('' where none); the one `n` before its last character. */
  charBefore: string;
  charAfter: string;
  charBeforeTail: (n: number) => string;
  /** Every match of the stretch (before this phase's filtering). */
  matches: readonly { match: { word: { common?: boolean }; steps: readonly string[] } }[];
  /** The stretch is a whole run of katakana, not a piece of a longer one. */
  standsAlone: boolean;
  /** The analysis (Onigi Reader) reads てく there. */
  analysisReadsTeku: () => boolean;
  /** The stretch without its last character is a word's command or て-form (入れ: 入る, 笑って: 笑う). */
  commandOrTeBeforeLast: () => boolean;
  /** A word of its own that ends in って lies inside the stretch (至って in はいたって). */
  ownWordInside: () => boolean;
  /** The match being judged: its steps and its word. */
  steps: readonly string[];
  word: { word: string; conjugation: string; kana: boolean; usuallyKana: boolean };
}

export interface SpanRule extends FormRule<FormContext> {
  /** Whether a match with these steps is the rule's to judge. */
  applies: (steps: readonly string[]) => boolean;
  /** Its verdict is the whole verdict for a match it applies to. */
  exclusive?: boolean;
}

const hasStep = (step: string) => (steps: readonly string[]) => steps.includes(step);
const lastStepIs = (step: string) => (steps: readonly string[]) => steps[steps.length - 1] === step;
const isSpoken = (steps: readonly string[]) => steps.some((step) => PLACED_SPOKEN.has(step));
/** Another reading of the stretch that is not a spoken form kept to some places. */
const hasPlainReading = (c: FormContext) => c.matches.some(({ match }) => !isSpoken(match.steps));
/** A word of its own (no step) among the stretch's matches. */
const hasOwnWord = (c: FormContext) => c.matches.some(({ match }) => match.steps.length === 0);
/** The stretch ends a phrase: the line's end, punctuation, or a sentence-final particle after it. */
export const closesPhrase = (c: Pick<FormContext, 'after'>): boolean => c.after === '' || PUNCTUATION.test(c.after[0]) || /^(?:[よねやんのでかわ]|けど)/.test(c.after);
const noOtherReading = when<FormContext>('no-other-reading', (c) => !hasPlainReading(c));
const closesHere = when<FormContext>('closes-the-phrase', closesPhrase);

const ROUGH_TAI = /^て[えーぇ]: /;
const roughTaiAt = (steps: readonly string[]) => steps.findIndex((step) => ROUGH_TAI.test(step));
/** Where ん for る stands in kana: on する (すん) or the western よる (しよんねん). */
const ruAsNKana = (c: FormContext) => c.text === 'すん' || (c.steps.includes(KANSAI_YORU) && c.text.endsWith('よん'));

/** The phases that decide, per match, whether a spoken or casual form stands (utils/sentence.ts runs them in this order). */
export const SPAN_PHASES: readonly { id: string; rules: readonly SpanRule[] }[] = [
  {
    // A rough たい (てえ) only as an adjective with a kanji (痛い: いてえ) or as "want to" right after a godan verb's ます-stem
    // (食いてえ, 帰りてえ). For ichidan verbs, する and 来る the stem + て is the て-form: 助けてー！, やめてー, してー, 待っててー
    // are a request drawn out, not "want to" (見てえ and 食べてえ are lost).
    id: 'rough-tai',
    rules: [
      {
        id: 'rough-tai',
        applies: (steps) => roughTaiAt(steps) >= 0,
        conditions: [
          when('first-step-an-adjective-with-kanji', (c) => roughTaiAt(c.steps) !== 0 || hasKanji(c.word.word)),
          when('second-step-want-to-of-a-godan-verb', (c) => roughTaiAt(c.steps) !== 1 || (c.steps[0] === 'Want to' && /^v5/.test(c.word.conjugation))),
          when('not-deeper-in-the-steps', (c) => roughTaiAt(c.steps) <= 1),
        ],
      },
    ],
  },
  {
    // んない read as らない only where no common word is the text itself (なんなく is 難なく, つまんない stays a word).
    id: 'nnai',
    rules: [
      {
        id: 'nnai',
        applies: hasStep(NNAI),
        conditions: [when('no-common-word-is-the-text', (c) => !c.matches.some(({ match }) => match.steps.length === 0 && match.word.common !== false))],
      },
    ],
  },
  {
    // The ら-less potential only where no common word reads the span without it (くれない, きれない = 切れない, いれない = 入れない).
    id: 'ranuki',
    rules: [
      {
        id: 'ranuki',
        applies: hasStep(RANUKI),
        conditions: [when('no-common-word-reads-it-without', (c) => !c.matches.some(({ match }) => !match.steps.includes(RANUKI) && match.word.common !== false))],
      },
    ],
  },
  {
    // ん for ない (思わん, 知らん) only on verbs (はかん is not 儚い), not where a word is the text itself (やかん, 皆さん, 処方せん;
    // but せん in kana is the negative, unless a kanji comes before it: 処方せん), not in 〜ません, not on two kana of an ichidan
    // verb (いん, ねん, えん), and not before ばかり / とする, where ん is the old "will" (狂わんばかり, 言わんとする). An ichidan
    // verb's ん before の / だ / です is the る said fast (やめんの, 何見んだ).
    id: 'nn-negative',
    rules: [
      {
        id: 'nn-negative',
        applies: hasStep(NN_NEGATIVE),
        conditions: [
          when('not-a-word-of-its-own', (c) => (c.text === 'せん' && !hasKanji(c.charBefore)) || !hasOwnWord(c)),
          when('not-the-old-will', (c) => !/^(?:ばかり|と[しす])/.test(c.after)),
          when('not-masen', (c) => !c.text.endsWith('ません')),
          when('on-a-verb', (c) => /^v/.test(c.word.conjugation)),
          when('not-two-kana-of-an-ichidan-verb', (c) => !(/^v1/.test(c.word.conjugation) && c.text.length <= 2 && !hasKanji(c.text))),
          when('not-an-ichidan-ru-said-fast', (c) => !(/^v1/.test(c.word.conjugation) && /^(?:の|な[のん]|だ|です|じゃ)/.test(c.after))),
        ],
      },
    ],
  },
  {
    // てらっしゃる loses to a word of its own (行ってらっしゃい stays the greeting).
    id: 'terassharu',
    rules: [{ id: 'terassharu', applies: hasStep(TERASSHARU), conditions: [when('no-word-of-its-own', (c) => !hasOwnWord(c))] }],
  },
  {
    // ば said fast (見りゃ, 言や) and the い-adjectives' old き and う lose to a word of their own (そりゃ "that is", ありゃ,
    // すき, おはよう). や only after a kanji (いや is "no"); き in kana only before a kanji or katakana, where a noun starts
    // (おぼしき娘, 名もなき花; 危うきに); う only after a kanji (近う, 早う) or as 〜しゅう with one (美しゅう).
    id: 'old-forms',
    rules: [
      {
        id: 'old-attributive',
        applies: lastStepIs(OLD_ATTRIBUTIVE),
        conditions: [
          when('no-word-of-its-own', (c) => !hasOwnWord(c)),
          when('kanji-in-the-text-or-a-noun-after', (c) => hasKanji(c.text) || isKanji(c.charAfter) || /[ァ-ヶ]/.test(c.charAfter)),
        ],
      },
      {
        id: 'old-adverb',
        applies: lastStepIs(OLD_ADVERB),
        conditions: [
          when('no-word-of-its-own', (c) => !hasOwnWord(c)),
          when('kanji-before-the-う', (c) => (c.text.endsWith('しゅう') ? hasKanji(c.text) : isKanji(c.charBeforeTail(1)))),
        ],
      },
      {
        id: 'ba-said-fast',
        applies: (steps) => BA_SAID_FAST.includes(steps[steps.length - 1]),
        conditions: [
          when('no-word-of-its-own', (c) => !hasOwnWord(c)),
          when('り-or-a-kanji-before-it', (c) => {
            const said = c.steps[c.steps.length - 1].split(':')[0];
            return said.startsWith('り') || isKanji(c.charBeforeTail(said.length));
          }),
        ],
      },
    ],
  },
  {
    // Spoken and Kansai forms (docs/breakdown.md 7.6.7). る said as ん only before の, な, じゃ, ねん, や, on a kanji stem or
    // する (分かんの, 触んな, 何すんの; not 来ん "won't come", nor すすんで, nor 追い抜いてく + んだ); てく on a kanji or five kana
    // (持ってく, もってったら; どうして + こう, not どう + してこう); とう (しとう) only closing a phrase (きっとうまく is きっと + うまく); the
    // Kansai negative, はる, てく, the short causative and the clipped volitional lose to any other reading of the span (大変,
    // 言い張る, 言ってき as てくる's stem, 動かす).
    id: 'spoken',
    rules: [
      {
        // A spoken noun in katakana (オカン) only as a whole run: not the end of ミオカン.
        id: 'spoken-noun',
        exclusive: true,
        applies: (steps) => steps.some((step) => SPOKEN_NOUN_LABELS.has(step)),
        conditions: [when('whole-run-of-katakana', (c) => c.standsAlone)],
      },
      {
        // In kana only on する or the western よる (しよんねん: docs/breakdown.md 7.6.8).
        id: 'ru-as-n',
        applies: hasStep(RU_AS_N),
        conditions: [
          when('no-other-reading-unless-する-or-よる', (c) => !(hasPlainReading(c) && !ruAsNKana(c))),
          when('before-の-な-じゃ-ねん-や', (c) => /^(?:の|な|じゃ|ねん|や)/.test(c.after) && !c.after.startsWith('なさい')),
          when('a-kanji-stem-unless-する-or-よる', (c) => hasKanji(c.text) || ruAsNKana(c)),
        ],
      },
      // The western よる and the rough adjectives of 7.6.8 lose to any other reading; 痛え only with its え right after the kanji,
      // わりい only closing a phrase.
      { id: 'kansai-yoru', applies: hasStep(KANSAI_YORU), conditions: [noOtherReading] },
      {
        id: 'rough-kanji-e',
        applies: hasStep(ROUGH_KANJI_E),
        conditions: [noOtherReading, when('kanji-right-before-the-え', (c) => isKanji(c.charBeforeTail(1)))],
      },
      { id: 'rough-ui', applies: hasStep(ROUGH_UI), conditions: [noOtherReading, closesHere] },
      { id: 'kansai-tou', applies: hasStep(KANSAI_TOU), conditions: [closesHere] },
      // てる as てっ only before から (待ってっから).
      { id: 'te-tte', applies: hasStep(TE_TTE), conditions: [when('before-から', (c) => c.after.startsWith('から'))] },
      { id: 'kansai-negative', applies: hasStep(KANSAI_NEGATIVE), conditions: [noOtherReading] },
      { id: 'kansai-haru', applies: hasStep(KANSAI_HARU), conditions: [noOtherReading] },
      {
        id: 'te-ku',
        applies: hasStep(TE_KU),
        conditions: [
          noOtherReading,
          when('a-kanji-or-five-kana', (c) => hasKanji(c.text) || c.text.length >= 5),
          // てく's て-form ていって as てって is a quote before saying or at the end (待ってって言った: 待って + って). Not where
          // the analysis reads てく there itself (泊まってって: 泊まっ + てっ + て; docs/breakdown.md 7.6.8), nor where the line
          // ends on "take it along", "come along" (持ってって！ 連れてって).
          when('not-a-quote-って', (c) => !(c.text.endsWith('って') && QUOTED_AFTER.test(c.after.trimStart()) && !c.analysisReadsTeku() && !(ALONG.has(c.word.word) && /^[よね。！!…」』]*$/u.test(c.after.trimStart())))),
        ],
      },
      // The short causative only on a kanji stem (書かして; いらして is いらっしゃる's) and before て or た (書かした; 腹立たし of
      // 腹立たしげ is 腹立たしい's, 弱りきらせ the plain causative's).
      {
        id: 'short-causative',
        applies: hasStep(SHORT_CAUSATIVE),
        conditions: [
          noOtherReading,
          when('a-kanji-stem', (c) => hasKanji(c.text)),
          when('before-て-or-た', (c) => ['て-form', 'Past'].includes(c.steps[c.steps.indexOf(SHORT_CAUSATIVE) + 1] ?? '')),
        ],
      },
      // The volitional's う as っ only before か (しよっか); dropped on a godan verb's kanji stem (行こ), on another verb only
      // closing the phrase (乾杯しよ).
      {
        id: 'volitional-clipped',
        applies: hasStep(VOLITIONAL_CLIPPED),
        conditions: [
          noOtherReading,
          when('っ-only-before-か', (c) => !c.text.endsWith('っ') || c.after.startsWith('か')),
          // Dropped only on the verb itself, not a form of it (潰れちまえよ is not ちまえる's, 磨けよ not 磨ける's); in kana only on
          // a word of three kana or more written in kana (しゃべろか; not よお as 酔う, おもろ as 重る).
          when('the-verb-itself', (c) => c.text.endsWith('っ') || c.steps.length === 1),
          when('in-kana-only-a-kana-word-of-three', (c) => c.text.endsWith('っ') || hasKanji(c.text) || ((c.word.kana || c.word.usuallyKana) && c.text.length >= 3)),
          when('godan-kanji-stem-or-closing', (c) => (/^v5/.test(c.word.conjugation) && hasKanji(c.text)) || closesPhrase(c)),
          // A command or て-form + よ is that and よ (入れよ, 頑張れよ, 笑ってよ), not the volitional of 入れる, 頑張れる, 笑ってる.
          when('not-a-command-or-て-form-and-よ', (c) => !(c.text.endsWith('よ') && c.commandOrTeBeforeLast())),
        ],
      },
      // An adjective's stem with っ only closing a phrase or before って (暗っ, 若っって); in kana three kana or more, not vowels
      // alone (すごっ; not よっ, おおっ).
      {
        id: 'adjective-cut',
        applies: hasStep(ADJECTIVE_CUT),
        conditions: [
          noOtherReading,
          when('closing-or-before-って', (c) => closesPhrase(c) || c.after.startsWith('って')),
          when('in-kana-three-kana-not-vowels', (c) => hasKanji(c.text) || !(c.text.length < 3 || /^[あいうえお]+っ$/.test(c.text))),
        ],
      },
    ],
  },
  {
    id: 'tatte',
    rules: [
      {
        id: 'tatte',
        applies: hasStep(TATTE),
        conditions: [
          when('not-the-past-quoted', (c) => !QUOTED_AFTER.test(c.after.trimStart())),
          when('no-word-of-its-own-inside', (c) => !c.ownWordInside()),
        ],
      },
    ],
  },
];

/** Whether a match survives a phase's rules (a rule that does not apply to it judges nothing). */
export function keepsMatch(rules: readonly SpanRule[], context: FormContext): boolean {
  const applying = rules.filter((rule) => rule.applies(context.steps));
  const exclusive = applying.find((rule) => rule.exclusive);
  return exclusive ? fires(exclusive, context) : applying.every((rule) => fires(rule, context));
}

// --- Spoken endings: ん for の, Kansai や, わ, eastern べ -----------------------------------------------------------------

/** What an ending rule asks about the character at a place in the line. */
export interface EndingContext {
  /** The character before it, and the six after it. */
  before: string;
  rest: string;
  /** The character right after it ('' at the line's end). */
  next: string;
  /** It is the second character of the line, or comes right after the line's first (a line opening with one character). */
  opensTheLine: boolean;
}
export interface EndingRule extends FormRule<EndingContext> {
  /** The character it judges, and the grammar entry it adds. */
  char: string;
  entry: GrammarEntry;
}

const closesAtNext = (c: EndingContext) => c.next === '' || PUNCTUATION.test(c.next) || /[ーっぁぃぅぇぉ]/.test(c.next);
const afterAWord = when<EndingContext>('not-after-punctuation', (c) => !PUNCTUATION.test(c.before));
// Not after one kana opening the line (ぐわ!! is a cry).
const notAfterOpeningKana = when<EndingContext>('not-after-one-kana-opening-the-line', (c) => !(c.opensTheLine && /[ぁ-ゖァ-ヺ]/.test(c.before)));

/**
 * (The line's `before` is no punctuation for ん and べ whatever: their conditions name the kana or kanji it must be.)
 * ん for の after a verb's or adjective's last kana, the past or な (怒るん？, 傷つくんだったら, そんなん, 好きなん), or after a kanji
 * before 中 / とこ / ち (頭ん中, 俺んち); Kansai や for だ closing a phrase or before a sentence-final particle (誰選ぶんや, 嫌やな; not
 * after い: いいや, しょうがないや); わ and the eastern べ closing a sentence (行くわ, そうやわ; いいべ, 分かんねえべ, after a verb's or
 * adjective's last kana or だ: not 指べ). ん not before だから or じゃないか (言うんだから is んだ + から); や not after な (生まれる
 * やいなや) nor before しない (できやしない: は said や); や, わ, べ not after one kana opening the line (ぐわ!!).
 */
export const ENDING_RULES: readonly EndingRule[] = [
  {
    id: 'nn-no',
    char: 'ん',
    entry: NN_NO,
    conditions: [
      when('after-a-verb-ending-or-a-kanji-before-中', (c) => /[うくぐすつぬぶむるいただな]/.test(c.before) || (isKanji(c.before) && /^(?:中|なか|家|ち|とこ)/.test(c.rest))),
      when('not-before-だから-or-じゃないか', (c) => !/^(?:だから|ですから|じゃないか|じゃないの)/.test(c.rest)),
    ],
  },
  {
    id: 'kansai-ya',
    char: 'や',
    entry: KANSAI_YA,
    conditions: [
      afterAWord,
      notAfterOpeningKana,
      when('not-after-い-or-な', (c) => !/[いぃな]/.test(c.before)),
      when('not-before-しな-しま', (c) => !/^(?:しな|しま)/.test(c.rest)),
      when('closing-or-before-a-final-particle', (c) => closesAtNext(c) || /^(?:[なねでわろしかと]|けど|もん)/.test(c.rest)),
    ],
  },
  {
    id: 'final-wa',
    char: 'わ',
    entry: FINAL_WA,
    conditions: [afterAWord, notAfterOpeningKana, when('closing-or-before-ね-な-よ', (c) => closesAtNext(c) || /^[ねなよ]/.test(c.rest))],
  },
  {
    id: 'eastern-be',
    char: 'べ',
    entry: EASTERN_BE,
    conditions: [
      notAfterOpeningKana,
      when('after-a-verb-ending-or-だ', (c) => /[うくぐすつぬぶむるいえだー]/.test(c.before)),
      when('closing-or-before-ね-な-よ-さ', (c) => closesAtNext(c) || /^[ねなよさ]/.test(c.rest)),
    ],
  },
];
const ENDING_BY_CHAR = new Map(ENDING_RULES.map((rule) => [rule.char, rule]));

/** The grammar entry of a spoken ending at a place in the line, or null. */
export function spokenEnding(char: string, context: EndingContext): GrammarEntry | null {
  const rule = ENDING_BY_CHAR.get(char);
  return rule && fires(rule, context) ? rule.entry : null;
}
/** Whether a character may be a spoken ending at all (so the caller builds a context only for those). */
export const mayEndSpoken = (char: string): boolean => ENDING_BY_CHAR.has(char);

// --- Emphasis inside a word: a っ or ー that the dictionary form leaves out -------------------------------------------------

/** Hiragana that are a full mora of their own (not small, not っ). */
export const FULL_KANA = 'あいうえおか-ぢつ-もやゆよ-ろわ-ゔ';

/** Text with emphasis inside, as the word is written plainly: where `when` matches and `unless` does not. */
export interface StressRule {
  id: string;
  when: RegExp;
  unless?: RegExp;
  plain: (text: string) => string;
}
/**
 * A っ of emphasis inside a word, as the word is written plainly (docs/breakdown.md 7.6.8): after the first katakana (ウッソ,
 * ヤッバい: ウソ, ヤバい), between kanji (最っ高: 最高), between a katakana word said twice (コリッコリ: コリコリ); after the
 * first hiragana of an adjective's stem, which is that stem cut off with っ (すっご: すごっ); and a rough adjective's え said
 * short after a kanji (危ねっ: 危ねえ). A ー before イ in katakana draws out a word that goes on in hiragana (ヤバーい: ヤバい).
 */
export const STRESS_RULES: readonly StressRule[] = [
  { id: 'katakana-small-tsu-after-the-first', when: /^[ァ-ヺ]ッ[ァ-ヺ]/, plain: (text) => text[0] + text.slice(2) },
  { id: 'katakana-long-mark-before-い', when: /[ァ-ヺ]ー+い/, plain: (text) => text.replace(/(?<=[ァ-ヺ])ー+(?=い)/g, '') },
  { id: 'small-tsu-between-kanji', when: /\p{Script=Han}っ\p{Script=Han}/u, plain: (text) => text.replace(/(?<=\p{Script=Han})っ(?=\p{Script=Han})/gu, '') },
  { id: 'katakana-word-said-twice-with-ッ', when: /^([ァ-ヺ]{2,})ッ\1$/, plain: (text) => text.replace(/^(.+)ッ\1$/, '$1$1') },
  {
    id: 'adjective-stem-cut-off-with-っ',
    when: new RegExp(`^[ぁ-ゖ]っ[${FULL_KANA}][ぁ-ゖ]*$`),
    unless: /^.っ[たてと]/,
    plain: (text) => text[0] + text.slice(2) + 'っ',
  },
  { id: 'rough-え-short-after-kanji', when: /^\p{Script=Han}+[けげせぜてでねべぺめれ]っ$/u, plain: (text) => `${text.slice(0, -1)}え` },
];

/** The plain forms text with emphasis inside may have. */
export function stressedInside(text: string): string[] {
  return STRESS_RULES.filter((rule) => rule.when.test(text) && !(rule.unless?.test(text) ?? false)).map((rule) => rule.plain(text));
}

/** The rough めえ of まえ (おめえ, てめー: お前, 手前). */
export const ROUGH_MAE: StressRule = { id: 'rough-めえ', when: /^[おて]め[えー]$/, plain: (text) => `${text[0]}まえ` };
/** The まえ form of a rough めえ, or null. */
export const roughMae = (text: string): string | null => (ROUGH_MAE.when.test(text) ? ROUGH_MAE.plain(text) : null);

// --- Katakana: loanwords against speech written in katakana ---------------------------------------------------------------

const VOWEL_ROWS = ['あかさたなはまやらわがざだばぱぁゃ', 'いきしちにひみりぎじぢびぴぃ', 'うくすつぬふむゆるぐずづぶぷぅゅ', 'えけせてねへめれげぜでべぺぇ', 'おこそとのほもよろをごぞどぼぽぉょ'];
/** The vowel (あ, い, う, え, お) a hiragana kana ends in, or undefined. */
export const vowelOf = (kana: string | undefined): string | undefined => (kana ? 'あいうえお'[VOWEL_ROWS.findIndex((row) => row.includes(kana))] : undefined);
const SMALL_VOWEL_OF: Record<string, string> = { ァ: 'あ', ィ: 'い', ゥ: 'う', ェ: 'え', ォ: 'お' };

/**
 * Katakana shaped like a loanword or a foreign name, never read as speech written in katakana: a long mark inside it, ヴ,
 * or a small vowel that is not the kana before it drawn out (ティ, ファ, ウィ; ハァ is drawn out). Any one sign is enough.
 */
export const LOANWORD_SIGNS: readonly { id: string; shows: (run: string) => boolean }[] = [
  { id: 'ヴ-or-a-kana-for-foreign-sounds', shows: (run) => /[ヴヵヶヷ-ヺ]/.test(run) },
  { id: 'long-mark-inside', shows: (run) => /ー(?!ー*$)/.test(run) },
  {
    id: 'small-vowel-not-drawing-out-the-kana-before',
    shows: (run) => {
      const chars = Array.from(run);
      return chars.some((ch, at) => ch in SMALL_VOWEL_OF && (at === 0 || vowelOf(toHiragana(chars[at - 1])) !== SMALL_VOWEL_OF[ch]));
    },
  },
];
export const loanwordShaped = (run: string): boolean => LOANWORD_SIGNS.some((sign) => sign.shows(run));

/** What a run of katakana is asked: whether it may be speech written in katakana. */
export interface KatakanaRunContext {
  run: string;
  /** The character before it ('' at the start). */
  charBefore: string;
  /** The breakdown could not read text over the run. */
  overUnreadText: () => boolean;
}
/**
 * Speech written in katakana for effect (ナニイッテルンダ, ヲ殺ス, ヲスル): the runs of katakana that hold text the breakdown
 * could not read, unless they are shaped like a loanword, to be tried in hiragana. Three katakana or more, or after a kanji as
 * its kana (殺ス), or with ヲ: two alone are mostly slang cut short (ギリ, ガタ). A word said twice is a mimetic word (バテバテ,
 * ガンガン), not speech.
 */
export const SPEECH_IN_KATAKANA: FormRule<KatakanaRunContext> = {
  id: 'speech-in-katakana',
  conditions: [
    when('not-shaped-like-a-loanword', (c) => !loanwordShaped(c.run)),
    when('not-a-word-said-twice', (c) => !/^(.+)\1$/.test(c.run)),
    when('three-katakana-or-ヲ-or-after-a-kanji', (c) => c.run.length >= 3 || c.run.includes('ヲ') || isKanji(c.charBefore)),
    when('holds-text-the-breakdown-could-not-read', (c) => c.overUnreadText()),
  ],
};

/** Whether a piece is one the breakdown could not read (not a name, not a sound) and has Japanese in it. */
export const unread = (piece: Piece): boolean => piece.kind === 'unknown' && !piece.name && !piece.sound && /[ぁ-ゖァ-ヺ\p{Script=Han}]/u.test(piece.text);
export const overlaps = (piece: Piece, start: number, end: number): boolean => piece.start < end && piece.start + piece.text.length > start;

/** What the check that katakana runs read as speech asks: the line read both ways. */
export interface SpeechContext {
  /** The pieces of the line with the runs in hiragana, and of the line as written. */
  as: readonly Piece[];
  before: readonly Piece[];
  runs: readonly { start: number; end: number }[];
  /** The line's text. */
  text: string;
  /** The pieces of `as` over a run, and of them the one-mora ones. */
  inRuns: readonly Piece[];
  single: readonly Piece[];
}
export function speechContext(as: readonly Piece[], before: readonly Piece[], runs: readonly { start: number; end: number }[], text: string): SpeechContext {
  const inRuns = as.filter((p) => p.kind !== 'punctuation' && runs.some((r) => overlaps(p, r.start, r.end)));
  const mora = (p: Piece) => Array.from(p.text).filter((ch) => !/[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]/.test(ch)).length;
  return { as, before, runs, text, inRuns, single: inRuns.filter((p) => mora(p) === 1) };
}
/**
 * Whether the line read with its katakana runs in hiragana reads them, without shredding a Korean word or a loanword into
 * kana words (カム + サ + ハ + ムニ + ダ): no unknown piece (or sound) over them, no piece taking kana from outside them,
 * one-mora pieces few, no word spelt in katakana or less common in kanji, some grammar; and fewer unknown pieces in the line.
 */
export const READS_AS_SPEECH: FormRule<SpeechContext> = {
  id: 'reads-as-speech',
  conditions: [
    when('no-unknown-piece-over-the-runs', (c) => !c.inRuns.some((p) => p.kind === 'unknown')),
    // A piece may reach past a run only over kanji (殺ス), not take kana outside it (受け止めたレジィ is not たれ + じぃ).
    when('no-piece-takes-kana-from-outside', (c) => {
      const inRun = (at: number) => c.runs.some((r) => r.start <= at && at < r.end);
      return !c.inRuns.some((p) => {
        for (let at = p.start; at < p.start + p.text.length; at += 1) if (!inRun(at) && !isKanji(c.text[at])) return true;
        return false;
      });
    }),
    // One-mora pieces (チャ is one): never a word, and a particle only inside a run or ヲ.
    when('no-one-mora-word-or-edge-piece', (c) => {
      const atEdge = (p: Piece) => c.runs.some((r) => p.start === r.start || p.start + p.text.length === r.end);
      return !c.single.some((p) => p.kind === 'word' || (atEdge(p) && !/^[ヲを]$/.test(p.text)));
    }),
    when('one-mora-pieces-few', (c) => c.single.length <= Math.max(1, c.inRuns.length / 3)),
    // No less common word spelt in kanji (not ジャンジョリム as ジャン + ジョ + リム 吏務, ヤッバ as 矢場, ネバネ as ネ + バネ).
    when('no-less-common-kanji-word', (c) => !c.inRuns.some((p) => p.kind === 'word' && p.match.word.common === false && hasKanji(p.match.word.word))),
    // A word spelt in katakana means the run was katakana words after all (タリバン is not タリ + バン, ワンギリ not ワン + ぎり).
    when('no-word-spelt-in-katakana', (c) => !c.inRuns.some((p) => p.kind === 'word' && /[ァ-ヺ]/.test(p.match.word.word))),
    // Speech has grammar in it: a particle or ending, an inflected word, or kana after a kanji (殺ス); bare nouns are a name or
    // a loanword (バルカン is not ばる + かん). An ending opening a run is none (ヤンボー is not やん + 棒).
    when('has-grammar', (c) =>
      c.inRuns.some(
        (p) =>
          (p.kind === 'grammar' && !(p.grammar.kind !== 'particle' && c.runs.some((r) => r.start === p.start))) ||
          (p.kind === 'word' && (p.match.steps.length > 0 || c.runs.some((r) => p.start < r.start && overlaps(p, r.start, r.end)))),
      ),
    ),
    when('fewer-unread-pieces', (c) => c.as.filter(unread).length < c.before.filter(unread).length),
  ],
};
