import { Animated } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { useIdleLoop } from '@/components/Motion';

import { Fonts, gardenColors, type GardenColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { CatState } from '@/utils/journey';

/** Tama's basket in each state of the journey (docs/garden.md 4.1). */
export type TamaPose = 'asleep' | 'waiting' | 'back' | 'away';

export function tamaPose(state: CatState): TamaPose {
  if (state.kind === 'ready') return 'waiting';
  if (state.kind === 'back' || state.kind === 'away') return state.kind;
  return 'asleep';
}

/** The whole basket (two shelf slots wide), and a crop on the cat and the rim for small sizes. */
const FULL_VIEWBOX = { x: -62, y: -56, width: 124, height: 84 };
const COMPACT_VIEWBOX = { x: -56, y: -44, width: 112, height: 72 };

function Curled({ palette: p }: { palette: GardenColors }) {
  return (
    <G transform="translate(-48 -46) scale(0.95)">
      <Path
        d="M14 50 C 10 34 26 22 50 22 C 74 22 90 34 86 48 C 84 54 76 56 70 56 L24 56 C 18 56 15 54 14 50 Z"
        fill={p.catFur}
        stroke={p.catInk}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path d="M50 22.6 C 62 22 74 26 80 34 C 70 36 58 32 52 27.5 Z" fill={p.catPatch} />
      <Path d="M76 44 C 82 40 88 43.5 86.4 49.5 C 82 52 78 50 76 44 Z" fill={p.catDark} />
      <Path d="M19 35 L17 21 L29 30 Z" fill={p.catPatch} stroke={p.catInk} strokeWidth={2} strokeLinejoin="round" />
      <Path d="M36 29 L45 19 L47 34 Z" fill={p.catFur} stroke={p.catInk} strokeWidth={2} strokeLinejoin="round" />
      <Path
        d="M16 44 C 15 34 23 28 33 28 C 44 28 49 36 47 45 C 46 52 40 55 31 55 C 22 55 17 51 16 44 Z"
        fill={p.catFur}
        stroke={p.catInk}
        strokeWidth={2}
      />
      <Path d="M17.5 38 C 19 32 24.5 29 29.5 29.2 C 28.5 34.5 23.5 38 17.5 38 Z" fill={p.catPatch} />
      <Path d="M21.5 43 q3.5 2.6 7 0 M33.5 43 q3.5 2.6 7 0" stroke={p.catInk} strokeWidth={2} fill="none" strokeLinecap="round" />
      <Ellipse cx={22} cy={48} rx={2.6} ry={1.4} fill={p.blush} opacity={0.75} />
      <Ellipse cx={40} cy={48} rx={2.6} ry={1.4} fill={p.blush} opacity={0.75} />
      <Path d="M29.5 47 L32.5 47 L31 48.8 Z" fill={p.red} />
    </G>
  );
}

/** Tama sitting in the basket, head and shoulders over the rim; eyes open, or happy arcs. */
function Peeking({ palette: p, happy }: { palette: GardenColors; happy: boolean }) {
  return (
    <G transform="translate(-47.5 -54) scale(0.95)">
      <Path
        d="M16 66 C 10 52 18 38 36 36 L64 36 C 82 38 90 52 84 66 Z"
        fill={p.catFur}
        stroke={p.catInk}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path d="M66 38.5 C 78 40 85 50 84.5 60 C 77 58 70 50 66 38.5 Z" fill={p.catDark} />
      <Path d="M32 30 L31 15 L43 25 Z" fill={p.catPatch} stroke={p.catInk} strokeWidth={2} strokeLinejoin="round" />
      <Path d="M50 24 L61 14 L62 29 Z" fill={p.catFur} stroke={p.catInk} strokeWidth={2} strokeLinejoin="round" />
      <Path d="M53.5 24 L58.8 19 L59.2 26 Z" fill={p.blush} />
      <Ellipse cx={46} cy={38} rx={18} ry={15} fill={p.catFur} stroke={p.catInk} strokeWidth={2} />
      <Path d="M29.5 33.5 C 31 27 36.5 24 42 24.3 C 41 30 36 33.6 29.5 33.5 Z" fill={p.catPatch} />
      {happy ? (
        <Path d="M36.5 39.5 q3.5 -3 7 0 M48.5 39.5 q3.5 -3 7 0" stroke={p.catInk} strokeWidth={2} fill="none" strokeLinecap="round" />
      ) : (
        <G>
          <Ellipse cx={40} cy={38} rx={2.3} ry={2.9} fill={p.catInk} />
          <Ellipse cx={52} cy={38} rx={2.3} ry={2.9} fill={p.catInk} />
          <Circle cx={40.7} cy={37.1} r={0.7} fill={p.catFur} />
          <Circle cx={52.7} cy={37.1} r={0.7} fill={p.catFur} />
        </G>
      )}
      <Ellipse cx={36.5} cy={43.5} rx={2.8} ry={1.5} fill={p.blush} opacity={0.75} />
      <Ellipse cx={55.5} cy={43.5} rx={2.8} ry={1.5} fill={p.blush} opacity={0.75} />
      <Path d="M44.5 42.6 L47.5 42.6 L46 44.4 Z" fill={p.red} />
      <Path d="M43.4 45.6 q1.3 1.5 2.6 0 q1.3 1.5 2.6 0" stroke={p.catInk} strokeWidth={1.1} fill="none" strokeLinecap="round" />
      <Path d="M31 43 L22 41.5 M31 45.5 L22 47 M61 43 L70 41.5 M61 45.5 L70 47" stroke={p.whisker} strokeWidth={0.8} strokeLinecap="round" />
    </G>
  );
}

function Paws({ palette: p }: { palette: GardenColors }) {
  return (
    <G>
      <Ellipse cx={-11} cy={4} rx={6.5} ry={3.6} fill={p.catFur} stroke={p.catInk} strokeWidth={1.6} />
      <Ellipse cx={7} cy={4} rx={6.5} ry={3.6} fill={p.catFur} stroke={p.catInk} strokeWidth={1.6} />
    </G>
  );
}

function Postcard({ palette: p }: { palette: GardenColors }) {
  return (
    <G transform="rotate(-10 40 4)">
      <Rect x={26} y={-10} width={30} height={21} rx={1.5} fill={p.paper} stroke={p.catInk} strokeWidth={1.4} />
      <Rect x={29} y={-7} width={16} height={15} fill={p.cloth} />
      <Path d="M29 4 L34 -1 L38 2 L45 -4 L45 8 L29 8 Z" fill={p.leaf} />
      <Rect x={47.5} y={-7} width={6} height={6} fill="none" stroke={p.red} strokeWidth={1.2} />
    </G>
  );
}

function Note({ palette: p }: { palette: GardenColors }) {
  return (
    <G transform="rotate(-8 0 -4)">
      <Rect x={-14} y={-12} width={26} height={16} rx={1} fill={p.paper} stroke={p.catInk} strokeWidth={1.2} />
      <Path d="M-10 -7 H8 M-10 -2.5 H4" stroke={p.paperLine} strokeWidth={1.2} />
    </G>
  );
}

interface TamaBasketProps {
  pose: TamaPose;
  /** Width in points. */
  width: number;
  /** Crop on the cat and the rim, so Tama's face shows at small sizes (the Today card). */
  compact?: boolean;
  /** たま on the basket's front (on the shelf). */
  showName?: boolean;
}

/** Tama in the bamboo basket: asleep, waiting, back with a postcard, or away (a note in the empty basket). */
export function TamaBasket({ pose, width, compact = false, showName = false }: TamaBasketProps) {
  const { isDark } = useTheme();
  const p = gardenColors(isDark);
  const box = compact ? COMPACT_VIEWBOX : FULL_VIEWBOX;
  // A sleeping Tama breathes, slowly (not with Reduce Motion).
  const breath = useIdleLoop(pose === 'asleep', 1700);
  const scaleY = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] });
  const label =
    pose === 'asleep'
      ? 'Tama asleep, curled up in a basket'
      : pose === 'waiting'
        ? 'Tama peeking over the basket rim'
        : pose === 'back'
          ? 'Tama back in the basket with a postcard'
          : 'An empty basket with a note from Tama';
  return (
    <Animated.View style={{ transformOrigin: 'bottom', transform: [{ scaleY }] }}>
      <Svg width={width} height={(width * box.height) / box.width} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} accessibilityLabel={label}>
        <Ellipse cx={0} cy={2} rx={52} ry={8} fill={p.basketInside} />
        {pose === 'asleep' ? <Curled palette={p} /> : null}
        {pose === 'waiting' || pose === 'back' ? <Peeking palette={p} happy={pose === 'back'} /> : null}
        {pose === 'away' ? <Note palette={p} /> : null}
        <Path d="M-52 2 C -50 20 -36 28 0 28 C 36 28 50 20 52 2 C 40 10 20 12 0 12 C -20 12 -40 10 -52 2 Z" fill={p.basket} />
        <Path d="M-47 12 C -30 20 30 20 47 12 M-40 20 C -20 26 20 26 40 20" stroke={p.basketWeave} strokeWidth={1.2} fill="none" />
        <Path d="M-52 2 C -40 10 -20 12 0 12 C 20 12 40 10 52 2" stroke={p.basketRim} strokeWidth={2.2} fill="none" strokeLinecap="round" />
        {showName ? (
          <SvgText x={0} y={24} textAnchor="middle" fontFamily={Fonts.kanjiBold} fontSize={10} fill={p.basketText} opacity={0.85}>
            たま
          </SvgText>
        ) : null}
        {pose === 'waiting' || pose === 'back' ? <Paws palette={p} /> : null}
        {pose === 'back' ? <Postcard palette={p} /> : null}
        {pose === 'asleep' ? (
          <G>
            <SvgText x={18} y={-30} fontFamily={Fonts.kanji} fontSize={10} fill={p.whisker}>
              z
            </SvgText>
            <SvgText x={26} y={-37} fontFamily={Fonts.kanji} fontSize={13} fill={p.whisker}>
              z
            </SvgText>
          </G>
        ) : null}
      </Svg>
    </Animated.View>
  );
}
