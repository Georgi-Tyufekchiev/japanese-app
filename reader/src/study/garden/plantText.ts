import { leitnerName } from '@/types/kanji';
import { STAGE_NAME, stageForBox, type Plant } from '@/utils/garden';

/** What a screen reader and a hover title say about a plant: "学, a bud, Confident, thirsty". */
export function describePlant(plant: Plant): string {
  const parts = [plant.literal, STAGE_NAME[stageForBox(plant.box)], leitnerName(plant.box)];
  if (plant.thirsty) parts.push('thirsty');
  if (plant.tricky) parts.push('tricky kanji');
  return parts.join(', ');
}

/** The scroll's hover line, in parts so the thirsty one can be coloured: 学 · a bud · Confident · due today. */
export function tooltipParts(plant: Plant): { text: string; tone?: 'thirsty' | 'tricky' }[] {
  const parts: { text: string; tone?: 'thirsty' | 'tricky' }[] = [
    { text: STAGE_NAME[stageForBox(plant.box)] },
    { text: leitnerName(plant.box) },
  ];
  if (plant.thirsty) parts.push({ text: 'due today', tone: 'thirsty' });
  if (plant.tricky) parts.push({ text: 'Tricky kanji', tone: 'tricky' });
  return parts;
}
