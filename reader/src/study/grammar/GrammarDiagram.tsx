import type { ComponentType } from 'react';

import type { DiagramEntry, DiagramKind } from '@/utils/grammarDiagrams';

import { CertaintyDiagram } from './diagrams/CertaintyDiagram';
import { DirectionDiagram } from './diagrams/DirectionDiagram';
import { KeigoDiagram } from './diagrams/KeigoDiagram';
import { KosoadoDiagram } from './diagrams/KosoadoDiagram';
import { PlacesDiagram } from './diagrams/PlacesDiagram';
import { TimelineDiagram } from './diagrams/TimelineDiagram';
import type { DiagramProps } from './diagrams/types';

const RENDERERS: Record<DiagramKind, ComponentType<DiagramProps>> = {
  kosoado: KosoadoDiagram,
  places: PlacesDiagram,
  certainty: CertaintyDiagram,
  direction: DirectionDiagram,
  timeline: TimelineDiagram,
  keigo: KeigoDiagram,
};

/** A grammar diagram (utils/grammarDiagrams.ts, as KanjiApp's components/GrammarDiagram.tsx), drawn by its kind's renderer. */
export function GrammarDiagram({ diagram, highlight }: { diagram: DiagramEntry; highlight?: string }) {
  const Renderer = RENDERERS[diagram.kind];
  return <Renderer id={diagram.id} highlight={highlight} />;
}
