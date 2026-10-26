import { Pressable } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Fonts, gardenColors, SEASON_COLORS, type GardenColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { STAGE_NAME, stageForBox, type Plant as GardenPlant, type PlantStage, type Season } from '@/utils/garden';

interface PlantShapeProps {
  stage: PlantStage;
  thirsty?: boolean;
  tricky?: boolean;
  season: Season;
  palette: GardenColors;
}

/** A pair of leaves meeting the stem at `y` (negative = up), `size` 1 for the lower, larger pair. */
function leaves(y: number, size = 1): string {
  const w = 8 * size;
  const h = 12 * size;
  return (
    `M0 ${y} C ${-w} ${y - 2} ${-w - 4} ${y - h + 4} ${-w - 3} ${y - h} C ${-w + 3} ${y - h + 1} 0 ${y - h / 2} 0 ${y} Z ` +
    `M0 ${y} C ${w} ${y - 2} ${w + 4} ${y - h + 4} ${w + 3} ${y - h} C ${w - 3} ${y - h + 1} 0 ${y - h / 2} 0 ${y} Z`
  );
}

const PETAL_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * One plant (docs/garden.md 3.1), drawn with its base at (0, 0): a seed, a sprout, a young plant, a bud, the
 * season's flower or a bonsai. A thirsty plant droops, faded, under a drop; a tricky kanji gets a bamboo stake.
 */
export function PlantShape({ stage, thirsty = false, tricky = false, season, palette }: PlantShapeProps) {
  const petals = SEASON_COLORS[season];
  const stem = (top: number) => <Path d={`M0 0 L0 ${top}`} stroke={palette.stem} strokeWidth={1.8} strokeLinecap="round" />;
  let body;
  if (thirsty && stage !== 'seed') {
    body = (
      <G>
        <Path d="M0 0 C 0 -9 1 -15 7 -17" stroke={palette.wiltedStem} strokeWidth={1.8} fill="none" strokeLinecap="round" />
        <Path d="M7 -17 C 11 -16 13 -11 12 -7 C 8 -8 6 -12 7 -17 Z" fill={palette.wilted} />
        <Path d="M0 -9 C -5 -8 -9 -5 -9 -1 C -5 -1 -1 -4 0 -9 Z" fill={palette.wilted} />
        <Path d="M5 -38 C 2 -33 1 -31 1 -29 A 4 4 0 0 0 9 -29 C 9 -31 8 -33 5 -38 Z" fill={palette.drop} />
      </G>
    );
  } else if (stage === 'seed') {
    body = <Ellipse cx={0} cy={-2} rx={3.4} ry={2.4} fill={palette.bamboo} />;
  } else if (stage === 'sprout') {
    body = (
      <G>
        {stem(-12)}
        <Path d={leaves(-9, 0.8)} fill={palette.leaf} />
      </G>
    );
  } else if (stage === 'young') {
    body = (
      <G>
        {stem(-26)}
        <Path d={leaves(-7)} fill={palette.leaf} />
        <Path d={leaves(-18, 0.7)} fill={palette.leaf} />
      </G>
    );
  } else if (stage === 'bud') {
    body = (
      <G>
        {stem(-32)}
        <Path d={leaves(-7)} fill={palette.leaf} />
        <Ellipse cx={0} cy={-37} rx={3.8} ry={5.6} fill={petals.petals} />
        <Path d="M-3.6 -33 L0 -29 L3.6 -33" stroke={palette.leaf} strokeWidth={1.5} fill="none" strokeLinejoin="round" />
      </G>
    );
  } else if (stage === 'flower') {
    body = (
      <G>
        {stem(-32)}
        <Path d={leaves(-7)} fill={palette.leaf} />
        {PETAL_ANGLES.map((angle) => (
          <Ellipse key={angle} cx={0} cy={-45} rx={2.8} ry={4.6} fill={petals.petals} transform={`rotate(${angle} 0 -38)`} />
        ))}
        <Circle cx={0} cy={-38} r={3} fill={petals.center} />
      </G>
    );
  } else {
    body = (
      <G>
        <Path d="M0 0 C 0 -9 -5 -14 2 -24" stroke={palette.bark} strokeWidth={3} fill="none" strokeLinecap="round" />
        <Path d="M1 -16 C 6 -18 9 -20 12 -24" stroke={palette.bark} strokeWidth={1.8} fill="none" strokeLinecap="round" />
        <Path
          d="M-14 -27 C -16 -33 -8 -37 -2 -34 C 2 -40 14 -38 14 -31 C 20 -30 19 -23 13 -22 C 10 -18 2 -19 0 -22 C -5 -19 -14 -21 -14 -27 Z"
          fill={palette.leaf}
        />
        <Path d="M6 -26 C 6 -30 12 -31 15 -28 C 19 -28 19 -22 15 -21 C 12 -19 7 -21 6 -26 Z" fill={palette.stem} />
      </G>
    );
  }
  return (
    <G>
      {tricky && stage !== 'seed' ? (
        <G>
          <Path d="M-9 2 L-9 -26" stroke={palette.bamboo} strokeWidth={1.8} strokeLinecap="round" />
          <Path d="M-10.5 -15 L-1 -15" stroke={palette.bamboo} strokeWidth={1.1} strokeLinecap="round" />
        </G>
      ) : null}
      {body}
    </G>
  );
}

/** The pot's box: the plant grows up from (0, 0), the pot stands below it, its feet at the bottom. */
export const POT_VIEWBOX = { x: -30, y: -56, width: 60, height: 84 };

/** A pot drawn with its rim at (0, 0): dry, cracked soil when thirsty, and the kanji written on its front. */
export function PotShape({ literal, dry, palette }: { literal: string; dry: boolean; palette: GardenColors }) {
  return (
    <G>
      <Ellipse cx={0} cy={0.5} rx={17} ry={2.6} fill={dry ? palette.potDry : palette.potSoil} />
      {dry ? <Path d="M-6 0 L-2 1.2 L2 -0.2" stroke={palette.potCrack} strokeWidth={0.8} fill="none" /> : null}
      <Rect x={-20} y={1} width={40} height={6} rx={2} fill={palette.potRim} />
      <Path d="M-17 7 L17 7 L13.5 26 L-13.5 26 Z" fill={palette.pot} />
      <Rect x={-11} y={26} width={5} height={2} fill={palette.potFoot} />
      <Rect x={6} y={26} width={5} height={2} fill={palette.potFoot} />
      <SvgText x={0} y={21} textAnchor="middle" fontFamily={Fonts.kanjiBold} fontSize={15} fill={palette.potText}>
        {literal}
      </SvgText>
    </G>
  );
}

interface PotProps {
  plant: GardenPlant;
  season: Season;
  /** Width in points; the height follows the pot's proportions. */
  width: number;
  onPress?: (plant: GardenPlant) => void;
}

/** A kanji's pot (docs/garden.md 3.2): its plant at its stage, the kanji on the pot; tap to open the kanji. */
export function Pot({ plant, season, width, onPress }: PotProps) {
  const { isDark } = useTheme();
  const palette = gardenColors(isDark);
  const stage = stageForBox(plant.box);
  const { x, y, width: w, height: h } = POT_VIEWBOX;
  return (
    <Pressable
      onPress={onPress ? () => onPress(plant) : undefined}
      disabled={!onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      accessibilityRole="button"
      accessibilityLabel={`${plant.literal}: ${STAGE_NAME[stage]}${plant.thirsty ? ', thirsty' : ''}${plant.tricky ? ', tricky' : ''}`}
    >
      <Svg width={width} height={(width * h) / w} viewBox={`${x} ${y} ${w} ${h}`}>
        <G transform="scale(1.1)">
          <PlantShape stage={stage} thirsty={plant.thirsty} tricky={plant.tricky} season={season} palette={palette} />
        </G>
        <PotShape literal={plant.literal} dry={plant.thirsty} palette={palette} />
      </Svg>
    </Pressable>
  );
}
