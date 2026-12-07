import { KOSOADO, KOSOADO_COLUMNS, type KosoadoRow } from '../kosoado';
import type { DiagramEntry, DiagramText } from './types';

/** The kosoado diagrams (utils/grammarDiagrams.ts): the こ・そ・あ・ど map, on the pointing-word patterns' pages. */
export const KOSOADO_DIAGRAMS: readonly DiagramEntry[] = [
  { kind: 'kosoado', id: 'kosoado', title: 'Near and far', patternIds: ['kore-sore', 'koko-soko'] },
];

/** Which row of the こそあど table (utils/kosoado.ts) a pattern's map shows: its own four forms. */
export const KOSOADO_PATTERN_ROWS: Readonly<Record<string, string>> = {
  'kore-sore': 'Thing',
  'koko-soko': 'Place',
};

/** The row the map shows with no pattern and no row picked: これ・それ・あれ・どれ. */
export const KOSOADO_DEFAULT_ROW = 'Thing';

/** The two people of the map. */
export const KOSOADO_FIGURES = { me: 'me', you: 'you' } as const;

/** How the two people stand: facing each other, or side by side (then distance counts from them both). */
export type KosoadoArrangement = 'facing' | 'side';

export interface KosoadoLayout {
  key: KosoadoArrangement;
  label: string;
  /** The こ, そ, あ and ど zones' labels, in that order. */
  zones: readonly [string, string, string, string];
}

/**
 * The map's two arrangements. Face to face: the columns of the table (こ near me, そ near you, あ over there, ど
 * which?). Side by side: the Thing row's note and kore-sore's refresher (こ near you both, そ a bit far, あ far).
 */
export const KOSOADO_LAYOUTS: readonly KosoadoLayout[] = [
  {
    key: 'facing',
    label: 'Face to face',
    zones: [KOSOADO_COLUMNS[0].meaning, KOSOADO_COLUMNS[1].meaning, KOSOADO_COLUMNS[2].meaning, KOSOADO_COLUMNS[3].meaning],
  },
  { key: 'side', label: 'Side by side', zones: ['near both', 'a bit far', 'far', KOSOADO_COLUMNS[3].meaning] },
];

/** An arrangement's layout. */
export const kosoadoLayout = (key: KosoadoArrangement): KosoadoLayout =>
  KOSOADO_LAYOUTS.find((layout) => layout.key === key) ?? KOSOADO_LAYOUTS[0];

/** The row of forms the map shows: the one picked (a reference page), else the pattern's own, else これ・それ・あれ・どれ. */
export function kosoadoMapRow(highlight?: string, picked?: string): KosoadoRow {
  const label = picked ?? (highlight ? KOSOADO_PATTERN_ROWS[highlight] : undefined) ?? KOSOADO_DEFAULT_ROW;
  return KOSOADO.find((row) => row.label === label) ?? KOSOADO[0];
}

/** Every label of these diagrams that can hold Japanese, for the furigana check (grammarFurigana.test.ts). */
export const KOSOADO_DIAGRAM_TEXTS: readonly DiagramText[] = [
  ...KOSOADO_DIAGRAMS.map((diagram) => ({ where: `${diagram.id} title`, text: diagram.title })),
  ...Object.entries(KOSOADO_FIGURES).map(([key, text]) => ({ where: `kosoado figure ${key}`, text })),
  ...KOSOADO_LAYOUTS.flatMap((layout) => [
    { where: `kosoado ${layout.key} switch`, text: layout.label },
    ...layout.zones.map((text, index) => ({ where: `kosoado ${layout.key} zone ${index}`, text })),
  ]),
  ...KOSOADO.flatMap((row) => row.forms.map((form) => ({ where: `kosoado ${row.label} form`, text: form.text }))),
];
