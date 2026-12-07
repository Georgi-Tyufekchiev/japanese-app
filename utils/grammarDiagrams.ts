import { CERTAINTY_DIAGRAM_TEXTS, CERTAINTY_DIAGRAMS } from '@/utils/diagrams/certainty';
import { DIRECTION_DIAGRAM_TEXTS, DIRECTION_DIAGRAMS } from '@/utils/diagrams/direction';
import { KEIGO_DIAGRAM_TEXTS, KEIGO_DIAGRAMS } from '@/utils/diagrams/keigo';
import { KOSOADO_DIAGRAM_TEXTS, KOSOADO_DIAGRAMS } from '@/utils/diagrams/kosoado';
import { PLACES_DIAGRAM_TEXTS, PLACES_DIAGRAMS } from '@/utils/diagrams/places';
import { TIMELINE_DIAGRAM_TEXTS, TIMELINE_DIAGRAMS } from '@/utils/diagrams/timeline';
import type { DiagramEntry, DiagramText } from '@/utils/diagrams/types';

export type { DiagramEntry, DiagramKind, DiagramText } from '@/utils/diagrams/types';

/**
 * The diagrams for grammar points that a picture shows faster than a sentence (a direction, a place, a time line, a
 * scale), like the Giving & receiving page's. Each pattern listed shows its diagram on its page and its sheet, phone
 * and reader; reference pages show theirs by id. Labels only restate the pattern's own refresher (rules.md 8).
 */
export const GRAMMAR_DIAGRAMS: readonly DiagramEntry[] = [
  ...KOSOADO_DIAGRAMS,
  ...PLACES_DIAGRAMS,
  ...CERTAINTY_DIAGRAMS,
  ...DIRECTION_DIAGRAMS,
  ...TIMELINE_DIAGRAMS,
  ...KEIGO_DIAGRAMS,
];

/** The diagram a grammar pattern shows, if any. */
export const diagramFor = (patternId: string): DiagramEntry | undefined =>
  GRAMMAR_DIAGRAMS.find((diagram) => diagram.patternIds.includes(patternId));

/** A diagram by its id (a reference page shows its own). */
export const diagramById = (id: string): DiagramEntry | undefined => GRAMMAR_DIAGRAMS.find((diagram) => diagram.id === id);

/** Every label of every diagram that can hold Japanese, for the furigana check. */
export const GRAMMAR_DIAGRAM_TEXTS: readonly DiagramText[] = [
  ...KOSOADO_DIAGRAM_TEXTS,
  ...PLACES_DIAGRAM_TEXTS,
  ...CERTAINTY_DIAGRAM_TEXTS,
  ...DIRECTION_DIAGRAM_TEXTS,
  ...TIMELINE_DIAGRAM_TEXTS,
  ...KEIGO_DIAGRAM_TEXTS,
];
