import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import type { GardenColors } from '@/constants/theme';

/**
 * Tama and Yuki on the road (the widgets while Tama is away, docs/widgets.md), and Yuki asleep by the basket.
 * Each is drawn walking right with its feet on y = 0, centred on x = 0.
 */

const STRAW = '#D9B36A';
const STRAW_LINE = '#A88A60';
const STICK = '#8A6A48';
const COAT = '#D9873E';
const CREAM = '#FFF4E8';
const EAR = '#B5652A';

function Leg({ x, angle, p }: { x: number; angle: number; p: GardenColors }) {
  return (
    <Rect
      x={x - 4}
      y={-13}
      width={8}
      height={13}
      rx={4}
      fill={p.catFur}
      stroke={p.catInk}
      strokeWidth={2}
      transform={`rotate(${angle} ${x} -6)`}
    />
  );
}

/** Tama walking the road: a sugegasa straw hat and a furoshiki bundle on a stick. */
export function TamaTraveller({ p }: { p: GardenColors }) {
  const ink = { stroke: p.catInk, strokeWidth: 2, strokeLinejoin: 'round' as const };
  const tail = 'M-22 -20 C -31 -20 -36 -26 -35 -33 C -34.5 -37 -31 -38 -30 -35';
  return (
    <G>
      <Path d={tail} fill="none" stroke={p.catInk} strokeWidth={8} strokeLinecap="round" />
      <Path d={tail} fill="none" stroke={p.catFur} strokeWidth={4.2} strokeLinecap="round" />
      <Path d="M-34.6 -30.5 C -35.4 -34 -33.6 -37.4 -30.6 -36.6" fill="none" stroke={p.catDark} strokeWidth={4.2} strokeLinecap="round" />
      <Leg x={-15} angle={12} p={p} />
      <Leg x={13} angle={-14} p={p} />
      <Ellipse cx={0} cy={-19} rx={24} ry={12.5} fill={p.catFur} {...ink} />
      <Path d="M-8 -31 C 2 -32.5 10 -30 13 -25 C 6 -22 -4 -24 -8 -31 Z" fill={p.catPatch} />
      <Path d="M-23.3 -16 C -22 -24 -17 -29.5 -12 -30.5 C -12 -24 -16 -18 -23.3 -16 Z" fill={p.catDark} />
      <Leg x={-7} angle={-10} p={p} />
      <Leg x={20} angle={16} p={p} />
      {/* The stick over the shoulder, the bundle behind. */}
      <Path d="M28 -28 L -14 -60" stroke={STICK} strokeWidth={2.4} strokeLinecap="round" />
      <Path d="M-24 -58 C -30 -56 -32 -46 -24 -43 C -18 -41 -8 -42 -6 -48 C -4 -55 -12 -62 -18 -60 Z" fill={p.cloth} {...ink} />
      <Path d="M-18 -60 L -21 -67 L -14 -63 L -10 -68 L -11 -60" fill={p.cloth} {...ink} />
      {[
        [-22, -50],
        [-13, -48],
        [-17, -54],
      ].map(([cx, cy]) => (
        <Circle key={`${cx}`} cx={cx} cy={cy} r={1.6} fill="none" stroke={p.clothDots} strokeWidth={1} />
      ))}
      {/* Head, three-quarter view. */}
      <Path d="M15 -40 L13 -52 L23 -45 Z" fill={p.catPatch} {...ink} />
      <Path d="M31 -45 L40 -52 L39 -40 Z" fill={p.catFur} {...ink} />
      <Ellipse cx={27} cy={-34} rx={14} ry={12} fill={p.catFur} {...ink} />
      <Path d="M14.5 -37 C 15 -42 19 -45.5 23.5 -45.8 C 23 -41 19.5 -37.5 14.5 -37 Z" fill={p.catPatch} />
      <Ellipse cx={25} cy={-34} rx={1.9} ry={2.4} fill={p.catInk} />
      <Ellipse cx={34} cy={-34} rx={1.9} ry={2.4} fill={p.catInk} />
      <Circle cx={25.6} cy={-34.8} r={0.6} fill={p.catFur} />
      <Circle cx={34.6} cy={-34.8} r={0.6} fill={p.catFur} />
      <Ellipse cx={22} cy={-29.5} rx={2.4} ry={1.3} fill={p.blush} opacity={0.75} />
      <Ellipse cx={37.5} cy={-29.5} rx={2.4} ry={1.3} fill={p.blush} opacity={0.75} />
      <Path d="M28.5 -30.6 L31 -30.6 L29.75 -29.1 Z" fill={p.red} />
      <Path d="M28.6 -27.8 q1.1 1.3 2.3 0" stroke={p.catInk} strokeWidth={1} fill="none" strokeLinecap="round" />
      <Path d="M16 -31 L9 -32 M16 -29 L9 -27.5 M40 -31 L46 -32 M40 -29 L46 -27.5" stroke={p.whisker} strokeWidth={0.7} strokeLinecap="round" />
      {/* The sugegasa. */}
      <Path d="M8 -44 C 16 -58 36 -60 46 -49 C 34 -45 20 -44 8 -44 Z" fill={STRAW} {...ink} />
      <Path d="M15 -46.5 C 20 -54 32 -55.5 38 -50 M22 -45.5 C 25 -52 31 -53 34 -48.5" stroke={STRAW_LINE} strokeWidth={1} fill="none" />
    </G>
  );
}

/** Yuki trotting alongside, curled tail up. */
export function YukiTrotting({ p }: { p: GardenColors }) {
  const leg = (x: number, angle: number) => (
    <Rect x={x - 3} y={-12} width={6} height={12} rx={3} fill={COAT} transform={`rotate(${angle} ${x} -6)`} />
  );
  return (
    <G>
      <Path d="M-15 -26 C -24 -30 -26 -42 -18 -44 C -12 -45 -11 -38 -15 -36" stroke={COAT} strokeWidth={6} fill="none" strokeLinecap="round" />
      {leg(-12, 14)}
      {leg(12, -12)}
      <Ellipse cx={0} cy={-18} rx={18} ry={10} fill={COAT} />
      <Path d="M-10 -10 C -4 -7 6 -7 12 -11 C 8 -13 -6 -13 -10 -10 Z" fill={CREAM} />
      {leg(-5, -10)}
      {leg(17, 14)}
      <Ellipse cx={-4.5} cy={-1.2} rx={3.4} ry={1.6} fill={CREAM} />
      <Ellipse cx={17.5} cy={-1.2} rx={3.4} ry={1.6} fill={CREAM} />
      <Path d="M15 -36 L 16 -48 L 23 -39 Z M24 -38 L 29 -48 L 31 -36 Z" fill={COAT} />
      <Path d="M17.5 -38 L 18 -44 L 21.5 -39.5 Z M26 -38 L 28.5 -44 L 29.5 -37.5 Z" fill={EAR} />
      <Ellipse cx={23} cy={-29} rx={11} ry={9.5} fill={COAT} />
      <Path d="M26 -24 C 30 -27 35 -27 38 -25 C 37 -21 31 -19.5 26 -21 Z" fill={CREAM} />
      <Path d="M14 -24 C 17 -20 22 -19 26 -21 C 22 -23 17 -23 14 -24 Z" fill={CREAM} />
      <Ellipse cx={38} cy={-25.2} rx={2} ry={1.5} fill={p.catInk} />
      <Ellipse cx={27.5} cy={-31} rx={1.5} ry={1.8} fill={p.catInk} />
      <Path d="M31 -20 q1.5 3.5 3.5 0" fill={p.red} />
    </G>
  );
}

/** Yuki curled up asleep, head on the paws, lying on y = 0. */
export function YukiAsleep({ p }: { p: GardenColors }) {
  return (
    <G>
      <Path d="M-20 0 C -24 -14 -12 -24 2 -24 C 16 -24 24 -14 20 0 Z" fill={COAT} />
      <Path d="M-19 -6 C -22 -18 -8 -22 -4 -14" stroke={COAT} strokeWidth={7} fill="none" strokeLinecap="round" />
      <Path d="M-18.5 -9 C -20 -15 -12 -18 -8 -14" stroke={CREAM} strokeWidth={2} fill="none" strokeLinecap="round" />
      <Path d="M-19 -4 C -16 -1 -8 0 -2 -1" stroke={CREAM} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Path d="M2 -12 L 4 -22 L 9 -14 Z M12 -12 L 16 -21 L 18 -10 Z" fill={COAT} />
      <Path d="M4.5 -14 L 5 -19 L 7.5 -14.5 Z M13.5 -12.5 L 15.5 -18 L 16.5 -11.5 Z" fill={EAR} />
      <Ellipse cx={10} cy={-7} rx={10} ry={7.5} fill={COAT} />
      <Path d="M6 -3 C 10 -1 16 -1 21 -4 C 21 0 14 1 8 0.5 Z" fill={CREAM} />
      <Ellipse cx={2} cy={-1} rx={6} ry={2.4} fill={CREAM} />
      <Path d="M6 -8 q2 1.6 4 0 M13 -8 q2 1.6 4 0" stroke={p.catInk} strokeWidth={1} fill="none" strokeLinecap="round" />
      <Ellipse cx={20.5} cy={-4.5} rx={1.6} ry={1.2} fill={p.catInk} />
    </G>
  );
}
