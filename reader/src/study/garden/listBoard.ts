import {
  GROWN_STAGES,
  STAGE_KANJI,
  STAGE_NAME,
  bedsFrom,
  grovePlants,
  stageForBox,
  stageGroups,
  type BedKey,
  type GrownStage,
  type Plant,
} from '@/utils/garden';

/** The List view's columns (docs/pc-garden.md 3.7): thirsty first, each stage, then the kanji tree. */
export type ColumnKey = 'thirsty' | GrownStage;

export interface BoardColumn {
  key: ColumnKey;
  /** The stage's kanji ("芽") or the word for the thirsty column. */
  glyph: string;
  title: string;
  plants: Plant[];
}

export type BedChoice = BedKey | 'all';

/** The plants of one bed, or of every bed. */
export function plantsInBed(plants: Plant[], bed: BedChoice): Plant[] {
  if (bed === 'all') return plants;
  return bedsFrom(plants).find((b) => b.key === bed)?.plants ?? [];
}

/** Bed chips in order: All, then each bed that has plants (N5 first, 他 last). */
export function bedChoices(plants: Plant[]): BedChoice[] {
  return ['all', ...bedsFrom(plants).map((b) => b.key)];
}

/** Step `by` beds from `current` along the chips, stopping at either end. */
export function stepBed(choices: BedChoice[], current: BedChoice, by: 1 | -1): BedChoice {
  const at = Math.max(0, choices.indexOf(current));
  return choices[Math.min(choices.length - 1, Math.max(0, at + by))];
}

/**
 * Every column is always there, even empty, so the board keeps its shape as the garden grows. The last column is
 * the kanji tree: mastered kanji that aren't thirsty (`isGraduated`).
 */
export function boardColumns(plants: Plant[]): BoardColumn[] {
  const groups = new Map(stageGroups(plants).map((g) => [g.key, g.plants]));
  const columns: BoardColumn[] = [
    { key: 'thirsty', glyph: '渇', title: 'Thirsty', plants: groups.get('thirsty') ?? [] },
  ];
  for (const stage of GROWN_STAGES) {
    const inTree = stage === 'tree';
    columns.push({
      key: stage,
      glyph: STAGE_KANJI[stage],
      title: inTree ? 'In the tree' : STAGE_NAME[stage].replace(/^an? /, ''),
      plants: inTree ? grovePlants(plants) : groups.get(stage) ?? [],
    });
  }
  return columns;
}

/** Which column a plant stands in. */
export function columnOf(plant: Plant): ColumnKey {
  if (plant.thirsty) return 'thirsty';
  return stageForBox(plant.box);
}
