import type { DiagramEntry, DiagramText } from './types';

/**
 * The direction diagrams: てくる comes towards a mark (the speaker, now), ていく goes away from it, drawn in the arrows
 * of the Giving & receiving diagram (utils/giving.ts). Every label restates the pattern's refresher point or its own
 * example (utils/grammarRefreshers.ts, utils/grammarPatterns.ts), in ruby bracket syntax as it is there.
 */

/** One arrow: a pattern's use, its example word, and whether it comes to the mark (てくる) or leaves it (ていく). */
export interface DirectionArrow {
  patternId: string;
  /** The use, as the refresher point says it. */
  label: string;
  /** The example word, as the refresher point or the pattern's example writes it; a tap says it. */
  word: string;
  /** Comes to the mark (drawn before it, pointing in); otherwise leaves it (drawn after it, pointing out). */
  toMark: boolean;
}

/** A row of meaning: the mark the arrows meet (indigo, like "my side") and its arrows. */
export interface DirectionGroup {
  label: string;
  mark: string;
  arrows: readonly DirectionArrow[];
}

/** A direction diagram: its rows of meaning. */
export interface DirectionDrawing {
  id: string;
  groups: readonly DirectionGroup[];
}

export const DIRECTION_DRAWINGS: readonly DirectionDrawing[] = [
  {
    id: 'te-kuru-iku',
    groups: [
      {
        label: 'Place',
        mark: 'Speaker',
        arrows: [
          { patternId: 'te-kuru', label: 'Do it and come back', word: '買[か]ってくる', toMark: true },
          { patternId: 'te-kuru', label: 'Towards the speaker', word: '聞[き]こえてくる', toMark: true },
          // The point has no example; the word is from the pattern's own: 鳥[とり]が遠[とお]くへ飛[と]んでいく。
          { patternId: 'te-iku', label: 'Do it and go', word: '飛[と]んでいく', toMark: false },
        ],
      },
      {
        label: 'Time',
        mark: 'Now',
        arrows: [
          { patternId: 'te-kuru', label: 'A change up to now', word: '寒[さむ]くなってきた', toMark: true },
          { patternId: 'te-iku', label: 'A change from now on', word: '増[ふ]えていく', toMark: false },
        ],
      },
    ],
  },
];

/** A direction diagram's drawing by its id. */
export const directionDrawing = (id: string): DirectionDrawing | undefined => DIRECTION_DRAWINGS.find((d) => d.id === id);

/** The direction diagrams (utils/grammarDiagrams.ts): which patterns each one draws. */
export const DIRECTION_DIAGRAMS: readonly DiagramEntry[] = [
  { kind: 'direction', id: 'te-kuru-iku', title: 'Which way', patternIds: ['te-kuru', 'te-iku'] },
];

/** Every label of these diagrams that can hold Japanese, for the furigana check (grammarFurigana.test.ts). */
export const DIRECTION_DIAGRAM_TEXTS: readonly DiagramText[] = DIRECTION_DRAWINGS.flatMap((d) =>
  d.groups.flatMap((g) => g.arrows.map((a) => ({ where: `${d.id} ${g.label} ${a.label}`, text: a.word }))),
);
