import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Fonts, gardenColors, type GardenColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Gift } from '@/utils/garden';

/**
 * The gifts Tama brings home (docs/garden.md 3.5), each drawn at the origin: standing gifts with their base at
 * y = 0, hanging ones (wind chime, lantern) from their hook at y = 0.
 */

/** A daruma: one eye painted for a wish, the second once the road is walked. */
export function Daruma({ p, eyes }: { p: GardenColors; eyes: 1 | 2 }) {
  return (
    <G>
      <Path
        d="M0 -30 C 12 -30 16 -18 15 -10 C 14 -2 8 0 0 0 C -8 0 -14 -2 -15 -10 C -16 -18 -12 -30 0 -30 Z"
        fill={p.red}
        stroke={p.catInk}
        strokeWidth={1.2}
      />
      <Ellipse cx={0} cy={-19} rx={8.5} ry={7.5} fill={p.catFur} />
      <Path d="M-7 -24.5 q2.2 -2.2 4.4 0 M2.6 -24.5 q2.2 -2.2 4.4 0" stroke={p.catInk} strokeWidth={1.3} fill="none" strokeLinecap="round" />
      <Circle cx={-3.2} cy={-19.5} r={2.1} fill={p.catInk} />
      <Circle cx={3.2} cy={-19.5} r={2.1} fill={eyes === 2 ? p.catInk : p.catFur} stroke={p.catInk} strokeWidth={0.9} />
      <Path d="M-4.4 -15 q4.4 2.4 8.8 0" stroke={p.catInk} strokeWidth={1.1} fill="none" strokeLinecap="round" />
      <Path d="M-6.5 -6 h13" stroke={p.gold} strokeWidth={1.6} strokeLinecap="round" />
    </G>
  );
}

/** A glass wind chime with a red goldfish and its paper strip, hanging from (0, 0). */
export function Furin({ p }: { p: GardenColors }) {
  return (
    <G>
      <Path d="M0 0 L0 14" stroke={p.whisker} strokeWidth={1} />
      <Path d="M-11 30 C -11 18 -6 14 0 14 C 6 14 11 18 11 30 Z" fill={p.glass} opacity={0.9} stroke={p.glassEdge} strokeWidth={1} />
      <Ellipse cx={-4} cy={25} rx={2.6} ry={1.5} fill={p.red} />
      <Ellipse cx={4} cy={21} rx={2} ry={1.2} fill={p.red} />
      <Path d="M0 30 L0 36" stroke={p.whisker} strokeWidth={1} />
      <G transform="rotate(4 0 36)">
        <Rect x={-4} y={36} width={8} height={24} fill={p.red} />
        <SvgText x={0} y={51} textAnchor="middle" fontFamily={Fonts.kanji} fontSize={7} fill={p.catFur}>
          涼
        </SvgText>
      </G>
    </G>
  );
}

/** An Odawara paper lantern hanging from (0, 0); `lit` adds the glow (the garden at night). */
export function Chochin({ p, lit }: { p: GardenColors; lit: boolean }) {
  return (
    <G>
      {lit ? <Circle cx={0} cy={26} r={22} fill={p.lanternGlow} opacity={0.14} /> : null}
      <Path d="M0 0 L0 5" stroke={p.whisker} strokeWidth={1} />
      <Rect x={-8} y={5} width={16} height={4} rx={1} fill={p.lanternCap} />
      <Rect x={-9} y={9} width={18} height={27} rx={8} fill={p.lanternPaper} />
      <Path d="M-8.5 14 H8.5 M-9 19 H9 M-9 24 H9 M-9 29 H9 M-8.5 33 H8.5" stroke="#C9B48A" strokeWidth={0.8} />
      <Circle cx={0} cy={22} r={4} fill="none" stroke={p.red} strokeWidth={1.3} />
      <Rect x={-8} y={36} width={16} height={4} rx={1} fill={p.lanternCap} />
    </G>
  );
}

/** A Hakone marquetry box. */
export function Yosegi({ p }: { p: GardenColors }) {
  return (
    <G>
      <Rect x={-16} y={-18} width={32} height={18} rx={1.5} fill="#C9A97E" stroke={p.basketWeave} strokeWidth={1} />
      <Path d="M-16 -13 H16" stroke={p.basketWeave} strokeWidth={1} />
      <Path d="M-16 -8 L-12 -2 L-8 -8 L-4 -2 L0 -8 L4 -2 L8 -8 L12 -2 L16 -8" stroke={p.basketWeave} strokeWidth={1} fill="none" />
      <Path d="M-12 -18 L-8 -13 L-4 -18 L0 -13 L4 -18 L8 -13 L12 -18" stroke="#8A6A48" strokeWidth={0.8} fill="none" />
    </G>
  );
}

/** A teacup of Shizuoka green tea, steaming. */
export function Yunomi({ p }: { p: GardenColors }) {
  return (
    <G>
      <Path d="M-3 -21 q3 -4 0 -8 M3 -21 q3 -4 0 -8" stroke={p.whisker} strokeWidth={1} fill="none" strokeLinecap="round" />
      <Path d="M-9 -17 L9 -17 L7.5 0 L-7.5 0 Z" fill="#7E9C7A" stroke={p.catInk} strokeWidth={1} />
      <Ellipse cx={0} cy={-17} rx={9} ry={2} fill={p.leaf} />
      <Path d="M-7.6 -8 H7.6" stroke="#5E7D5A" strokeWidth={1} />
    </G>
  );
}

/** A beckoning cat, paw raised, holding a gold coin. */
export function Maneki({ p }: { p: GardenColors }) {
  return (
    <G>
      <Path d="M-8 -26 L-7 -34 L-2 -28 Z" fill={p.catPatch} stroke={p.catInk} strokeWidth={1.1} strokeLinejoin="round" />
      <Path d="M2 -28 L7 -34 L8 -26 Z" fill={p.catFur} stroke={p.catInk} strokeWidth={1.1} strokeLinejoin="round" />
      <Path d="M-11 0 C -12 -10 -10 -16 0 -16 C 10 -16 12 -10 11 0 Z" fill={p.catFur} stroke={p.catInk} strokeWidth={1.2} />
      <Path
        d="M7 -13 C 11 -17 12 -26 10.5 -30 C 9 -32.5 5.5 -31 6.5 -27.5 C 7.5 -23 6 -18 4.5 -15 Z"
        fill={p.catFur}
        stroke={p.catInk}
        strokeWidth={1.1}
      />
      <Ellipse cx={0} cy={-21} rx={9} ry={8} fill={p.catFur} stroke={p.catInk} strokeWidth={1.2} />
      <Path d="M-5 -21 q1.5 1.4 3 0 M2 -21 q1.5 1.4 3 0" stroke={p.catInk} strokeWidth={1.1} fill="none" strokeLinecap="round" />
      <Path d="M-0.8 -18.4 L0.8 -18.4 L0 -17.4 Z" fill={p.red} />
      <Path d="M-7 -14.5 q7 3 14 0" stroke={p.red} strokeWidth={2} fill="none" strokeLinecap="round" />
      <Circle cx={0} cy={-12.6} r={1.6} fill={p.gold} />
      <Ellipse cx={-4} cy={-6} rx={3.6} ry={4.6} fill={p.gold} stroke={p.catInk} strokeWidth={0.6} />
    </G>
  );
}

/** A folding fan with a red sun, its pivot at (0, 0). */
export function Sensu({ p }: { p: GardenColors }) {
  return (
    <G>
      <Path d="M0 0 L-22 -18 A 28 28 0 0 1 22 -18 Z" fill={p.lanternPaper} stroke={p.catInk} strokeWidth={1} />
      <Path d="M0 0 L-11 -25 M0 0 L0 -28 M0 0 L11 -25" stroke="#C9B48A" strokeWidth={0.8} />
      <Circle cx={0} cy={-19} r={4} fill={p.red} />
    </G>
  );
}

/** Three indigo tie-dye panels with 庭 on the middle one, hanging from a rod at y = 0, centred on x = 0. */
export function Noren({ p }: { p: GardenColors }) {
  const panels = [-75.5, -24.5, 26.5];
  const dots: [number, number][] = [];
  for (const left of [panels[0], panels[2]]) {
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) dots.push([left + 7 + col * 12 + (row % 2) * 6, 9 + row * 10]);
    }
  }
  for (const [x, y] of [[-17, 9], [17, 9], [-17, 41], [17, 41]] as const) dots.push([x, y]);
  return (
    <G>
      {panels.map((left) => (
        <Rect key={left} x={left} y={1} width={49} height={46} fill={p.cloth} />
      ))}
      {dots.map(([x, y]) => (
        <Circle key={`${x}-${y}`} cx={x} cy={y} r={2} fill="none" stroke={p.clothDots} strokeWidth={1} opacity={0.75} />
      ))}
      <SvgText x={0} y={31} textAnchor="middle" fontFamily={Fonts.kanjiBold} fontSize={20} fill={p.clothDots}>
        庭
      </SvgText>
    </G>
  );
}

/** Each gift's box for GiftIcon: [x, y, width, height]. */
const ICON_BOX: Record<Gift, [number, number, number, number]> = {
  daruma: [-17, -32, 34, 34],
  furin: [-14, 0, 28, 62],
  chochin: [-24, 0, 48, 50],
  yosegi: [-18, -20, 36, 22],
  yunomi: [-12, -31, 24, 33],
  maneki: [-14, -36, 28, 38],
  noren: [-78, 0, 156, 48],
  sensu: [-24, -30, 48, 32],
};

/** One gift on its own, `height` points tall. */
export function GiftIcon({ gift, height, darumaEyes = 1 }: { gift: Gift; height: number; darumaEyes?: 1 | 2 }) {
  const { isDark } = useTheme();
  const p = gardenColors(isDark);
  const [x, y, w, h] = ICON_BOX[gift];
  return (
    <Svg width={(height * w) / h} height={height} viewBox={`${x} ${y} ${w} ${h}`} accessible={false}>
      {gift === 'daruma' ? <Daruma p={p} eyes={darumaEyes} /> : null}
      {gift === 'furin' ? <Furin p={p} /> : null}
      {gift === 'chochin' ? <Chochin p={p} lit={isDark} /> : null}
      {gift === 'yosegi' ? <Yosegi p={p} /> : null}
      {gift === 'yunomi' ? <Yunomi p={p} /> : null}
      {gift === 'maneki' ? <Maneki p={p} /> : null}
      {gift === 'noren' ? <Noren p={p} /> : null}
      {gift === 'sensu' ? <Sensu p={p} /> : null}
    </Svg>
  );
}
