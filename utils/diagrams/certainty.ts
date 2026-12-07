import type { DiagramEntry, DiagramText } from './types';

/** The certainty diagrams (utils/grammarDiagrams.ts): which patterns each one draws. Filled in with the diagram. */
export const CERTAINTY_DIAGRAMS: readonly DiagramEntry[] = [];

/** Every label of these diagrams that can hold Japanese, for the furigana check (grammarFurigana.test.ts). */
export const CERTAINTY_DIAGRAM_TEXTS: readonly DiagramText[] = [];
