import Svg, { Line, Path } from 'react-native-svg';

import { useTheme } from '@/hooks/useTheme';

/** KanjiVG paths are authored in a 109x109 box. */
const VIEWBOX = 109;
const HALF = VIEWBOX / 2;

interface KanjiGlyphProps {
  strokePaths: string[];
  size: number;
  /** Draw the traditional dashed 2x2 practice grid behind the glyph. */
  showGrid?: boolean;
}

/** Static rendering of a kanji from its ordered KanjiVG stroke paths. */
export function KanjiGlyph({ strokePaths, size, showGrid = true }: KanjiGlyphProps) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}>
      {showGrid ? (
        <>
          <Line x1={HALF} y1={0} x2={HALF} y2={VIEWBOX} stroke={colors.gridLine} strokeWidth={0.75} strokeDasharray="3 3" />
          <Line x1={0} y1={HALF} x2={VIEWBOX} y2={HALF} stroke={colors.gridLine} strokeWidth={0.75} strokeDasharray="3 3" />
        </>
      ) : null}
      {strokePaths.map((d, index) => (
        <Path
          key={index}
          d={d}
          stroke={colors.text}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
    </Svg>
  );
}
