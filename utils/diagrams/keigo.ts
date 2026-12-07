import type { DiagramEntry, DiagramText } from './types';

/**
 * Keigo as up and down: the other person (a superior) above, me below. Two diagrams: whose action each kind of
 * keigo is for (respectful for the other person's, humble for my own), and the polite giving verbs as arrows between
 * the two. Every label restates the patterns' refreshers (utils/grammarRefreshers.ts), the patterns themselves
 * (utils/grammarPatterns.ts) or the Giving & receiving page (utils/giving.ts POLITE_VERBS, DIRECTIONS), in ruby
 * bracket syntax (utils/ruby.ts).
 */

/** One tier of the whose-action diagram: whose action, the kind of keigo for it, its pattern and its forms. */
export interface KeigoTier {
  /** Whose action: the other person's (above) or my own (below). */
  side: 'other' | 'mine';
  /** The tier's name (keigo-respectful meaning, keigo-humble point 1). */
  who: string;
  /** The kind of keigo (the pattern's title). */
  kind: string;
  /** The pattern this tier is: its page marks it. */
  patternId: 'keigo-respectful' | 'keigo-humble';
  /** The regular form (the pattern's title). */
  form: string;
  /** The special verbs (the refresher's point), each a tap to hear. */
  verbs: readonly string[];
}

/** Top to bottom: the other person, then me. */
export const KEIGO_TIERS: readonly KeigoTier[] = [
  {
    side: 'other',
    who: 'The other person',
    kind: 'Respectful',
    patternId: 'keigo-respectful',
    form: 'お〜になる',
    verbs: ['いらっしゃる', 'おっしゃる', '召[め]し上[あ]がる', 'なさる'],
  },
  {
    side: 'mine',
    who: 'Me',
    kind: 'Humble',
    patternId: 'keigo-humble',
    form: 'お〜する',
    verbs: ['申[もう]す', '参[まい]る', '伺[うかが]う', '拝見[はいけん]する', '存[ぞん]じる'],
  },
];

/** The two tiers of the polite-giving diagram (POLITE_VERBS' notes: a superior, me). */
export const POLITE_SIDES = { superior: 'Superior', mine: 'Me' } as const;

/** One verb of the polite-giving diagram: the thing goes up to the superior, or down to me (utils/giving.ts POLITE_VERBS). */
export interface PoliteGift {
  verb: string;
  /** POLITE_VERBS' meaning: the plain verb it stands for, and how. */
  meaning: string;
  /** The superior's end of the arrow, with its particle (the pattern's note, POLITE_VERBS' examples). */
  superior: string;
  /** My end, with its particle (as the plain verb's row of DIRECTIONS). */
  mine: string;
  /** The thing goes up from me to the superior (差し上げる); otherwise down to me (くださる, いただく). */
  up: boolean;
}

/** Left to right in POLITE_VERBS' order (without やる), the giving diagram's あげる, くれる, もらう. */
export const POLITE_GIFTS: readonly PoliteGift[] = [
  { verb: '差[さ]し上[あ]げる', meaning: 'あげる, humbly', superior: '先生[せんせい]に', mine: '私[わたし]は', up: true },
  { verb: 'くださる', meaning: 'くれる, respectfully', superior: '先生[せんせい]が', mine: '私[わたし]に', up: false },
  { verb: 'いただく', meaning: 'もらう, humbly', superior: '先生[せんせい]に・から', mine: '私[わたし]は', up: false },
];

/** The part of a keigo diagram a pattern's page marks: its tier, or the arrows of the polite giving verbs. */
export const keigoPartFor = (patternId: string | undefined): KeigoTier['side'] | 'gifts' | undefined =>
  patternId === 'giving-polite' ? 'gifts' : KEIGO_TIERS.find((tier) => tier.patternId === patternId)?.side;

/** The keigo diagrams (utils/grammarDiagrams.ts): which patterns each one draws. */
export const KEIGO_DIAGRAMS: readonly DiagramEntry[] = [
  { kind: 'keigo', id: 'keigo', title: 'Whose action', patternIds: ['keigo-respectful', 'keigo-humble'] },
  { kind: 'keigo', id: 'giving-polite', title: 'Up and down', patternIds: ['giving-polite'] },
];

/** Every label of these diagrams that can hold Japanese, for the furigana check (grammarFurigana.test.ts). */
export const KEIGO_DIAGRAM_TEXTS: readonly DiagramText[] = [
  ...KEIGO_TIERS.flatMap((tier) => [
    { where: `keigo ${tier.patternId}.form`, text: tier.form },
    ...tier.verbs.map((verb, index) => ({ where: `keigo ${tier.patternId}.verbs[${index}]`, text: verb })),
  ]),
  ...POLITE_GIFTS.flatMap((gift, index) => [
    { where: `giving-polite [${index}].verb`, text: gift.verb },
    { where: `giving-polite [${index}].meaning`, text: gift.meaning },
    { where: `giving-polite [${index}].superior`, text: gift.superior },
    { where: `giving-polite [${index}].mine`, text: gift.mine },
  ]),
];
