import type { DiagramEntry, DiagramText } from './types';

/**
 * The certainty diagrams: how sure a guess is (はず → でしょう → かもしれない, one line) and what it is based on (what
 * you see, notice or heard, with its endings). Every label restates the Sentence endings page (utils/sentenceEndings.ts:
 * the endings, their notes and the two "Which one?" tables) or the patterns' refreshers (utils/grammarRefreshers.ts);
 * only the order of the scale is drawn, never an amount. Ruby bracket syntax (utils/ruby.ts). Shared code: no React.
 */

/** The certainty diagrams (utils/grammarDiagrams.ts): which patterns each one draws. */
export const CERTAINTY_DIAGRAMS: readonly DiagramEntry[] = [
  { kind: 'certainty', id: 'certainty', title: 'How sure', patternIds: ['hazu', 'deshou', 'kamoshirenai'] },
  { kind: 'certainty', id: 'evidence', title: 'Based on', patternIds: ['sou-looks', 'you-da', 'mitai', 'sou-hearsay', 'rashii'] },
];

/** The Sentence endings group (utils/sentenceEndings.ts) both diagrams sit by on that page, after its "Which one?" tables. */
export const CERTAINTY_ENDINGS_GROUP = 'Guessing and hearsay';

/** An ending drawn in a diagram: its pattern (the part `highlight` marks), the ending, and one short label. */
export interface DiagramEnding {
  patternId: string;
  ending: string;
  label: string;
}

/**
 * The How sure line, from the surest: the row "How sure" of the はず・でしょう・かもしれない table (はず: "Sure, from
 * what you know"; でしょう: "Fairly sure"; かもしれない: "Not sure"; also かもしれない's note "Less sure than でしょう").
 */
export const CERTAINTY_SCALE: readonly DiagramEnding[] = [
  { patternId: 'hazu', ending: 'はず', label: 'Sure' },
  { patternId: 'deshou', ending: 'でしょう', label: 'Fairly sure' },
  { patternId: 'kamoshirenai', ending: 'かもしれない', label: 'Not sure' },
];

/** The line under the How sure diagram: the rest of はず's cell ("Sure, from what you know"; hazu's first point). */
export const CERTAINTY_NOTE = 'はず: from what you know';

/** Where a guess comes from, which the picture draws as an eye, a magnifier or an ear. */
export type EvidenceSourceKey = 'see' | 'notice' | 'hear';

/** One source of the Based on diagram and its endings. */
export interface EvidenceSource {
  key: EvidenceSourceKey;
  label: string;
  endings: readonly DiagramEnding[];
}

/**
 * The Based on diagram: the row "Based on" of the そう・そうだ・らしい・みたい table, one source per kind of evidence.
 * - そう: "What you see"; label its meaning on the page ("looks …").
 * - ようだ and みたい: "What you notice" (also you-da's first point); ようだ is "More formal than みたい" (you-da's
 *   note), みたい "The casual ようだ" (its note on the page).
 * - そうだ ("What you were told") and らしい ("What you heard or read"): rashii's note "Adds your own judgment; そうだ
 *   and って just pass on what you heard" (そうだ's note on the page: "Passes on what you heard").
 */
export const EVIDENCE_SOURCES: readonly EvidenceSource[] = [
  {
    key: 'see',
    label: 'What you see',
    endings: [{ patternId: 'sou-looks', ending: 'そう', label: 'Looks …' }],
  },
  {
    key: 'notice',
    label: 'What you notice',
    endings: [
      { patternId: 'you-da', ending: 'ようだ', label: 'More formal' },
      { patternId: 'mitai', ending: 'みたい', label: 'Casual' },
    ],
  },
  {
    key: 'hear',
    label: 'What you heard',
    endings: [
      { patternId: 'sou-hearsay', ending: 'そうだ', label: 'Passes it on' },
      { patternId: 'rashii', ending: 'らしい', label: 'Adds your judgment' },
    ],
  },
];

/** The line under the Based on diagram: the two そう apart (sou-hearsay's points; the table's "After a verb" row). */
export const EVIDENCE_NOTE = 'ます-stem + そう, plain form + そうだ';

/** Every label of these diagrams that can hold Japanese, for the furigana check (grammarFurigana.test.ts). */
export const CERTAINTY_DIAGRAM_TEXTS: readonly DiagramText[] = [
  ...CERTAINTY_SCALE.flatMap((stop) => [
    { where: `certainty ${stop.patternId}.ending`, text: stop.ending },
    { where: `certainty ${stop.patternId}.label`, text: stop.label },
  ]),
  { where: 'certainty note', text: CERTAINTY_NOTE },
  ...EVIDENCE_SOURCES.flatMap((source) => [
    { where: `evidence ${source.key}.label`, text: source.label },
    ...source.endings.flatMap((item) => [
      { where: `evidence ${item.patternId}.ending`, text: item.ending },
      { where: `evidence ${item.patternId}.label`, text: item.label },
    ]),
  ]),
  { where: 'evidence note', text: EVIDENCE_NOTE },
];
