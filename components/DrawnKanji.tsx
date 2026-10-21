import Svg, { Line } from 'react-native-svg';

import { ReferenceLayer, StrokeAnimationLayer, useStrokePlayer } from '@/components/canvas/StrokePlayer';
import { useReducedMotion } from '@/components/Motion';
import { useTheme } from '@/hooks/useTheme';

/** KanjiVG paths are authored in a 109x109 box. */
const VIEWBOX = 109;
const HALF = VIEWBOX / 2;

interface DrawnKanjiProps {
  strokePaths: string[];
  size: number;
  /** The dashed 2x2 practice grid behind the kanji. */
  showGrid?: boolean;
}

/**
 * A kanji that writes itself stroke by stroke over its faint outline when shown. Give it a new `key`
 * to replay. With Reduce Motion on it is simply drawn.
 */
export function DrawnKanji({ strokePaths, size, showGrid = false }: DrawnKanjiProps) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const player = useStrokePlayer(strokePaths, { autoPlay: true, speed: 2 });
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}>
      {showGrid ? (
        <>
          <Line x1={HALF} y1={0} x2={HALF} y2={VIEWBOX} stroke={colors.gridLine} strokeWidth={0.75} strokeDasharray="3 3" />
          <Line x1={0} y1={HALF} x2={VIEWBOX} y2={HALF} stroke={colors.gridLine} strokeWidth={0.75} strokeDasharray="3 3" />
        </>
      ) : null}
      <ReferenceLayer strokePaths={strokePaths} color={colors.border} />
      {reduced ? (
        <ReferenceLayer strokePaths={strokePaths} color={colors.text} />
      ) : player.fractions ? (
        <StrokeAnimationLayer strokePaths={strokePaths} fractions={player.fractions} color={colors.text} />
      ) : null}
    </Svg>
  );
}
