import type { ReactElement } from 'react';
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { motifColors as c } from '@/constants/motifColors';

/**
 * The topic drawings of Minna no Nihongo lessons 1-12, on a 100 x 90 field. One hand: chunky flat shapes with a
 * rim in a lighter tint of their own colour, navy for the lines inside, two overlapping things and one small accent.
 */

const round = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** The small four-point glints, the prototype's accent. */
function Glint({ d }: { d: string }) {
  return <Path d={d} fill="none" stroke={c.yuzuBright} strokeWidth={2.5} {...round} />;
}

/** A five-petal cherry blossom of radius 15 at scale 1. */
function Blossom({ x, y, s, turn = 0 }: { x: number; y: number; s: number; turn?: number }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <Path
          key={a}
          d="M0 0C-8-3-11-11-5-15L0-11.5L5-15C11-11 8-3 0 0Z"
          transform={`rotate(${a})`}
          fill={c.pink}
          stroke={c.pinkLight}
          // Keep the rim the same weight as the rest however small the flower.
          strokeWidth={1.8 / s}
          {...round}
        />
      ))}
      <Circle r={3.6} fill={c.yuzu} />
    </G>
  );
}

/** A cherry branch: a light rim with the wood inside it. */
function Branch({ d }: { d: string }) {
  return (
    <>
      <Path d={d} fill="none" stroke={c.woodLight} strokeWidth={7} {...round} />
      <Path d={d} fill="none" stroke={c.wood} strokeWidth={3.5} {...round} />
    </>
  );
}

/** Lesson 1: two name cards and a sprig of cherry. */
function Introductions() {
  return (
    <>
      <G transform="rotate(-15 36 40)">
        <Rect x={8} y={17} width={52} height={36} rx={4} fill={c.blue} stroke={c.blueLight} strokeWidth={3.5} />
        <Path d="M17 28h22" stroke={c.ivory} strokeWidth={3.5} {...round} />
      </G>
      <G transform="rotate(6 49 58)">
        <Rect x={15} y={37} width={67} height={43} rx={4} fill={c.ivory} stroke={c.creamLight} strokeWidth={3.5} />
        <Rect x={22} y={45} width={23} height={27} rx={2} fill={c.teal} />
        <Circle cx={33.5} cy={54} r={6} fill={c.cream} />
        <Path d="M24.5 72c0-14 18-14 18 0z" fill={c.cream} />
        <Path d="M52 51h21" stroke={c.outline} strokeWidth={4} {...round} />
        <Path d="M52 61h21M52 70h12" stroke={c.slate} strokeWidth={3} {...round} />
      </G>
      <Branch d="M95 49Q89 35 75 29T55 15M75 29Q77 19 85 14" />
      <Path d="M89 39q-3 14-14 11q0-11 14-11z" fill={c.tealLight} stroke={c.ivory} strokeWidth={2} {...round} />
      <Blossom x={72} y={29} s={1} turn={12} />
      <Blossom x={87} y={14} s={0.55} turn={40} />
      <Glint d="M7 70v8m-4-4h8" />
    </>
  );
}

/** Lesson 2: a folded umbrella laid across a closed book. */
function ThisAndThat() {
  return (
    <>
      <G transform="rotate(-10 40 45)">
        <Path d="M18 68v17l6-5 6 5V68z" fill={c.yuzu} stroke={c.yuzuLight} strokeWidth={3} {...round} />
        <Rect x={11} y={15} width={52} height={60} rx={5} fill={c.teal} stroke={c.tealLight} strokeWidth={3.5} />
        <Path d="M19 64h44v8H19q-5-4 0-8z" fill={c.ivory} />
        <Path d="M20 17v45" stroke={c.outline} strokeWidth={3} {...round} />
        <Rect x={27} y={24} width={27} height={15} rx={2} fill={c.cream} />
        <Path d="M33 31.5h15" stroke={c.outline} strokeWidth={3} {...round} />
      </G>
      <G transform="translate(62 45) rotate(36)">
        {/* Shaft and crook, then the furled cloth with its scalloped hem over them. */}
        <Path d="M0 16V34a7.5 7.5 0 0 0 15 0v-3" fill="none" stroke={c.yuzuLight} strokeWidth={8.5} {...round} />
        <Path d="M0 16V34a7.5 7.5 0 0 0 15 0v-3" fill="none" stroke={c.yuzu} strokeWidth={4} {...round} />
        <Path d="M0-46v10" stroke={c.yuzuLight} strokeWidth={5} {...round} />
        <Path d="M0-40L13 20Q9 17 6.5 23Q3 19 0 24Q-3 19-6.5 23Q-9 17-13 20Z" fill={c.coral} stroke={c.pinkLight} strokeWidth={3.5} {...round} />
        <Path d="M0-32L-4 17M0-32L5 17" fill="none" stroke={c.outline} strokeWidth={2.2} {...round} />
        <Path d="M-8.5 2Q0 6 8.5 2" fill="none" stroke={c.ivory} strokeWidth={4.5} {...round} />
        <Circle cy={4} r={2.2} fill={c.outline} />
      </G>
      <Glint d="M89 40v10m-5-5h10M6 80v6m-3-3h6" />
    </>
  );
}

/** Lesson 3: a little station with its clock gable, and a signpost. */
function Places() {
  return (
    <>
      <Rect x={9} y={43} width={55} height={34} rx={2} fill={c.cream} stroke={c.creamLight} strokeWidth={3.5} />
      <Path d="M4 45l8-14h49l8 14z" fill={c.coral} stroke={c.coralLight} strokeWidth={3.5} {...round} />
      <Path d="M19 41V27l17-16 17 16v14z" fill={c.ivory} stroke={c.coralLight} strokeWidth={4} {...round} />
      <Circle cx={36} cy={29} r={8.5} fill={c.white} stroke={c.outline} strokeWidth={3} />
      <Path d="M36 24.5V29l3.5 2.5" fill="none" stroke={c.outline} strokeWidth={2.5} {...round} />
      <Path d="M29 77V63q0-7 7-7t7 7v14z" fill={c.teal} stroke={c.outline} strokeWidth={2.5} {...round} />
      <Rect x={14} y={54} width={10} height={11} rx={1.5} fill={c.blue} stroke={c.outline} strokeWidth={2.5} />
      <Rect x={48} y={54} width={10} height={11} rx={1.5} fill={c.blue} stroke={c.outline} strokeWidth={2.5} />
      <G transform="rotate(4 78 58)">
        <Path d="M76 31v49" stroke={c.blueLight} strokeWidth={8} {...round} />
        <Path d="M76 31v49" stroke={c.slate} strokeWidth={3} {...round} />
        <Path d="M64 35h23l8 7.5-8 7.5H64z" fill={c.yuzu} stroke={c.yuzuLight} strokeWidth={3.5} {...round} />
        <Path d="M90 55H67l-8 7.5 8 7.500h23z" fill={c.tealLight} stroke={c.ivory} strokeWidth={3} {...round} />
        <Path d="M70 42.500h14M70 62.500h14" stroke={c.outline} strokeWidth={3} {...round} />
      </G>
      <Path d="M5 80h88" stroke={c.slate} strokeWidth={3.5} {...round} />
      <Glint d="M80 11v10m-5-5h10" />
    </>
  );
}

/** Lesson 4: sun, crescent moon and a wristwatch. */
function TellingTime() {
  return (
    <>
      <Path d="M27 6v4M9 13l3 3M4 31h4M45 13l-3 3M9 49l3-3" stroke={c.yuzuBright} strokeWidth={3.5} {...round} />
      <Circle cx={27} cy={31} r={17} fill={c.yuzu} stroke={c.yuzuLight} strokeWidth={3.5} />
      <Path d="M43 27C55 41 49 64 30 67C21 68 13 64 9 57C28 60 43 47 43 27Z" fill={c.blueLight} stroke={c.ivory} strokeWidth={3.5} {...round} />
      <G transform="translate(66 49) rotate(22)">
        <Path d="M-11-18l2-18q9-3 18 0l2 18zM-11 18l2 18q9 3 18 0l2-18z" fill={c.coral} stroke={c.coralLight} strokeWidth={3.5} {...round} />
        <Path d="M-3 28h6M-3 34h6" stroke={c.outline} strokeWidth={2.5} {...round} />
        <Path d="M24-4v8" stroke={c.yuzuLight} strokeWidth={5} {...round} />
        <Circle r={23} fill={c.teal} stroke={c.tealLight} strokeWidth={3.5} />
        <Circle r={17} fill={c.ivory} stroke={c.outline} strokeWidth={2} />
        <Path d="M0-13v2M13 0h-2M0 13v-2M-13 0h2M-8 2L0 0V-9" fill="none" stroke={c.outline} strokeWidth={3} {...round} />
        <Circle r={2.8} fill={c.coral} />
      </G>
      <Glint d="M12 72v8m-4-4h8" />
    </>
  );
}

/** Lesson 5: a bullet train's nose running out from behind a punched ticket. */
function GoingPlaces() {
  return (
    <>
      <Path d="M4 76h92" stroke={c.slate} strokeWidth={3.5} {...round} />
      <Path d="M17 27H42C62 27 73 48 91 56Q99 60 96 65Q94 69 86 69H17Z" fill={c.white} stroke={c.blueLight} strokeWidth={3.5} {...round} />
      <Path d="M19 55H76Q88 56 95 62Q94 66 89 67H19z" fill={c.blue} />
      <Path d="M52 34Q63 37 70 47Q60 47 52 41Z" fill={c.outline} stroke={c.outline} strokeWidth={2.5} {...round} />
      {[22, 36].map((x) => (
        <Rect key={x} x={x} y={35} width={9} height={8} rx={2} fill={c.blueLight} stroke={c.outline} strokeWidth={2} />
      ))}
      <Ellipse cx={87} cy={59} rx={3.5} ry={2} transform="rotate(27 87 59)" fill={c.yuzu} />
      <G transform="rotate(-14 27 63)">
        <Path d="M6 48H49v9a6 6 0 0 0 0 12v10H6V69a6 6 0 0 0 0-12z" fill={c.yuzu} stroke={c.yuzuLight} strokeWidth={3.5} {...round} />
        <Path d="M15 58h18" stroke={c.outline} strokeWidth={3.5} {...round} />
        <Path d="M15 68h11" stroke={c.outline} strokeWidth={2.5} {...round} />
        <Circle cx={37} cy={69} r={4.5} fill={c.outline} stroke={c.ivory} strokeWidth={2.5} />
      </G>
      <Glint d="M5 22h9M3 33h9M83 25v10m-5-5h10" />
    </>
  );
}

/** Lesson 6: a rice ball and a cup of tea. */
function DailyLife() {
  return (
    <>
      <G transform="rotate(-9 34 47)">
        <Path d="M24 20Q34 9 44 20L63 54Q70 74 51 74H17Q-2 74 5 54Z" fill={c.white} stroke={c.creamLight} strokeWidth={4} {...round} />
        <Path d="M19 50h27v23H19z" fill={c.outline} stroke={c.teal} strokeWidth={3} {...round} />
        <Path d="M24 31l2 1M38 27l2 1M33 40l2 1M47 40l2 1M13 58l2 1M55 61l-2 1" stroke={c.slate} strokeWidth={2.5} {...round} />
      </G>
      <G transform="rotate(5 74 62)">
        <Path d="M55 48H93L89 76q-1 6-8 6H67q-7 0-8-6Z" fill={c.teal} stroke={c.tealLight} strokeWidth={3.5} {...round} />
        <Ellipse cx={74} cy={48} rx={19} ry={5.5} fill={c.yuzu} stroke={c.tealLight} strokeWidth={3.5} />
        <Path d="M58 65q8 5 16 0t16 0" fill="none" stroke={c.ivory} strokeWidth={3.5} {...round} />
      </G>
      <Path d="M68 37q-7-6 0-12t0-12M81 36q-6-5 0-10t0-9" fill="none" stroke={c.blueLight} strokeWidth={3.5} {...round} />
      <Glint d="M9 13v8m-4-4h8" />
    </>
  );
}

/** Lesson 7: a present tied up in a furoshiki, with its tag. */
function GivingAndReceiving() {
  return (
    <>
      <Path d="M45 34C31 37 18 31 14 14C30 13 43 20 47 32ZM51 33C55 19 68 10 84 13C81 30 68 38 53 36Z" fill={c.coral} stroke={c.pinkLight} strokeWidth={3.5} {...round} />
      <Path d="M22 41Q48 27 74 41Q85 53 80 73Q77 81 66 81H28Q17 81 15 71Q11 52 22 41Z" fill={c.coral} stroke={c.pinkLight} strokeWidth={3.5} {...round} />
      <Path d="M44 37Q26 52 22 79M53 37Q66 50 72 61" fill="none" stroke={c.outline} strokeWidth={3} {...round} />
      <Path d="M36 61v.1M50 55v.1M44 72v.1M59 69v.1M27 75v.1M60 47v.1M33 46v.1" stroke={c.cream} strokeWidth={5.5} {...round} />
      <Ellipse cx={48} cy={35} rx={10} ry={8} fill={c.coralLight} stroke={c.pinkLight} strokeWidth={3.5} />
      <Path d="M55 37q14 4 19 16" fill="none" stroke={c.ivory} strokeWidth={2.5} {...round} />
      <G transform="rotate(-20 79 65)">
        <Path d="M71 57l8-7 8 7v24H71z" fill={c.yuzu} stroke={c.yuzuLight} strokeWidth={3.5} {...round} />
        <Circle cx={79} cy={58} r={2.8} fill={c.outline} />
        <Path d="M76 68h6M76 74h6" stroke={c.outline} strokeWidth={2.5} {...round} />
      </G>
      <Glint d="M90 30v10m-5-5h10M7 40v6m-3-3h6" />
    </>
  );
}

/** Lesson 8: Mount Fuji under a round sun, a cherry branch in front. */
function Descriptions() {
  return (
    <>
      <Circle cx={19} cy={23} r={13} fill={c.coral} stroke={c.coralLight} strokeWidth={3.5} />
      <Path d="M5 77Q27 60 41 25Q43 21 47 21H59Q63 21 65 25Q78 57 95 77Z" fill={c.blue} stroke={c.blueLight} strokeWidth={3.5} {...round} />
      <Path d="M41 25Q43 21 47 21H59Q63 21 65 25L72 41L65 37L60 46L53 38L46 47L41 38L33 41Z" fill={c.white} stroke={c.white} strokeWidth={2} {...round} />
      {/* The branch reaches in from the right, in front of the slope. */}
      <Branch d="M97 45Q85 62 66 66T40 80M70 65Q65 61 65 56" />
      <Path d="M80 64q13-2 13 11q-12 2-13-11z" fill={c.tealLight} stroke={c.ivory} strokeWidth={2} {...round} />
      <Blossom x={68} y={68} s={0.85} turn={-10} />
      <Blossom x={41} y={77} s={0.65} turn={25} />
      <Blossom x={65} y={54} s={0.45} />
      <Glint d="M85 17v10m-5-5h10" />
    </>
  );
}

/** Lesson 9: a half-open folding fan and a baseball. */
function LikesAndReasons() {
  return (
    <>
      <G transform="translate(45 72) rotate(-14) scale(0.84)">
        <Path d="M0 0L-36-12M0 0L-22-31M0 0V-38M0 0L22-31M0 0L36-12" stroke={c.yuzuLight} strokeWidth={4.5} {...round} />
        {/* Pleated paper: the outer edge zigzags from fold to fold. */}
        <Path
          d="M-48-16L-45-32L-32-40L-23-53L-8-53L4-60L16-51L31-50L36-37L47-30L22-14Q12-26-2-26Q-17-25-24-9Z"
          fill={c.teal}
          stroke={c.tealLight}
          strokeWidth={4}
          {...round}
        />
        <Path d="M-37-13Q-30-38-3-42Q22-43 36-23" fill="none" stroke={c.ivory} strokeWidth={8} />
        <Path d="M-24-9L-45-32M-15-22L-23-53M-2-26L4-60M11-23L31-50M22-14L47-30" stroke={c.outline} strokeWidth={2.4} {...round} />
        <Path d="M0 0l-3 9M0 0l4 8" stroke={c.yuzu} strokeWidth={4.5} {...round} />
        <Circle r={4.5} fill={c.yuzu} stroke={c.yuzuLight} strokeWidth={2} />
      </G>
      <G transform="rotate(-16 72 63)">
        <Circle cx={72} cy={63} r={20} fill={c.white} stroke={c.creamLight} strokeWidth={3.5} />
        <Path d="M60 49Q71 63 60 77M84 49Q73 63 84 77" fill="none" stroke={c.coral} strokeWidth={2} {...round} />
        <Path
          d="M61 54l5-2M64.5 60l5.5-1M64.5 67l5.5.5M61.5 73l5 2M83 54l-5-2M79.5 60l-5.5-1M79.5 67l-5.5.5M82.5 73l-5 2"
          stroke={c.coral}
          strokeWidth={2.5}
          {...round}
        />
      </G>
      <Glint d="M87 24v10m-5-5h10M11 76v6m-3-3h6" />
    </>
  );
}

/** Lesson 10: a two-level open shelf, a vase on it, a book in it and a ball under it. */
function WhereThingsAre() {
  return (
    <>
      <Path d="M17 34v47M79 34v47" stroke={c.yuzuLight} strokeWidth={10} {...round} />
      <Path d="M17 34v47M79 34v47" stroke={c.yuzu} strokeWidth={5} {...round} />
      <G transform="rotate(-4 36 50)">
        <Rect x={26} y={41} width={10} height={20} rx={1.5} fill={c.teal} stroke={c.tealLight} strokeWidth={3} />
        <Rect x={39} y={45} width={9} height={16} rx={1.5} fill={c.coral} stroke={c.coralLight} strokeWidth={3} />
      </G>
      <Rect x={53} y={45} width={10} height={18} rx={1.5} transform="rotate(-21 58 54)" fill={c.blue} stroke={c.blueLight} strokeWidth={3} />
      <Rect x={9} y={31} width={78} height={8} rx={3} fill={c.yuzu} stroke={c.yuzuLight} strokeWidth={3.5} />
      <Rect x={12} y={61} width={72} height={7} rx={3} fill={c.yuzu} stroke={c.yuzuLight} strokeWidth={3.5} />
      <Path d="M41 16Q50 14 53 7" fill="none" stroke={c.tealLight} strokeWidth={3} {...round} />
      <Path d="M35 9h16l-4 4v4q12 3 11 9q-2 6-10 5H38q-8 1-10-5q-1-6 11-9v-4z" fill={c.blue} stroke={c.blueLight} strokeWidth={3} {...round} />
      <Path d="M32 24q11 4 22 0" fill="none" stroke={c.ivory} strokeWidth={3} {...round} />
      <Blossom x={55} y={8} s={0.5} turn={20} />
      <Circle cx={61} cy={77} r={9} fill={c.coral} stroke={c.pinkLight} strokeWidth={3} />
      <Path d="M53 75q9 6 17-1" fill="none" stroke={c.ivory} strokeWidth={3} {...round} />
      <Glint d="M80 11v10m-5-5h10M6 50v6m-3-3h6" />
    </>
  );
}

/** Lesson 11: the approved drawing from the prototype, a stamp and an alarm clock. */
function CountingAndTime() {
  return (
    <>
      <G transform="rotate(-16 50 50)">
        <Rect x={4} y={12} width={46} height={58} fill={c.coralLight} stroke={c.creamLight} strokeWidth={4} strokeDasharray="2.1 3.1" />
        <Path d="M10 19h34v44H10z" fill={c.cream} />
        <Circle cx={23} cy={33} r={8} fill={c.coral} />
        <Path d="M10 53l20-22 14 14v18H10z" fill={c.blue} />
        <Path d="M22 40l8-9 10 10-9-3-3 3-3-2z" fill={c.white} />
        <Path d="M10 49q22 13 34 3v11H10" fill={c.teal} />
      </G>
      <G transform="translate(59 50) rotate(9)">
        <Path d="M-21 29l8-11M17 29l-7-11M0-29v-7m-6 0H6" fill="none" stroke={c.slate} strokeWidth={3.5} {...round} />
        <Path d="M-30-14q-7-22 16-18zM12-32q22-4 18 18z" fill={c.tealLight} stroke={c.tealLight} strokeWidth={3.5} {...round} />
        <Circle r={28} fill={c.yuzu} stroke={c.yuzuLight} strokeWidth={3.5} />
        <Circle r={23} fill={c.ivory} stroke={c.outline} strokeWidth={2} />
        <Path d="M0-16v2M16 0h-2M0 16v-2M-16 0h2M-10-6L0 0l6-12" fill="none" stroke={c.outline} strokeWidth={3.5} {...round} />
        <Circle r={3} fill={c.coral} />
      </G>
      <Glint d="M86 10v10m-5-5h10M4 23v6m-3-3h6" />
    </>
  );
}

/** Lesson 12: a large cherry blossom beside a small maple leaf. */
function Comparisons() {
  return (
    <>
      <G transform="translate(73 61) rotate(24)">
        <Path d="M0 8q1 10-4 17" fill="none" stroke={c.yuzuLight} strokeWidth={4} {...round} />
        <Path
          d="M0-24L5-12L13-18L11-6L24-8L17 1L22 6L9 7L11 14L0 9L-11 14L-9 7L-22 6L-17 1L-24-8L-11-6L-13-18L-5-12Z"
          fill={c.coral}
          stroke={c.coralLight}
          strokeWidth={3.5}
          {...round}
        />
        <Path d="M0 8V-12M0 3l-12-5M0 3l12-5" fill="none" stroke={c.outline} strokeWidth={2.5} {...round} />
      </G>
      <G transform="translate(36 40) rotate(-14) scale(0.95)">
        {[0, 72, 144, 216, 288].map((a) => (
          <Path
            key={a}
            d="M0 0C-17-6-24-23-11-33L0-25L11-33C24-23 17-6 0 0Z"
            transform={`rotate(${a})`}
            fill={c.pink}
            stroke={c.pinkLight}
            strokeWidth={3.5}
            {...round}
          />
        ))}
        {[36, 108, 180, 252, 324].map((a) => (
          <Path key={a} d="M0-6v-8" transform={`rotate(${a})`} stroke={c.coral} strokeWidth={2.5} {...round} />
        ))}
        <Circle r={6.5} fill={c.yuzu} stroke={c.yuzuLight} strokeWidth={2.5} />
      </G>
      <Glint d="M82 12v10m-5-5h10M10 76v6m-3-3h6" />
    </>
  );
}

export const motifs: Readonly<Record<number, () => ReactElement>> = {
  1: Introductions,
  2: ThisAndThat,
  3: Places,
  4: TellingTime,
  5: GoingPlaces,
  6: DailyLife,
  7: GivingAndReceiving,
  8: Descriptions,
  9: LikesAndReasons,
  10: WhereThingsAre,
  11: CountingAndTime,
  12: Comparisons,
};
