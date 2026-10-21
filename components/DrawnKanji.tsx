import Svg from 'react-native-svg';

import { ReferenceLayer, StrokeAnimationLayer, useStrokePlayer } from '@/components/canvas/StrokePlayer';
import { useReducedMotion } from '@/components/Motion';
import { useTheme } from '@/hooks/useTheme';

/** KanjiVG paths are authored in a 109x109 box. */
const VIEWBOX = 109;

/**
 * A kanji that writes itself stroke by stroke over its faint outline when shown. Give it a new `key`
 * to replay. With Reduce Motion on it is simply drawn.
 */
export function DrawnKanji({ strokePaths, size }: { strokePaths: string[]; size: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const player = useStrokePlayer(strokePaths, { autoPlay: true, speed: 2 });
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}>
      <ReferenceLayer strokePaths={strokePaths} color={colors.border} />
      {reduced ? (
        <ReferenceLayer strokePaths={strokePaths} color={colors.text} />
      ) : player.fractions ? (
        <StrokeAnimationLayer strokePaths={strokePaths} fractions={player.fractions} color={colors.text} />
      ) : null}
    </Svg>
  );
}
