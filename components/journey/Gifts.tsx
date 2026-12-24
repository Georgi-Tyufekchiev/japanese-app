import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { journeyColors } from '@/constants/journeyColors';
import { Fonts, type GardenColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Gift } from '@/utils/gifts';

/**
 * The gifts Tama brings home (docs/journey.md), each drawn at the origin: standing gifts with their base at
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

/** An Odawara paper lantern hanging from (0, 0); `lit` adds the glow (the house at night, later). */
export function Chochin({ p, lit }: { p: GardenColors; lit: boolean }) {
  return (
    <G>
      {lit ? <Circle cx={0} cy={26} r={22} fill={p.lanternGlow} opacity={0.14} /> : null}
      <Path d="M0 0 L0 5" stroke={p.whisker} strokeWidth={1} />
      <Rect x={-8} y={5} width={16} height={4} rx={1} fill={p.lanternCap} />
      <Rect x={-9} y={9} width={18} height={27} rx={8} fill={p.lanternPaper} />
      <Path d="M-8.5 14 H8.5 M-9 19 H9 M-9 24 H9 M-9 29 H9 M-8.5 33 H8.5" stroke={p.rib} strokeWidth={0.8} />
      <Circle cx={0} cy={22} r={4} fill="none" stroke={p.red} strokeWidth={1.3} />
      <Rect x={-8} y={36} width={16} height={4} rx={1} fill={p.lanternCap} />
    </G>
  );
}

/** A Hakone marquetry box. */
export function Yosegi({ p }: { p: GardenColors }) {
  return (
    <G>
      <Rect x={-16} y={-18} width={32} height={18} rx={1.5} fill={p.straw} stroke={p.basketWeave} strokeWidth={1} />
      <Path d="M-16 -13 H16" stroke={p.basketWeave} strokeWidth={1} />
      <Path d="M-16 -8 L-12 -2 L-8 -8 L-4 -2 L0 -8 L4 -2 L8 -8 L12 -2 L16 -8" stroke={p.basketWeave} strokeWidth={1} fill="none" />
      <Path d="M-12 -18 L-8 -13 L-4 -18 L0 -13 L4 -18 L8 -13 L12 -18" stroke={p.wood} strokeWidth={0.8} fill="none" />
    </G>
  );
}

/** A teacup of Shizuoka green tea, steaming. */
export function Yunomi({ p }: { p: GardenColors }) {
  return (
    <G>
      <Path d="M-3 -21 q3 -4 0 -8 M3 -21 q3 -4 0 -8" stroke={p.whisker} strokeWidth={1} fill="none" strokeLinecap="round" />
      <Path d="M-9 -17 L9 -17 L7.5 0 L-7.5 0 Z" fill={p.glaze} stroke={p.catInk} strokeWidth={1} />
      <Ellipse cx={0} cy={-17} rx={9} ry={2} fill={p.leaf} />
      <Path d="M-7.6 -8 H7.6" stroke={p.glazeBand} strokeWidth={1} />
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
      <Path d="M0 0 L-11 -25 M0 0 L0 -28 M0 0 L11 -25" stroke={p.rib} strokeWidth={0.8} />
      <Circle cx={0} cy={-19} r={4} fill={p.red} />
    </G>
  );
}

/** A small stone lantern (灯籠), its base at (0, 0); `lit` glows (the house at night, later). */
export function Toro({ p, lit }: { p: GardenColors; lit: boolean }) {
  return (
    <G>
      {lit ? <Circle cx={0} cy={-53} r={16} fill={p.lanternGlow} opacity={0.12} /> : null}
      <G transform="scale(0.9)" stroke={p.stoneLine} strokeWidth={1.4} strokeLinejoin="round">
        <Rect x={-14} y={-8} width={28} height={8} rx={1.5} fill={p.stone} />
        <Rect x={-5} y={-40} width={10} height={32} fill={p.stone} />
        <Rect x={-16} y={-48} width={32} height={8} rx={1.5} fill={p.stone} />
        <Rect x={-12} y={-68} width={24} height={20} fill={p.stone} />
        <Rect x={-6} y={-64} width={12} height={11} fill={lit ? p.lanternGlow : p.lanternPaper} />
        <Path d="M-22 -68 L0 -84 L22 -68 Z" fill={p.stone} />
        <Circle cx={0} cy={-88} r={4} fill={p.stone} />
      </G>
    </G>
  );
}

/** A Shigaraki pottery tanuki: straw hat, big belly, a sake flask. */
export function Tanuki({ p }: { p: GardenColors }) {
  const fur = p.tanukiFur;
  const cream = p.tanukiBelly;
  const straw = p.straw;
  return (
    <G>
      <Ellipse cx={0} cy={-2} rx={20} ry={4} fill={p.catInk} opacity={0.2} />
      <Path d="M-17 -2 C -21 -24 -16 -40 0 -40 C 16 -40 21 -24 17 -2 Z" fill={fur} />
      <Ellipse cx={0} cy={-16} rx={13} ry={13} fill={cream} />
      <Path d="M-14 -58 l-4 -6 l6 1 Z M14 -58 l4 -6 l-6 1 Z" fill={fur} />
      <Circle cx={0} cy={-50} r={13} fill={fur} />
      <Path d="M-11 -50 q11 -9 22 0 q-3 8 -11 8 q-8 0 -11 -8 Z" fill={cream} />
      <Ellipse cx={-5} cy={-51} rx={3.6} ry={3} fill={p.tanukiEye} />
      <Ellipse cx={5} cy={-51} rx={3.6} ry={3} fill={p.tanukiEye} />
      <Circle cx={-5} cy={-51} r={1.2} fill={p.eyeShine} />
      <Circle cx={5} cy={-51} r={1.2} fill={p.eyeShine} />
      <Circle cx={0} cy={-45} r={1.6} fill={p.catInk} />
      <Ellipse cx={0} cy={-62} rx={16} ry={4} fill={straw} />
      <Path d="M-9 -63 q9 -12 18 0 Z" fill={straw} />
      <Path d="M14 -30 l8 -2 l2 14 l-8 2 Z" fill={p.flask} stroke={fur} strokeWidth={1} />
    </G>
  );
}

/** Yuki, a Shiba Inu, sitting: curled tail, white cheeks and chest; its paws at (0, 0). */
export function Yuki({ p }: { p: GardenColors }) {
  const coat = p.shiba;
  const cream = p.shibaWhite;
  const shade = p.shibaShade;
  return (
    <G>
      <Path d="M14 -18 C 26 -22 28 -36 18 -38 C 10 -40 8 -30 14 -28" stroke={coat} strokeWidth={6} fill="none" strokeLinecap="round" />
      <Path d="M-15 0 C -18 -18 -12 -32 0 -32 C 12 -32 18 -18 15 0 Z" fill={coat} />
      {/* Haunches, a white bib, two front legs with white socks. */}
      <Path d="M-16 0 C -18 -6 -16 -12 -11 -12 C -8 -8 -8 -3 -9 0 Z M16 0 C 18 -6 16 -12 11 -12 C 8 -8 8 -3 9 0 Z" fill={shade} />
      <Path d="M-8 -30 C -9 -22 -6 -15 0 -14 C 6 -15 9 -22 8 -30 Z" fill={cream} />
      <Path d="M-8.5 0 L -8 -13 C -7 -15 -3 -15 -2 -13 L -1.5 0 Z M8.5 0 L 8 -13 C 7 -15 3 -15 2 -13 L 1.5 0 Z" fill={coat} />
      <Path d="M0 -14 L 0 -1" stroke={shade} strokeWidth={1} />
      <Path d="M-9.5 0 C -9.5 -2.6 -1 -2.6 -1 0 Z M9.5 0 C 9.5 -2.6 1 -2.6 1 0 Z" fill={cream} />
      <Path d="M-14 -45 C -15 -51 -13 -57 -9 -59 C -6 -56 -4 -52 -4 -48 Z M14 -45 C 15 -51 13 -57 9 -59 C 6 -56 4 -52 4 -48 Z" fill={coat} />
      <Path d="M-11.5 -48 C -12 -51.5 -11 -54.5 -9 -56 C -7.5 -54 -6.5 -51.5 -6.5 -49.5 Z M11.5 -48 C 12 -51.5 11 -54.5 9 -56 C 7.5 -54 6.5 -51.5 6.5 -49.5 Z" fill={p.shibaEar} />
      <Ellipse cx={0} cy={-40} rx={14} ry={12} fill={coat} />
      <Path d="M-12 -36 C -10 -30 -4 -28 0 -28 C 4 -28 10 -30 12 -36 C 8 -33 4 -33 0 -33 C -4 -33 -8 -33 -12 -36 Z" fill={cream} />
      <Ellipse cx={0} cy={-33} rx={6} ry={4} fill={cream} />
      <Ellipse cx={-5.5} cy={-46} rx={1.4} ry={0.9} fill={cream} />
      <Ellipse cx={5.5} cy={-46} rx={1.4} ry={0.9} fill={cream} />
      <Ellipse cx={-5} cy={-42} rx={1.7} ry={2} fill={p.catInk} />
      <Ellipse cx={5} cy={-42} rx={1.7} ry={2} fill={p.catInk} />
      <Ellipse cx={0} cy={-36} rx={2.2} ry={1.6} fill={p.catInk} />
      <Path d="M-2 -33 q2 2 4 0" stroke={p.catInk} strokeWidth={0.9} fill="none" />
      <Ellipse cx={0} cy={-30} rx={1.6} ry={2.2} fill={p.red} />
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
  yuki: [-20, -64, 48, 66],
  toro: [-22, -94, 44, 96],
  tanuki: [-22, -70, 48, 72],
  furin: [-14, 0, 28, 62],
  chochin: [-24, 0, 48, 50],
  yosegi: [-18, -20, 36, 22],
  yunomi: [-12, -31, 24, 33],
  maneki: [-14, -36, 28, 38],
  noren: [-78, 0, 156, 48],
  sensu: [-24, -30, 48, 32],
};

/** The height at which a gift fits a box of `width` by `height` (the noren is much wider than tall). */
export function giftHeight(gift: Gift, width: number, height: number): number {
  const [, , w, h] = ICON_BOX[gift];
  return Math.min(height, (width * h) / w);
}

/** One gift on its own, `height` points tall. */
export function GiftIcon({ gift, height, darumaEyes = 1 }: { gift: Gift; height: number; darumaEyes?: 1 | 2 }) {
  const { isDark } = useTheme();
  const p = journeyColors(isDark);
  const [x, y, w, h] = ICON_BOX[gift];
  return (
    <Svg width={(height * w) / h} height={height} viewBox={`${x} ${y} ${w} ${h}`} accessible={false}>
      {gift === 'daruma' ? <Daruma p={p} eyes={darumaEyes} /> : null}
      {gift === 'yuki' ? <Yuki p={p} /> : null}
      {gift === 'toro' ? <Toro p={p} lit={isDark} /> : null}
      {gift === 'tanuki' ? <Tanuki p={p} /> : null}
      {gift === 'furin' ? <Furin p={p} /> : null}
      {/* Unlit: its faint halo turns into a brown disc on the indigo page. */}
      {gift === 'chochin' ? <Chochin p={p} lit={false} /> : null}
      {gift === 'yosegi' ? <Yosegi p={p} /> : null}
      {gift === 'yunomi' ? <Yunomi p={p} /> : null}
      {gift === 'maneki' ? <Maneki p={p} /> : null}
      {gift === 'noren' ? <Noren p={p} /> : null}
      {gift === 'sensu' ? <Sensu p={p} /> : null}
    </Svg>
  );
}
