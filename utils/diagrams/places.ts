import type { DiagramEntry, DiagramText } from './types';

/**
 * How a particle of place sits against its place, drawn beside it: a dot (where something is), an area (where an action
 * happens), an arrow that ends at the dot (where to), an arrow that only points (towards), a line with both ends
 * (start and end).
 */
export type PlaceMark = 'dot' | 'area' | 'arrive' | 'towards' | 'line';

/** One row of the places diagram: a particle, what it marks, and a place with it. */
export interface PlaceRow {
  /** The particle as written. */
  particle: string;
  /** What a tap says: the particle as it is read (へ is read え). */
  spoken: string;
  /** What the mark names, restating the pattern's refresher. */
  label: string;
  mark: PlaceMark;
  /** A place with the particle, in ruby bracket syntax, taken from the pattern or the Particles page. */
  phrase: string;
  /** The pattern the row belongs to: its rows are marked on its page and sheet. */
  patternId: string;
}

/**
 * The particles of place and motion as one picture, in the Particles page's order of its "Which one?" tables (に・で,
 * then へ・に), then から・まで. Labels restate the refreshers of `ni-target`, `de-place`, `he-direction` and
 * `kara-made` (utils/grammarRefreshers.ts); the phrases are cut from the に・で table's examples (utils/particles.ts),
 * the ni-target note, the de-place note (学校へ行きます) and the kara-made example.
 */
export const PLACE_ROWS: readonly PlaceRow[] = [
  { particle: 'に', spoken: 'に', label: 'Where it is', mark: 'dot', phrase: '公園[こうえん]に', patternId: 'ni-target' },
  { particle: 'で', spoken: 'で', label: 'Where it happens', mark: 'area', phrase: '公園[こうえん]で', patternId: 'de-place' },
  { particle: 'に', spoken: 'に', label: 'Where to', mark: 'arrive', phrase: '学校[がっこう]に', patternId: 'ni-target' },
  { particle: 'へ', spoken: 'え', label: 'Towards', mark: 'towards', phrase: '学校[がっこう]へ', patternId: 'he-direction' },
  { particle: 'から・まで', spoken: 'から、まで', label: 'Start and end', mark: 'line', phrase: '駅[えき]から学校[がっこう]まで', patternId: 'kara-made' },
];

/** The places diagrams (utils/grammarDiagrams.ts): which patterns each one draws. */
export const PLACES_DIAGRAMS: readonly DiagramEntry[] = [
  { kind: 'places', id: 'places', title: 'Place and motion', patternIds: ['ni-target', 'de-place', 'he-direction', 'kara-made'] },
];

/** The rows of a places diagram, by its id (none for an unknown id). */
export const placeRows = (id: string): readonly PlaceRow[] => (id === 'places' ? PLACE_ROWS : []);

/** Every label of these diagrams that can hold Japanese, for the furigana check (grammarFurigana.test.ts). */
export const PLACES_DIAGRAM_TEXTS: readonly DiagramText[] = PLACE_ROWS.flatMap((row) => [
  { where: `places ${row.label} particle`, text: row.particle },
  { where: `places ${row.label} phrase`, text: row.phrase },
]);
