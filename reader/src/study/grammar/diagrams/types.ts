/** What every diagram renderer takes (reader/src/study/grammar/GrammarDiagram.tsx). */
export interface DiagramProps {
  /** The diagram's id (utils/grammarDiagrams.ts). */
  id: string;
  /** The pattern whose page or sheet shows it: its part of the diagram is marked. None on a reference page. */
  highlight?: string;
}
