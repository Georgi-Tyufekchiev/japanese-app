/**
 * The garden (docs/garden.md): every started kanji is a plant that grows with its writing box and is thirsty
 * while its writing review is due. Everything here is derived, nothing is stored, so iPhone, iPad and Onigi
 * Reader draw the same garden from the same data.
 */
import type { LeitnerBox } from '@/types/kanji';

import { LAST_STATION } from './tokaido';

export type PlantStage = 'seed' | 'sprout' | 'young' | 'bud' | 'flower' | 'tree';

/** Stages a started kanji can be in (seeds are today's new kanji, not plants yet). */
export type GrownStage = Exclude<PlantStage, 'seed'>;

export const GROWN_STAGES: GrownStage[] = ['sprout', 'young', 'bud', 'flower', 'tree'];

export const STAGE_KANJI: Record<PlantStage, string> = {
  seed: '種',
  sprout: '芽',
  young: '苗',
  bud: '蕾',
  flower: '花',
  tree: '樹',
};

export const STAGE_NAME: Record<PlantStage, string> = {
  seed: 'a seed',
  sprout: 'a sprout',
  young: 'a young plant',
  bud: 'a bud',
  flower: 'a flower',
  tree: 'a bonsai',
};

export function stageForBox(box: LeitnerBox): GrownStage {
  return GROWN_STAGES[box - 1];
}

export interface Plant {
  kanjiId: number;
  literal: string;
  jlpt: number | null;
  box: LeitnerBox;
  /** Its writing review is due today or earlier. */
  thirsty: boolean;
  /** A tricky kanji: shown with a bamboo stake. */
  tricky: boolean;
}

/** A bed per JLPT level (5 = N5), and 'other' for kanji without one. */
export type BedKey = 5 | 4 | 3 | 2 | 1 | 'other';

const BED_ORDER: BedKey[] = [5, 4, 3, 2, 1, 'other'];

export interface Bed {
  key: BedKey;
  plants: Plant[];
  counts: Record<GrownStage, number>;
  thirsty: number;
}

export function bedLabel(key: BedKey): string {
  return key === 'other' ? '他' : `N${key}`;
}

/** The beds that have plants, N5 first and 'other' last. */
export function bedsFrom(plants: Plant[]): Bed[] {
  const byKey = new Map<BedKey, Plant[]>();
  for (const plant of plants) {
    const key: BedKey = plant.jlpt !== null && plant.jlpt >= 1 && plant.jlpt <= 5 ? (plant.jlpt as BedKey) : 'other';
    byKey.set(key, [...(byKey.get(key) ?? []), plant]);
  }
  return BED_ORDER.filter((key) => byKey.has(key)).map((key) => {
    const bedPlants = byKey.get(key)!;
    const counts = { sprout: 0, young: 0, bud: 0, flower: 0, tree: 0 };
    for (const plant of bedPlants) counts[stageForBox(plant.box)] += 1;
    return { key, plants: bedPlants, counts, thirsty: bedPlants.filter((p) => p.thirsty).length };
  });
}

/** The bed the scene opens on: the one with the most thirsty plants, else the first (lowest level). */
export function defaultBed(beds: Bed[]): BedKey | null {
  if (beds.length === 0) return null;
  const thirstiest = beds.reduce((best, bed) => (bed.thirsty > best.thirsty ? bed : best));
  return thirstiest.thirsty > 0 ? thirstiest.key : beds[0].key;
}

/**
 * The pots the shelf shows: thirsty ones first (so watering always shows), then one of each stage in turn,
 * most grown first, so a bed shows its range. Within a stage, by kanji id.
 */
export function shelfSample(plants: Plant[], size: number): Plant[] {
  const byId = (a: Plant, b: Plant) => a.kanjiId - b.kanjiId;
  const thirsty = plants.filter((p) => p.thirsty).sort(byId);
  if (thirsty.length >= size) return thirsty.slice(0, size);
  const queues = [...GROWN_STAGES]
    .reverse()
    .map((stage) => plants.filter((p) => !p.thirsty && stageForBox(p.box) === stage).sort(byId));
  const picked = [...thirsty];
  while (picked.length < size && queues.some((q) => q.length > 0)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next && picked.length < size) picked.push(next);
    }
  }
  return picked;
}

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export const SEASON_LABEL: Record<Season, string> = {
  spring: '春 · Spring',
  summer: '夏 · Summer',
  autumn: '秋 · Autumn',
  winter: '冬 · Winter',
};

/** The season of a local date YYYY-MM-DD: spring Mar–May, summer Jun–Aug, autumn Sep–Nov, winter Dec–Feb. */
export function seasonFor(date: string): Season {
  const month = Number(date.slice(5, 7));
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

export type Gift = 'daruma' | 'furin' | 'chochin' | 'yosegi' | 'yunomi' | 'maneki' | 'noren' | 'sensu';

/** Where a gift goes: the Dashboard, a slot on the shelf, or hung above the shelf. */
export type GiftPlace = 'dashboard' | 'shelf' | 'aboveShelf';

export interface GiftInfo {
  gift: Gift;
  /** The station that sends Tama home with it. */
  station: number;
  name: string;
  english: string;
  story: string;
  place: GiftPlace;
  /** Where it shows, for the gifts list. */
  where: string;
}

/**
 * Gifts (お土産, docs/garden.md 3.5): some stations send Tama home with a gift, mostly the place's speciality. They
 * come with the journey, so they only ever accumulate. In station order.
 */
export const GIFTS: GiftInfo[] = [
  {
    gift: 'daruma',
    station: 2,
    name: 'だるま',
    english: 'Daruma',
    story: 'From the Kawasaki Daishi daruma market. One eye is painted for a wish; the other waits for Kyoto.',
    place: 'dashboard',
    where: 'beside Today on the Dashboard',
  },
  {
    gift: 'furin',
    station: 5,
    name: '風鈴',
    english: 'Wind chime',
    story: 'A glass wind chime Tama found on the road.',
    place: 'dashboard',
    where: 'by your greeting',
  },
  {
    gift: 'chochin',
    station: 9,
    name: '提灯',
    english: 'Odawara lantern',
    story: 'Odawara is famous for its folding paper lanterns, made for travellers on the Tōkaidō.',
    place: 'aboveShelf',
    where: 'above the shelf, glowing at night',
  },
  {
    gift: 'yosegi',
    station: 10,
    name: '寄木細工',
    english: 'Marquetry box',
    story: 'Hakone’s boxes are inlaid with patterns of different woods.',
    place: 'shelf',
    where: 'on the shelf',
  },
  {
    gift: 'yunomi',
    station: 19,
    name: '湯呑',
    english: 'Shizuoka tea',
    story: 'Fuchū, today’s Shizuoka, is green tea country.',
    place: 'shelf',
    where: 'beside Tama’s basket',
  },
  {
    gift: 'maneki',
    station: 30,
    name: '招き猫',
    english: 'Beckoning cat',
    story: 'A beckoning cat for good luck, found on the road. Tama approves.',
    place: 'shelf',
    where: 'on the shelf',
  },
  {
    gift: 'noren',
    station: 40,
    name: '有松絞り',
    english: 'Tie-dye noren',
    story: 'Arimatsu, by Narumi, is famous for its shibori tie-dye; this noren has 庭 on it.',
    place: 'aboveShelf',
    where: 'across the top of the shelf',
  },
  {
    gift: 'sensu',
    station: LAST_STATION,
    name: '扇子',
    english: 'Folding fan',
    story: 'A fan from Kyoto, at the end of the road. The daruma gets its second eye.',
    place: 'dashboard',
    where: 'behind your greeting',
  },
];

/** The gifts Tama has brought home so far. */
export function giftsFor(stationsReached: number): Gift[] {
  return GIFTS.filter((g) => stationsReached >= g.station).map((g) => g.gift);
}

/** The next gift and the station that brings it, or null once all are home. */
export function nextGift(stationsReached: number): GiftInfo | null {
  return GIFTS.find((g) => stationsReached < g.station) ?? null;
}

/** The gift a station sends home, if any. */
export function giftAt(station: number): GiftInfo | null {
  return GIFTS.find((g) => g.station === station) ?? null;
}
