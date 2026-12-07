import type { ComponentType } from 'react';

import { CertaintyDiagram } from '@/components/diagrams/CertaintyDiagram';
import { DirectionDiagram } from '@/components/diagrams/DirectionDiagram';
import { KeigoDiagram } from '@/components/diagrams/KeigoDiagram';
import { KosoadoDiagram } from '@/components/diagrams/KosoadoDiagram';
import { PlacesDiagram } from '@/components/diagrams/PlacesDiagram';
import { TimelineDiagram } from '@/components/diagrams/TimelineDiagram';
import type { DiagramProps } from '@/components/diagrams/types';
import type { DiagramEntry, DiagramKind } from '@/utils/grammarDiagrams';

const RENDERERS: Record<DiagramKind, ComponentType<DiagramProps>> = {
  kosoado: KosoadoDiagram,
  places: PlacesDiagram,
  certainty: CertaintyDiagram,
  direction: DirectionDiagram,
  timeline: TimelineDiagram,
  keigo: KeigoDiagram,
};

/** A grammar diagram (utils/grammarDiagrams.ts), drawn by its kind's renderer; `highlight` marks the pattern's part. */
export function GrammarDiagram({ diagram, highlight, compact }: { diagram: DiagramEntry; highlight?: string; compact?: boolean }) {
  const Renderer = RENDERERS[diagram.kind];
  return <Renderer id={diagram.id} highlight={highlight} compact={compact} />;
}
