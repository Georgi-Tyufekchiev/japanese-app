import type { GrammarEntry } from '@/utils/grammar';

/**
 * Spoken forms that stand only in some places, as data (docs/breakdown.md 7.4, 7.6.7): the entry a form shows and the
 * conditions of the text round it. utils/sentence.ts reads the tables; utils/__tests__/sentence.readings.test.ts pins
 * where each one fires and where it must not.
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
