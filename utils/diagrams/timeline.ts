import type { DiagramEntry, DiagramText } from './types';

/** The timeline diagrams (utils/grammarDiagrams.ts): which patterns each one draws. Filled in with the diagram. */
export const TIMELINE_DIAGRAMS: readonly DiagramEntry[] = [];

/** Every label of these diagrams that can hold Japanese, for the furigana check (grammarFurigana.test.ts). */
export const TIMELINE_DIAGRAM_TEXTS: readonly DiagramText[] = [];
