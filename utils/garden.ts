/**
 * The garden (docs/garden.md): every started kanji is a plant that grows with its writing box and is thirsty
 * while its writing review is due. Everything here is derived, nothing is stored, so iPhone, iPad and Onigi
 * Reader draw the same garden from the same data.
 */
import type { LeitnerBox } from '@/types/kanji';

import { legOf, roadById, type RoadId } from './roads';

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
  /** When it was last watered (its last writing review, or its box set by hand), ISO; null if never. */
  lastReview: string | null;
}

/**
 * A mastered kanji that isn't thirsty has graduated: it leaves the shelf for the grove (docs/garden.md 3.6). When its
 * review comes due it is back on the shelf to be watered.
 */
export function isGraduated(plant: Plant): boolean {
  return plant.box === 5 && !plant.thirsty;
}

/** Most recently watered first, never-watered last, then by kanji id. */
function byRecentWatering(a: Plant, b: Plant): number {
  if (a.lastReview !== b.lastReview) {
    if (a.lastReview === null) return 1;
    if (b.lastReview === null) return -1;
    return a.lastReview < b.lastReview ? 1 : -1;
  }
  return a.kanjiId - b.kanjiId;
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
 * The active shelf (docs/garden.md 3.2): the pots that matter now, however big the garden grows. Thirsty ones first
 * (so watering always shows), then the most recently watered; when that leaves room (a bed nearly all mastered), the
 * most recently mastered kanji stand there as bonsai, so the shelf is never bare.
 */
export function shelfSample(plants: Plant[], size: number): Plant[] {
  const active = plants.filter((p) => !isGraduated(p));
  const thirsty = active.filter((p) => p.thirsty).sort((a, b) => a.kanjiId - b.kanjiId);
  const rest = active.filter((p) => !p.thirsty).sort(byRecentWatering);
  const bonsai = plants.filter(isGraduated).sort(byRecentWatering);
  return [...thirsty, ...rest, ...bonsai].slice(0, size);
}

export type StageGroupKey = 'thirsty' | GrownStage;

export interface StageGroup {
  key: StageGroupKey;
  plants: Plant[];
}

/**
 * A bed's page, grouped: thirsty plants first, then each stage from sprout to flower (most recently watered first);
 * graduated kanji are counted in the grove. Empty groups are left out.
 */
export function stageGroups(plants: Plant[]): StageGroup[] {
  const active = plants.filter((p) => !isGraduated(p));
  const groups: StageGroup[] = [
    { key: 'thirsty', plants: active.filter((p) => p.thirsty).sort(byRecentWatering) },
    ...GROWN_STAGES.map((stage) => ({
      key: stage,
      plants: active.filter((p) => !p.thirsty && stageForBox(p.box) === stage).sort(byRecentWatering),
    })),
  ];
  return groups.filter((g) => g.plants.length > 0);
}

/** The grove grows with the mastered kanji: a few trees 木, a wood 林, a forest 森. */
export const GROVE_WOOD = 20;
export const GROVE_FOREST = 100;

export function groveKanji(mastered: number): '木' | '林' | '森' | null {
  if (mastered <= 0) return null;
  if (mastered < GROVE_WOOD) return '木';
  if (mastered < GROVE_FOREST) return '林';
  return '森';
}

/** The grove's kanji, for its page: every graduated kanji, by JLPT level then kanji id. */
export function grovePlants(plants: Plant[]): Plant[] {
  return plants.filter(isGraduated).sort((a, b) => (b.jlpt ?? 0) - (a.jlpt ?? 0) || a.kanjiId - b.kanjiId);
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

export type Gift =
  | 'daruma'
  | 'pochi'
  | 'furin'
  | 'chochin'
  | 'yosegi'
  | 'toro'
  | 'yunomi'
  | 'maneki'
  | 'noren'
  | 'tanuki'
  | 'sensu';

/**
 * Where a gift goes: the Dashboard, a slot on the shelf, hung above the shelf, around the kanji tree (the yard), or a
 * companion who lives in the yard.
 */
export type GiftPlace = 'dashboard' | 'shelf' | 'aboveShelf' | 'yard' | 'companion';

export interface GiftInfo {
  gift: Gift;
  /** The road and station that send Tama home with it. */
  road: RoadId;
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
 * come with the journey, so they only ever accumulate. In journey order; to add one, add an entry here and its
 * drawing (components/garden/Gifts.tsx), and give it a place.
 */
export const GIFTS: GiftInfo[] = [
  {
    gift: 'daruma',
    road: 'tokaido',
    station: 2,
    name: 'だるま',
    english: 'Daruma',
    story: 'From the Kawasaki Daishi daruma market. One eye is painted for a wish; the other waits for Kyoto.',
    place: 'dashboard',
    where: 'beside Today on the Dashboard',
  },
  {
    gift: 'pochi',
    road: 'tokaido',
    station: 3,
    name: 'ポチ',
    english: 'Pochi, a Shiba',
    story: 'A Shiba Inu who followed Tama home from Kanagawa and stayed.',
    place: 'companion',
    where: 'playing by your kanji tree',
  },
  {
    gift: 'furin',
    road: 'tokaido',
    station: 5,
    name: '風鈴',
    english: 'Wind chime',
    story: 'A glass wind chime Tama found on the road.',
    place: 'dashboard',
    where: 'by your greeting',
  },
  {
    gift: 'chochin',
    road: 'tokaido',
    station: 9,
    name: '提灯',
    english: 'Odawara lantern',
    story: 'Odawara is famous for its folding paper lanterns, made for travellers on the Tōkaidō.',
    place: 'aboveShelf',
    where: 'above the shelf, glowing at night',
  },
  {
    gift: 'yosegi',
    road: 'tokaido',
    station: 10,
    name: '寄木細工',
    english: 'Marquetry box',
    story: 'Hakone’s boxes are inlaid with patterns of different woods.',
    place: 'shelf',
    where: 'on the shelf',
  },
  {
    gift: 'toro',
    road: 'tokaido',
    station: 15,
    name: '灯籠',
    english: 'Stone lantern',
    story: 'A small stone lantern, like those along the shrine paths of the road.',
    place: 'yard',
    where: 'beside your kanji tree, lit at night',
  },
  {
    gift: 'yunomi',
    road: 'tokaido',
    station: 19,
    name: '湯呑',
    english: 'Shizuoka tea',
    story: 'Fuchū, today’s Shizuoka, is green tea country.',
    place: 'shelf',
    where: 'beside Tama’s basket',
  },
  {
    gift: 'maneki',
    road: 'tokaido',
    station: 30,
    name: '招き猫',
    english: 'Beckoning cat',
    story: 'A beckoning cat for good luck, found on the road. Tama approves.',
    place: 'shelf',
    where: 'on the shelf',
  },
  {
    gift: 'noren',
    road: 'tokaido',
    station: 40,
    name: '有松絞り',
    english: 'Tie-dye noren',
    story: 'Arimatsu, by Narumi, is famous for its shibori tie-dye; this noren has 庭 on it.',
    place: 'aboveShelf',
    where: 'across the top of the shelf',
  },
  {
    gift: 'tanuki',
    road: 'tokaido',
    station: 50,
    name: '信楽焼の狸',
    english: 'Shigaraki tanuki',
    story: 'Shigaraki, near Minakuchi, makes these jolly pottery tanuki for good luck.',
    place: 'yard',
    where: 'by your kanji tree',
  },
  {
    gift: 'sensu',
    road: 'tokaido',
    station: 54,
    name: '扇子',
    english: 'Folding fan',
    story: 'A fan from Kyoto, at the end of the Tōkaidō. The daruma gets its second eye.',
    place: 'dashboard',
    where: 'behind your greeting',
  },
];

/** The leg of the journey that brings a gift home. */
export function giftLeg(gift: GiftInfo): number {
  return legOf(gift.road, gift.station);
}

/** The gifts Tama has brought home after `legs` legs. */
export function giftsFor(legs: number): Gift[] {
  return GIFTS.filter((g) => legs >= giftLeg(g)).map((g) => g.gift);
}

/** The next gift on the way, or null once all are home. */
export function nextGift(legs: number): GiftInfo | null {
  return GIFTS.find((g) => legs < giftLeg(g)) ?? null;
}

/** The gift a road's station sends home, if any. */
export function giftAt(road: RoadId, station: number): GiftInfo | null {
  return GIFTS.find((g) => g.road === road && g.station === station) ?? null;
}

/** The daruma's second eye is painted once the Tōkaidō is walked. */
export function darumaEyes(legs: number): 1 | 2 {
  return legs >= legOf('tokaido', roadById('tokaido').stations.length - 1) ? 2 : 1;
}

/**
 * The yard's seasonal scene (docs/garden.md 3.7): always there in its season, beside the kanji tree. To add one, add
 * it here and draw it in components/garden/Yard.tsx.
 */
export type YardScene = 'hanami' | 'asagao' | 'leafPile' | 'snowman';

export const YARD_SCENES: Record<Season, YardScene> = {
  spring: 'hanami',
  summer: 'asagao',
  autumn: 'leafPile',
  winter: 'snowman',
};
