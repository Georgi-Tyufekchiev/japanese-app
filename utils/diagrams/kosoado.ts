import type { DiagramEntry, DiagramText } from './types';

/** The kosoado diagrams (utils/grammarDiagrams.ts): which patterns each one draws. Filled in with the diagram. */
export const KOSOADO_DIAGRAMS: readonly DiagramEntry[] = [];

/** Every label of these diagrams that can hold Japanese, for the furigana check (grammarFurigana.test.ts). */
export const KOSOADO_DIAGRAM_TEXTS: readonly DiagramText[] = [];
