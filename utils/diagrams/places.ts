import type { DiagramEntry, DiagramText } from './types';

/** The places diagrams (utils/grammarDiagrams.ts): which patterns each one draws. Filled in with the diagram. */
export const PLACES_DIAGRAMS: readonly DiagramEntry[] = [];

/** Every label of these diagrams that can hold Japanese, for the furigana check (grammarFurigana.test.ts). */
export const PLACES_DIAGRAM_TEXTS: readonly DiagramText[] = [];
