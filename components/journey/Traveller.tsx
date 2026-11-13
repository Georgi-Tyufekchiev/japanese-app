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

/** Yuki trotting alongside: curled tail, rounded ears, cream muzzle, eyebrow dots and socks, as a Shiba. */
export function YukiTrotting({ p }: { p: GardenColors }) {
  // The legs' tops sit well inside the body, so a tilted leg never shows a gap.
  const leg = (x: number, angle: number) => (
    <G transform={`rotate(${angle} ${x} -4)`}>
      <Rect x={x - 3.2} y={-17} width={6.4} height={17} rx={3.2} fill={COAT} />
      <Ellipse cx={x} cy={-1.7} rx={3.3} ry={1.9} fill={CREAM} />
    </G>
  );
  return (
    <G>
      <Path
        d="M-14 -24 C -22 -24 -27 -34 -22 -41 C -17 -47 -8 -44 -10 -37 C -11 -33 -16 -33 -16 -37"
        stroke={COAT}
        strokeWidth={7}
        fill="none"
        strokeLinecap="round"
      />
      <Path d="M-21 -36 C -22 -41 -18 -44 -14 -42" stroke={CREAM} strokeWidth={2.2} fill="none" strokeLinecap="round" />
      {leg(-11, 8)}
      {leg(10, -8)}
      <Ellipse cx={0} cy={-18} rx={17} ry={9.5} fill={COAT} />
      <Path d="M-9 -10.5 C -3 -8.5 6 -9 12 -11.5 C 10 -14 -5 -13.5 -9 -10.5 Z" fill={CREAM} />
      {leg(-5, -6)}
      {leg(15, 10)}
      <Path d="M12 -34 C 12 -40 14 -44 17 -45 C 19 -42 20 -38 19 -35 Z M22 -36 C 23 -42 26 -45 29 -45 C 30 -41 29 -37 27 -34 Z" fill={COAT} />
      <Path
        d="M14.5 -36 C 14.8 -39.5 16 -42 17 -42.5 C 18 -40 18.3 -37.5 17.8 -36 Z M23.8 -36.5 C 24.5 -40 26.5 -42.5 28 -42.5 C 28.2 -40 27.5 -37.5 26.2 -35.8 Z"
        fill={EAR}
      />
      <Path d="M8 -24 C 10 -20 16 -19 20 -21 L 18 -30 Z" fill={COAT} />
      <Path
        d="M11 -30 C 11 -37 16 -39 22 -39 C 28 -39 31 -35 31 -31 L 36.5 -29 C 38.5 -28.2 38.5 -24.3 36.5 -23.2 C 32 -20.5 26 -19 19 -21 C 14 -22.5 11 -25.5 11 -30 Z"
        fill={COAT}
      />
      <Path
        d="M24 -27 C 28 -28.6 33 -29.2 37 -28 C 38.6 -26.4 38.2 -24 36.2 -23.2 C 32 -20.8 27 -20 22 -21.5 C 18 -22.7 15 -24.5 14 -26.5 C 17 -25.5 21 -25.5 24 -27 Z"
        fill={CREAM}
      />
      <Ellipse cx={25.2} cy={-34.6} rx={1.5} ry={1} fill={CREAM} />
      <Ellipse cx={37.6} cy={-26.4} rx={2} ry={1.5} fill={p.catInk} />
      <Ellipse cx={24.5} cy={-31} rx={1.5} ry={1.8} fill={p.catInk} />
      <Path d="M31 -21.2 q1.6 3.4 3.4 0" fill={p.red} />
    </G>
  );
}

/** Yuki asleep: a loaf with the curled tail over the back, the head in front resting on the paws, facing us. */
export function YukiAsleep({ p }: { p: GardenColors }) {
  return (
    <G>
      <Path d="M-24 0 C -27 -12 -18 -20 -4 -20 C 8 -20 14 -14 14 0 Z" fill={COAT} />
      <Path d="M-22 -10 C -26 -18 -16 -24 -10 -18 C -6 -14 -11 -9 -15 -12" stroke={COAT} strokeWidth={6.5} fill="none" strokeLinecap="round" />
      <Path d="M-21 -13 C -22 -18 -16 -21 -12.5 -18.5" stroke={CREAM} strokeWidth={2} fill="none" strokeLinecap="round" />
      <Path d="M-20 -2.5 C -12 0 -2 0 6 -2" stroke={CREAM} strokeWidth={2.4} fill="none" strokeLinecap="round" opacity={0.9} />
      <Ellipse cx={11} cy={-1.6} rx={6} ry={2.4} fill={COAT} />
      <Ellipse cx={22} cy={-1.6} rx={6} ry={2.4} fill={COAT} />
      <Ellipse cx={14.5} cy={-1.4} rx={3} ry={1.7} fill={CREAM} />
      <Ellipse cx={25.5} cy={-1.4} rx={3} ry={1.7} fill={CREAM} />
      <Path d="M8.5 -16 C 8 -21 10 -25 13 -26 C 15 -23 15.5 -20 15 -17 Z M23.5 -17 C 23 -20 23.5 -23 25.5 -26 C 28.5 -25 30 -21 29.5 -16 Z" fill={COAT} />
      <Path
        d="M10.3 -17.5 C 10.2 -20.5 11.3 -22.8 12.7 -23.5 C 13.6 -21.5 13.8 -19.6 13.5 -17.8 Z M24.7 -18 C 24.6 -20 25 -22 26 -23.5 C 27.6 -22.5 28.2 -20.3 28.1 -17.8 Z"
        fill={EAR}
      />
      <Ellipse cx={19} cy={-10} rx={11.5} ry={9} fill={COAT} />
      <Path
        d="M10 -7 C 13 -9.5 16.5 -9.5 19 -7.6 C 21.5 -9.5 25 -9.5 28 -7 C 27 -2.6 23 -1.2 19 -1.2 C 15 -1.2 11 -2.6 10 -7 Z"
        fill={CREAM}
      />
      <Ellipse cx={14.6} cy={-14.5} rx={1.3} ry={0.8} fill={CREAM} />
      <Ellipse cx={23.4} cy={-14.5} rx={1.3} ry={0.8} fill={CREAM} />
      <Path d="M12.6 -11.6 q2 1.6 4 0 M21.4 -11.6 q2 1.6 4 0" stroke={p.catInk} strokeWidth={1} fill="none" strokeLinecap="round" />
      <Ellipse cx={19} cy={-6.8} rx={1.8} ry={1.3} fill={p.catInk} />
    </G>
  );
}
