/**
 * 名物: the treats Tama has at a station's teahouse on a day with a daily puzzle solved (docs/daily-games.md 6).
 * Hand-made like utils/tokaido.ts, each checked against a source before it was added (4 November 2026). A station
 * with no well-attested treat serves tea and 団子 (`DEFAULT_TREAT`). Pure, shared with Onigi Reader.
 *
 * A treat is drawn with one of a few painted sprites shared across stations (docs/daily-games.md 6.1); until the sprites
 * arrive the reader shows the treat's name in ink.
 */
import type { RoadId } from './roads';

/** The painted sprites (docs/daily-games.md 6.1). A cup of tea sits on every tray beside the treat. */
export const TREAT_SPRITES = [
  'dango',
  'jugo-dango',
  'anko-mochi',
  'kinako-mochi',
  'kashiwa-mochi',
  'uiro',
  'amazake',
  'chameshi',
  'tororo',
  'somei',
  'tamago',
  'dengaku',
  'hamaguri',
  'ame',
] as const;
export type TreatSprite = (typeof TREAT_SPRITES)[number];

export interface Treat {
  name: string;
  reading: string;
  english: string;
  /** One line of story, as on a gift. */
  story: string;
  sprite: TreatSprite;
}

export interface Meibutsu extends Treat {
  road: RoadId;
  /** The station's index on its road (utils/tokaido.ts). */
  station: number;
  /** Where the treat was checked: a print, a city or prefecture page. */
  source: string;
}

/** Tea and 団子: what a teahouse serves where the road had no famous treat. */
export const DEFAULT_TREAT: Treat = {
  name: '団子',
  reading: 'だんご',
  english: 'Tea and dango',
  story: 'No famous treat here: a cup of tea and a skewer of dango on the bench outside.',
  sprite: 'dango',
};

/** In journey order. To add one: check the speciality, give a source, use a sprite (or add one with its prompt). */
export const MEIBUTSU: Meibutsu[] = [
  {
    road: 'tokaido',
    station: 2,
    name: '奈良茶飯',
    reading: 'ならちゃめし',
    english: 'Nara tea rice',
    story: 'Rice cooked in tea, with tofu soup and simmered beans, at the Mannen-ya teahouse.',
    sprite: 'chameshi',
    source: 'https://www.ktr.mlit.go.jp/yokohama/tokaido/02_tokaido/04_qa/index2/a0220.htm',
  },
  {
    road: 'tokaido',
    station: 4,
    name: '牡丹餅',
    reading: 'ぼたもち',
    english: 'Botamochi',
    story: 'Sold at the Sakaigi rest stop after the climb up Gonta Slope, with Fuji and the sea in view.',
    sprite: 'anko-mochi',
    source: 'https://www.city.yokohama.lg.jp/kurashi/kyodo-manabi/library/shiru/kakuku/hodogaya/0008329389-p.html',
  },
  {
    road: 'tokaido',
    station: 9,
    name: 'ういろう',
    reading: 'ういろう',
    english: 'Uirō',
    story: 'The Uirō family sold a travellers’ medicine and a steamed sweet of the same name.',
    sprite: 'uiro',
    source: 'https://gendai.media/articles/-/130099',
  },
  {
    road: 'tokaido',
    station: 10,
    name: '甘酒',
    reading: 'あまざけ',
    english: 'Amazake',
    story: 'Sweet rice drink at the thatched Amazake Teahouse on the Hakone pass, open since the early 1600s.',
    sprite: 'amazake',
    source: 'https://www.kanagawa-kankou.or.jp/features/foods-guide38',
  },
  {
    road: 'tokaido',
    station: 19,
    name: '安倍川餅',
    reading: 'あべかわもち',
    english: 'Abekawa mochi',
    story: 'Mochi rolled in kinako, sold at the foot of the bridge over the Abe River.',
    sprite: 'kinako-mochi',
    source: 'https://gendai.media/articles/-/130099',
  },
  {
    road: 'tokaido',
    station: 20,
    name: 'とろろ汁',
    reading: 'とろろじる',
    english: 'Tororo soup',
    story: 'Grated yam over barley rice, the dish of the teahouse in Hiroshige’s Mariko print.',
    sprite: 'tororo',
    source: 'https://gendai.media/articles/-/130099',
  },
  {
    road: 'tokaido',
    station: 21,
    name: '十団子',
    reading: 'とおだんご',
    english: 'Ten dango',
    story: 'Tiny dumplings on a string from the Utsunoya pass, a charm against the demon of the old tale.',
    sprite: 'jugo-dango',
    source: 'https://www.city.shizuoka.lg.jp/s3478/s013093.html',
  },
  {
    road: 'tokaido',
    station: 22,
    name: '染飯',
    reading: 'そめいい',
    english: 'Gardenia-dyed rice',
    story: 'Sticky rice dyed yellow with gardenia at the Seto rest stop, said to ease tired legs.',
    sprite: 'somei',
    source: 'https://fujieda.tokaido-guide.jp/shukuba/3',
  },
  {
    road: 'tokaido',
    station: 25,
    name: '子育飴',
    reading: 'こそだてあめ',
    english: 'Child-raising candy',
    story: 'From the tale of the Night-Weeping Stone: a baby saved on the pass and raised on candy.',
    sprite: 'ame',
    source: 'https://www.asahi-net.or.jp/~yx6o-ontk/tokaido53/kiroku/tokaido27_1.htm',
  },
  {
    road: 'tokaido',
    station: 27,
    name: '卵ふわふわ',
    reading: 'たまごふわふわ',
    english: 'Fluffy eggs',
    story: 'Eggs whisked into a soft foam over broth, served for breakfast at the Fukuroi inn in 1813.',
    sprite: 'tamago',
    source: 'https://www.city.fukuroi.shizuoka.jp/material/files/group/87/1506_kanko_guide_c_e_j.pdf',
  },
  {
    road: 'tokaido',
    station: 33,
    name: '柏餅',
    reading: 'かしわもち',
    english: 'Kashiwa mochi',
    story: 'Mochi wrapped in an oak leaf: “名物かしは餅” on the teahouse sign in Hiroshige’s Futakawa print.',
    sprite: 'kashiwa-mochi',
    source: 'https://cultural.jp/item/arc_nishikie-061_006_33',
  },
  {
    road: 'tokaido',
    station: 34,
    name: '菜飯田楽',
    reading: 'なめしでんがく',
    english: 'Greens rice and dengaku',
    story: 'Rice with chopped radish leaves and grilled tofu in sweet miso, the dish of Yoshida.',
    sprite: 'dengaku',
    source: 'https://aichinow.pref.aichi.jp/upload/guidebook_languages/a78b6e567df66d49095c8579592894b0.pdf',
  },
  {
    road: 'tokaido',
    station: 42,
    name: '焼き蛤',
    reading: 'やきはまぐり',
    english: 'Grilled clams',
    story: 'Grilled clams, so famous the saying went “その手は桑名の焼き蛤”.',
    sprite: 'hamaguri',
    source: 'https://nlab.itmedia.co.jp/research/articles/3807122/',
  },
  {
    road: 'tokaido',
    station: 43,
    name: 'なが餅',
    reading: 'ながもち',
    english: 'Naga mochi',
    story: 'Long, flat grilled mochi with bean paste, made at Hinaga where the Ise road branches off since 1550.',
    sprite: 'anko-mochi',
    source: 'https://nlab.itmedia.co.jp/research/articles/3807122/',
  },
  {
    road: 'tokaido',
    station: 47,
    name: '関の戸',
    reading: 'せきのと',
    english: 'Seki no To',
    story: 'Bean paste in mochi dusted with fine sugar, from the Fukawaya, a shop of more than 370 years.',
    sprite: 'anko-mochi',
    source: 'https://www.kankomie.or.jp/spot/detail_86.html',
  },
  {
    road: 'tokaido',
    station: 51,
    name: '目川田楽',
    reading: 'めがわでんがく',
    english: 'Megawa dengaku',
    story: 'Greens rice and miso tofu at the Iseya in Megawa, its curtain drawn in Hiroshige’s Ishibe print.',
    sprite: 'dengaku',
    source: 'https://jpsearch.go.jp/en/item/tfam_art_db-4372',
  },
  {
    road: 'tokaido',
    station: 52,
    name: '姥が餅',
    reading: 'うばがもち',
    english: 'Uba ga mochi',
    story: 'Small mochi under bean paste, made where the Tōkaidō meets the Nakasendō, as in Hiroshige’s Kusatsu print.',
    sprite: 'anko-mochi',
    source: 'https://jpsearch.go.jp/en/item/tfam_art_db-4373',
  },
  {
    road: 'tokaido',
    station: 53,
    name: '走井餅',
    reading: 'はしりいもち',
    english: 'Hashirii mochi',
    story: 'Mochi made with water from the Hashirii spring, which flows under the eaves in Hiroshige’s Ōtsu print.',
    sprite: 'anko-mochi',
    source: 'https://jpsearch.go.jp/en/item/tfam_art_db-4374',
  },
];

/** The treat of a road's station: its 名物, or tea and 団子. */
export function treatAt(road: RoadId, station: number): Treat {
  return MEIBUTSU.find((m) => m.road === road && m.station === station) ?? DEFAULT_TREAT;
}
