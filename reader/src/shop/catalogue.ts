import type { Season } from '@/utils/garden';

/**
 * What the stall sells (docs/pc-shop.md 4 and 7). Pure data. Ids are stable forever (they are in people's shop
 * files): an item is never removed, only hidden from the stall if it ever must be. The journey's gifts (`GIFTS`) and
 * the teahouse treats are never sold, and nothing here is named like one (catalogue.test.ts).
 */

export type ItemKind = 'garden' | 'wear' | 'theme' | 'cursor' | 'paper' | 'prints' | 'sound';

/** The kinds of place in the garden an item can stand in (`SLOTS`, docs/pc-shop.md 3.2). */
export type SlotKind =
  | 'step'
  | 'floor'
  | 'eave'
  | 'basket'
  | 'corner'
  | 'path'
  | 'shore'
  | 'edge'
  | 'bridge'
  | 'koi'
  | 'foot'
  | 'bench'
  | 'gate';

export type WearSlot = 'tamaNeck' | 'tamaHead' | 'yukiNeck';
export type ChoiceKey = 'theme' | 'cursor' | 'paper' | 'prints' | 'sound';

export interface ShopItem {
  id: string;
  kind: ItemKind;
  /** The Japanese name, then the English one (UI copy: no exclamation marks, no "buy now"). */
  name: string;
  english: string;
  /** One line: why it belongs to the road. */
  story: string;
  price: number;
  /** The journey leg at which Tama brings it home: 0 = in the stall from the start. One road, so a leg is a station. */
  station: number;
  fits?: SlotKind[];
  wear?: WearSlot;
  /** Shows only in these seasons (it waits in its slot unseen the rest of the year). */
  seasons?: Season[];
  /** Out of season it is drawn the normal way instead of being hidden (winter wear). */
  offSeasonNormal?: true;
  needs?: 'yuki';
}

const garden = (
  id: string,
  name: string,
  english: string,
  story: string,
  price: number,
  station: number,
  fits: SlotKind[],
  extra: Partial<ShopItem> = {},
): ShopItem => ({ id, kind: 'garden', name, english, story, price, station, fits, ...extra });

const wear = (
  id: string,
  name: string,
  english: string,
  story: string,
  price: number,
  station: number,
  slot: WearSlot | null,
  extra: Partial<ShopItem> = {},
): ShopItem => ({
  id,
  kind: 'wear',
  name,
  english,
  story,
  price,
  station,
  ...(slot ? { wear: slot } : {}),
  ...extra,
});

const study = (
  id: string,
  kind: 'theme' | 'cursor' | 'paper' | 'prints' | 'sound',
  name: string,
  english: string,
  story: string,
  price: number,
  station: number,
): ShopItem => ({ id, kind, name, english, story, price, station });

export const CATALOGUE: readonly ShopItem[] = [
  // 庭 Garden (4.1)
  garden('moss-stone', '苔石', 'a mossy stone', 'Moss takes years to settle on a stone; this one arrived with it.', 80, 0, ['path', 'corner', 'step']),
  garden('bamboo-spout', '筧', 'a bamboo pipe dripping into a stone basin', 'Water carried through bamboo, one drop at a time into the basin.', 600, 6, ['foot']),
  garden('scarecrow', '案山子', 'a scarecrow in a straw hat', 'Watches the bed through the autumn harvest.', 150, 4, ['corner'], { seasons: ['autumn'] }),
  garden('stone-trio', '三尊石', 'a group of three standing stones', 'One tall, two leaning in: the old way to set stones at the foot of a hill.', 300, 0, ['foot']),
  garden('oki-doro', '置き灯籠', 'a small stone lantern, lit at dusk', 'A low lantern for the path, lit when the light goes.', 250, 8, ['path', 'corner']),
  garden('yukimi-doro', '雪見灯籠', 'a snow-viewing lantern', 'Three legs by the pond; glows at dusk, wears a snow cap in winter.', 900, 12, ['shore']),
  garden('irises', '杜若', 'irises in the shallows', 'The irises of 知立, planted along the water.', 200, 39, ['edge'], { seasons: ['spring', 'summer'] }),
  garden('yatsuhashi', '八つ橋', 'a zigzag plank bridge', 'The planks and irises of the Ise tale, at 知立.', 1800, 39, ['bridge']),
  garden('taikobashi', '太鼓橋', 'a red arched bridge', 'The dearest piece in the stall; the pond narrows for it.', 5000, 25, ['bridge']),
  garden('koi-ogon', '黄金', 'a golden koi', 'A single gold koi for the pond.', 400, 2, ['koi']),
  garden('koi-tancho', '丹頂', 'a koi, white with one red crown', 'Named for the crane with a red crown.', 700, 18, ['koi']),
  garden('koi-asagi', '浅黄', 'a blue-grey and orange koi', 'The oldest of the koi colours, quiet under the water.', 1200, 33, ['koi']),
  garden('susuki', '薄と月見団子', 'pampas grass and moon-viewing dumplings', 'Left on the bench for the harvest moon.', 350, 12, ['bench'], { seasons: ['autumn'] }),
  garden('nodate', '野点傘と縁台', 'a red parasol over a bench', 'A tea in the open, on the flat by the tree.', 1200, 22, ['bench']),
  garden('kadomatsu', '門松', 'New Year pine and bamboo', 'Set beside the gate for the new year.', 300, 1, ['gate'], { seasons: ['winter'] }),
  garden('koinobori', '鯉のぼり', 'carp streamers', 'Flown at the gate in spring, a carp for each child.', 400, 16, ['gate'], { seasons: ['spring'] }),
  garden('sudare', '簾', 'a rolled bamboo blind', 'Lowered under the eaves against the summer sun.', 250, 5, ['eave'], { seasons: ['summer'] }),

  // 猫と犬 Tama & Yuki (4.3)
  wear('tama-tenugui', '手ぬぐい', 'a scarf in the 麻の葉 pattern, indigo', 'Cotton cloth, dyed indigo, tied once around the neck.', 150, 0, 'tamaNeck'),
  wear('tama-bell', '鈴', 'a red collar with a bell', 'A soft jingle when petted, with sound on.', 250, 0, 'tamaNeck'),
  wear('tama-kasa', '三度笠', "a traveller's straw hat", 'Worn on the road and when ready at the gate.', 800, 10, 'tamaHead'),
  wear('basket-bamboo', '竹籠', 'a woven bamboo basket', 'A basket for the veranda, woven from split bamboo.', 400, 7, null, { fits: ['basket'] }),
  wear('basket-zabuton', '座布団', 'a thick indigo cushion', 'A thick cushion where the basket was.', 600, 14, null, { fits: ['basket'] }),
  wear('kotatsu', 'こたつ', 'a kotatsu', 'In winter Tama sleeps under it; the basket the rest of the year.', 1500, 30, null, {
    fits: ['basket'],
    seasons: ['winter'],
    offSeasonNormal: true,
  }),
  wear('toy-yarn', '毛糸玉', 'a ball of yarn', 'Rolls off the veranda boards and comes back.', 60, 0, null, { fits: ['floor'] }),
  wear('toy-jarashi', '猫じゃらし', 'a foxtail teaser', 'A foxtail grass, for batting at.', 80, 0, null, { fits: ['floor'] }),
  wear('toy-temari', '手毬', 'a silk-thread ball', 'Wound from silk thread in many colours.', 300, 7, null, { fits: ['floor'] }),
  wear('yuki-collar', '首輪', 'a wide indigo collar with a brass tag', 'A proper collar for a Shiba who stayed; Yuki came with only a red cord.', 150, 3, 'yukiNeck', { needs: 'yuki' }),
  wear('yuki-haramaki', '腹巻', 'a striped belly warmer', 'For the cold months.', 200, 20, 'yukiNeck', {
    needs: 'yuki',
    seasons: ['winter'],
    offSeasonNormal: true,
  }),

  // 書斎 Study (4.4)
  study('theme-sumi', 'theme', '墨', 'ink greys, charcoal in dark', 'Ink ground on a stone, thinned to grey.', 600, 0),
  study('theme-sakura', 'theme', '桜紙', 'a faint blush paper; plum-brown in dark', 'Paper the colour of the first petals.', 800, 5),
  study('theme-ai', 'theme', '藍', 'indigo-dyed cloth; deep navy in dark', 'Cloth dipped in the vat again and again.', 800, 9),
  study('theme-koke', 'theme', '苔', 'moss and stone', 'The green of the stone by the step.', 800, 14),
  study('theme-hinoki', 'theme', '檜', 'pale cypress wood', 'The pale wood of an old bathhouse.', 1000, 24),
  study('cursor-fude', 'cursor', '筆', 'a brush cursor in Study', 'Not over text fields, nor over the pen canvas, where the pen draws.', 400, 0),
  study('cursor-paw', 'cursor', '肉球', "Tama's paw", 'A small paw where the pointer was.', 200, 0),
  study('paper-hanshi', 'paper', '半紙', 'calligraphy practice paper for the pen canvas', 'The thin paper every beginner starts on.', 300, 0),
  study('paper-mino', 'paper', '美濃和紙', 'paper with visible fibres', 'Washi from Mino, its fibres left in.', 600, 17),
  study('paper-kinpaku', 'paper', '金箔', 'paper with gold flecks', 'Gold leaf, torn small and scattered.', 1500, 35),

  // 絵と音 Extras (4.5)
  study('prints-reisho', 'prints', '隷書東海道', "Hiroshige's Reisho Tōkaidō (1848–49) as the postcard edition", 'The same road in a second set, titled in the formal clerical script.', 2500, 27),
  study('prints-gyosho', 'prints', '行書東海道', "Hiroshige's Gyōsho Tōkaidō (c. 1841–44)", 'The same road in a third set, titled in the semi-cursive script.', 3500, 45),
  study('sound-mushi', 'sound', '虫の声', 'autumn insects at dusk', 'Crickets and bell crickets, a little after sunset.', 300, 0),
  study('sound-kawa', 'sound', '小川', 'a stream beyond the fence', 'Water running somewhere you cannot see.', 300, 8),
  study('sound-kane', 'sound', '入相の鐘', 'a temple bell at dusk', 'The bell that closes the day.', 400, 20),
  study('sound-taiko', 'sound', '祭太鼓', 'distant festival drums on summer evenings', 'Drums from a festival two villages away.', 600, 33),
];

const BY_ID = new Map(CATALOGUE.map((item) => [item.id, item]));

export function itemById(id: string): ShopItem | undefined {
  return BY_ID.get(id);
}

/** The tabs of the shop, in order (docs/pc-shop.md 1.1); 蔵 Yours is a tab of its own, not a kind. */
export const TABS = [
  { id: 'garden', glyph: '庭', label: 'Garden', kinds: ['garden'] },
  { id: 'wear', glyph: '猫', label: 'Tama & Yuki', kinds: ['wear'] },
  { id: 'study', glyph: '書斎', label: 'Study', kinds: ['theme', 'cursor', 'paper'] },
  { id: 'extras', glyph: '絵', label: 'Extras', kinds: ['prints', 'sound'] },
] as const satisfies readonly { id: string; glyph: string; label: string; kinds: readonly ItemKind[] }[];

export type TabId = (typeof TABS)[number]['id'];

export function itemsOfTab(tab: TabId, items: readonly ShopItem[] = CATALOGUE): ShopItem[] {
  const kinds: readonly ItemKind[] = TABS.find((t) => t.id === tab)?.kinds ?? [];
  return items.filter((item) => kinds.includes(item.kind));
}

/** Which choice an item sets (theme, cursor, paper, prints, sound), if it is one. */
export function choiceKey(item: ShopItem): ChoiceKey | null {
  return item.kind === 'theme' || item.kind === 'cursor' || item.kind === 'paper' || item.kind === 'prints' || item.kind === 'sound'
    ? item.kind
    : null;
}

/** The garden's fixed slots (docs/pc-shop.md 3.2). `bed.<level>.corner` slots exist per plot, see `slotKindOf`. */
export const STATIC_SLOTS: readonly { id: string; kind: SlotKind; label: string }[] = [
  { id: 'veranda.step', kind: 'step', label: 'By the veranda step' },
  { id: 'veranda.floor-1', kind: 'floor', label: 'On the veranda boards' },
  { id: 'veranda.floor-2', kind: 'floor', label: 'On the veranda boards' },
  { id: 'veranda.eave', kind: 'eave', label: 'Under the eaves' },
  { id: 'veranda.basket', kind: 'basket', label: "Tama's basket" },
  { id: 'path.side-1', kind: 'path', label: 'Beside the path' },
  { id: 'path.side-2', kind: 'path', label: 'Beside the path' },
  { id: 'path.side-3', kind: 'path', label: 'Beside the path' },
  { id: 'pond.shore', kind: 'shore', label: 'On the near shore' },
  { id: 'pond.edge', kind: 'edge', label: 'In the shallows' },
  { id: 'pond.bridge', kind: 'bridge', label: 'Across the pond' },
  { id: 'pond.koi-1', kind: 'koi', label: 'In the pond' },
  { id: 'pond.koi-2', kind: 'koi', label: 'In the pond' },
  { id: 'pond.koi-3', kind: 'koi', label: 'In the pond' },
  { id: 'hill.foot', kind: 'foot', label: 'At the foot of the hill' },
  { id: 'hill.bench', kind: 'bench', label: 'On the flat by the tree' },
  { id: 'gate.side', kind: 'gate', label: 'Beside the gate' },
];

/** The kind of a slot id, or null for an id that isn't one (a newer build's slot in an older build's file). */
export function slotKindOf(slotId: string): SlotKind | null {
  if (/^bed\.[^.]+\.corner$/.test(slotId)) return 'corner';
  return STATIC_SLOTS.find((slot) => slot.id === slotId)?.kind ?? null;
}

/** Whether `item` can stand in `slotId`. */
export function fitsSlot(item: ShopItem, slotId: string): boolean {
  const kind = slotKindOf(slotId);
  return kind !== null && (item.fits?.includes(kind) ?? false);
}

/** Whether the item shows now: always, or only in its seasons (it still occupies its slot out of season). */
export function inSeason(item: ShopItem, season: Season): boolean {
  return !item.seasons || item.seasons.includes(season);
}
