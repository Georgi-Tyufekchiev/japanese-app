/**
 * A diagram drawn for a grammar point (utils/grammarDiagrams.ts): which renderer draws it (`kind`), which of that
 * kind's diagrams it is (`id`), its title, and the patterns whose page and sheet show it. Shared code: no React.
 */
export type DiagramKind = 'kosoado' | 'places' | 'certainty' | 'direction' | 'timeline' | 'keigo';

export interface DiagramEntry {
  kind: DiagramKind;
  /** Unique across all diagrams; the renderer of `kind` looks its data up by it. */
  id: string;
  /** Names the diagram: a section label on the pattern page, a heading on a reference page. Sentence case, 1-3 words. */
  title: string;
  /** The patterns that show this diagram (a pattern shows at most one), with their own part marked. */
  patternIds: readonly string[];
}

/** A label of a diagram, in ruby bracket syntax, and where it is (for the furigana check's message). */
export interface DiagramText {
  where: string;
  text: string;
}
