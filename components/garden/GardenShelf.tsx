import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { gardenColors, Radius, SEASON_COLORS, type GardenColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Gift, Plant as GardenPlant, Season } from '@/utils/garden';
import type { TamaPose } from '@/utils/journey';

import { Chochin, Maneki, Noren, Yosegi, Yunomi } from './Gifts';
import { POT_VIEWBOX, Pot } from './Plant';
import { TamaBasket } from './Tama';

const ROWS = 3;
const PADDING = 6;
/** Pots never grow past this, so the shelf stays a shelf. */
const MAX_POT_WIDTH = 84;
/** About the room one pot needs; a wider shelf (iPad) gets more columns instead of bigger pots. */
const SLOT_TARGET = 92;

/** Pots per shelf row: 5 on a phone, more on a tablet (8 in portrait, 10+ in landscape). */
export function shelfColumns(width: number): number {
  return Math.max(5, Math.min(12, Math.floor(width / SLOT_TARGET)));
}

/** Shelf gifts in the order they stand: the tea beside Tama's basket, the others at the end of the shelf. */
const BESIDE_BASKET: Gift[] = ['yunomi'];
const AT_THE_END: Gift[] = ['yosegi', 'maneki'];

/** How many pots fit on the shelf next to Tama's basket (two slots) and the shelf gifts. */
export function shelfPotCount(gifts: Gift[], columns: number): number {
  const shelfGifts = [...BESIDE_BASKET, ...AT_THE_END].filter((g) => gifts.includes(g)).length;
  return columns * ROWS - 2 - shelfGifts;
}

type Item = { kind: 'tama' } | { kind: 'pot'; plant: GardenPlant } | { kind: 'gift'; gift: Gift };

const span = (item: Item) => (item.kind === 'tama' ? 2 : 1);

/** Fills rows of `columns` slots in order. */
function toRows(items: Item[], columns: number): Item[][] {
  const rows: Item[][] = [];
  let row: Item[] = [];
  let used = 0;
  for (const item of items) {
    if (used + span(item) > columns) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push(item);
    used += span(item);
  }
  if (row.length > 0) rows.push(row);
  return rows;
}

const MAPLE_LEAF = 'M0 -9 L2 -4 L7 -6 L5 -1 L9 1 L4 3 L5 8 L0 5 L-5 8 L-4 3 L-9 1 L-5 -1 L-7 -6 L-2 -4 Z';
const BLOSSOM_PETALS = [0, 72, 144, 216, 288];

/** Where the sprig's leaves (or blossoms) sit, in a 346-wide box anchored at the shelf's right edge. */
const SPRIG_LEAVES: [number, number, number, number, number][] = [
  [264, 35, -20, 0.95, 0],
  [280, 28, 15, 0.8, 1],
  [292, 39, -30, 0.8, 0],
  [304, 18, 10, 0.8, 2],
  [321, 13, -15, 0.85, 0],
  [337, 9, 30, 0.75, 1],
];

function Sprig({ season, p, falling }: { season: Season; p: GardenColors; falling: boolean }) {
  const colors = SEASON_COLORS[season].sprig;
  return (
    <G>
      <Path d="M346 8 C 322 12 298 20 278 30 C 272 33 268 34 264 34" stroke={p.bark} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <Path d="M304 19 C 302 27 298 33 293 37" stroke={p.bark} strokeWidth={1.5} fill="none" strokeLinecap="round" />
      {season === 'winter' ? (
        <G>
          <Path d="M346 6 C 322 10 298 18 278 28" stroke={p.catFur} strokeWidth={2.6} fill="none" strokeLinecap="round" opacity={0.9} />
          {[
            [286, 33],
            [318, 13],
          ].map(([x, y]) => (
            <G key={x} transform={`translate(${x} ${y})`}>
              {BLOSSOM_PETALS.map((a) => (
                <Circle key={a} cx={0} cy={-2.6} r={2.2} fill={colors[0]} transform={`rotate(${a})`} />
              ))}
              <Circle cx={0} cy={0} r={1.2} fill={p.gold} />
            </G>
          ))}
        </G>
      ) : season === 'spring' ? (
        SPRIG_LEAVES.map(([x, y, , scale, c]) => (
          <G key={x} transform={`translate(${x} ${y}) scale(${scale * 1.3})`}>
            {BLOSSOM_PETALS.map((a) => (
              <Circle key={a} cx={0} cy={-2.6} r={2.4} fill={colors[c]} transform={`rotate(${a})`} />
            ))}
            <Circle cx={0} cy={0} r={1.1} fill={p.gold} />
          </G>
        ))
      ) : (
        SPRIG_LEAVES.map(([x, y, rotate, scale, c]) => (
          <Path key={x} d={MAPLE_LEAF} fill={colors[c]} transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} />
        ))
      )}
      {falling && (season === 'autumn' || season === 'spring') ? (
        season === 'autumn' ? (
          <Path d={MAPLE_LEAF} fill={colors[0]} opacity={0.75} transform="translate(276 62) rotate(40) scale(0.55)" />
        ) : (
          <Ellipse cx={276} cy={62} rx={2.4} ry={1.6} fill={colors[1]} opacity={0.8} />
        )
      ) : null}
    </G>
  );
}

/** Above the shelf: the season's sprig, and the noren and lantern once Tama has brought them. */
function ShelfTop({ width, season, gifts, p, isDark }: { width: number; season: Season; gifts: Gift[]; p: GardenColors; isDark: boolean }) {
  const noren = gifts.includes('noren');
  const lantern = gifts.includes('chochin');
  const height = noren || lantern ? 76 : 50;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} accessible={false}>
      {noren || lantern ? <Path d={`M0 6 H${width}`} stroke={p.bark} strokeWidth={3} strokeLinecap="round" /> : null}
      {noren ? (
        <G transform={`translate(${width / 2} 6)`}>
          <Noren p={p} />
        </G>
      ) : null}
      {lantern ? (
        <G transform="translate(40 6)">
          <Chochin p={p} lit={isDark} />
        </G>
      ) : null}
      <G transform={`translate(${width - 346} 0)`}>
        <Sprig season={season} p={p} falling={height > 60} />
      </G>
    </Svg>
  );
}

/** A shelf gift in a pot-sized slot, standing on the plank. */
function ShelfGift({ gift, width, p }: { gift: Gift; width: number; p: GardenColors }) {
  const { x, y, width: w, height: h } = POT_VIEWBOX;
  return (
    <Svg width={width} height={(width * h) / w} viewBox={`${x} ${y} ${w} ${h}`} accessibilityLabel={`A gift from the road: ${gift}`}>
      <G transform="translate(0 28) scale(1.3)">
        {gift === 'yunomi' ? <Yunomi p={p} /> : null}
        {gift === 'yosegi' ? <Yosegi p={p} /> : null}
        {gift === 'maneki' ? <Maneki p={p} /> : null}
      </G>
    </Svg>
  );
}

interface GardenShelfProps {
  /** The pots to show, at most shelfPotCount(gifts) (utils/garden.ts shelfSample). */
  plants: GardenPlant[];
  season: Season;
  gifts: Gift[];
  pose: TamaPose;
  /** The shelf's full width in points. */
  width: number;
  onPressPlant?: (plant: GardenPlant) => void;
}

/**
 * The garden (docs/garden.md 3.2): a shelf of kanji pots in three rows (five pots wide on a phone, more on a tablet),
 * Tama's basket at the start of the top row, the gifts Tama brought on and above it, and the season's sprig hanging in
 * from the corner.
 */
export function GardenShelf({ plants, season, gifts, pose, width, onPressPlant }: GardenShelfProps) {
  const { isDark } = useTheme();
  const p = gardenColors(isDark);
  const inner = width - 2 * PADDING - 2;
  const columns = shelfColumns(width);
  const slot = inner / columns;
  const potWidth = Math.min(slot - 4, MAX_POT_WIDTH);
  const items: Item[] = [
    { kind: 'tama' },
    ...BESIDE_BASKET.filter((g) => gifts.includes(g)).map((gift) => ({ kind: 'gift' as const, gift })),
    ...plants.slice(0, shelfPotCount(gifts, columns)).map((plant) => ({ kind: 'pot' as const, plant })),
    ...AT_THE_END.filter((g) => gifts.includes(g)).map((gift) => ({ kind: 'gift' as const, gift })),
  ];
  return (
    <View style={[styles.shelf, { backgroundColor: p.shelfBack, borderColor: p.shelfBorder }]}>
      <ShelfTop width={inner} season={season} gifts={gifts} p={p} isDark={isDark} />
      {toRows(items, columns).map((row, i) => (
        <View key={i} style={i > 0 ? styles.nextRow : undefined}>
          <View style={styles.row}>
            {row.map((item) => (
              <View
                key={item.kind === 'pot' ? item.plant.kanjiId : item.kind === 'gift' ? item.gift : 'tama'}
                style={[styles.slot, { width: slot * span(item) }]}
              >
                {item.kind === 'tama' ? <TamaBasket pose={pose} width={2 * potWidth + 4} showName /> : null}
                {item.kind === 'pot' ? <Pot plant={item.plant} season={season} width={potWidth} onPress={onPressPlant} /> : null}
                {item.kind === 'gift' ? <ShelfGift gift={item.gift} width={potWidth} p={p} /> : null}
              </View>
            ))}
          </View>
          <View style={[styles.plank, { backgroundColor: p.shelf, borderBottomColor: p.shelfEdge }]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  shelf: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingHorizontal: PADDING,
    paddingBottom: 12,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  nextRow: {
    marginTop: 10,
  },
  slot: {
    alignItems: 'center',
  },
  plank: {
    height: 10,
    borderBottomWidth: 3,
    borderRadius: 2,
    marginTop: -3,
  },
});
