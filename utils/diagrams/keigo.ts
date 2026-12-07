import type { DiagramEntry, DiagramText } from './types';

/** The keigo diagrams (utils/grammarDiagrams.ts): which patterns each one draws. Filled in with the diagram. */
export const KEIGO_DIAGRAMS: readonly DiagramEntry[] = [];

/** Every label of these diagrams that can hold Japanese, for the furigana check (grammarFurigana.test.ts). */
export const KEIGO_DIAGRAM_TEXTS: readonly DiagramText[] = [];
