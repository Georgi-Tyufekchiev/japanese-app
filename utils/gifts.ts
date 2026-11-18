/**
 * Gifts (お土産) from the journey (docs/journey.md). Derived from the legs walked, nothing is stored.
 */
import { legOf, roadById, type RoadId } from './roads';

export type Gift =
  | 'daruma'
  | 'yuki'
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
 * Where a gift goes: the Today tab (`dashboard`, its old name), beside Tama (a companion), or the Japanese house it is waiting for. Nothing reads
 * the place at runtime yet; the house will.
 */
export type GiftPlace = 'dashboard' | 'companion' | 'house';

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
 * Gifts (お土産, docs/journey.md): some stations send Tama home with a gift, mostly the place's speciality. They
 * come with the journey, so they only ever accumulate. In journey order; to add one, add an entry here and its
 * drawing (components/journey/Gifts.tsx), and give it a place.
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
    where: 'beside your streak on Today',
  },
  {
    gift: 'yuki',
    road: 'tokaido',
    station: 3,
    name: 'ユキ',
    english: 'Yuki, a Shiba',
    story: 'A Shiba Inu who followed Tama home from Kanagawa and stayed.',
    place: 'companion',
    where: 'keeping Tama company',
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
    place: 'house',
    where: 'waiting for the house',
  },
  {
    gift: 'yosegi',
    road: 'tokaido',
    station: 10,
    name: '寄木細工',
    english: 'Marquetry box',
    story: 'Hakone’s boxes are inlaid with patterns of different woods.',
    place: 'house',
    where: 'waiting for the house',
  },
  {
    gift: 'toro',
    road: 'tokaido',
    station: 15,
    name: '灯籠',
    english: 'Stone lantern',
    story: 'A small stone lantern, like those along the shrine paths of the road.',
    place: 'house',
    where: 'waiting for the house',
  },
  {
    gift: 'yunomi',
    road: 'tokaido',
    station: 19,
    name: '湯呑',
    english: 'Shizuoka tea',
    story: 'Fuchū, today’s Shizuoka, is green tea country.',
    place: 'house',
    where: 'waiting for the house',
  },
  {
    gift: 'maneki',
    road: 'tokaido',
    station: 30,
    name: '招き猫',
    english: 'Beckoning cat',
    story: 'A beckoning cat for good luck, found on the road. Tama approves.',
    place: 'house',
    where: 'waiting for the house',
  },
  {
    gift: 'noren',
    road: 'tokaido',
    station: 40,
    name: '有松絞り',
    english: 'Tie-dye noren',
    story: 'Arimatsu, by Narumi, is famous for its shibori tie-dye; this noren has 庭 on it.',
    place: 'house',
    where: 'waiting for the house',
  },
  {
    gift: 'tanuki',
    road: 'tokaido',
    station: 50,
    name: '信楽焼の狸',
    english: 'Shigaraki tanuki',
    story: 'Shigaraki, near Minakuchi, makes these jolly pottery tanuki for good luck.',
    place: 'house',
    where: 'waiting for the house',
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
