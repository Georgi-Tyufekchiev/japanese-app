import { useMemo } from 'react';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { gridObstacles, placeStrokeLabels } from '@/utils/strokeLabels';

/** KanjiVG paths are authored in a 109x109 box. */
const VIEWBOX = 109;
const HALF = VIEWBOX / 2;
const LABEL_SIZE = 8;

interface KanjiGlyphProps {
  strokePaths: string[];
  size: number;
  /** Draw the traditional dashed 2x2 practice grid behind the glyph. */
  showGrid?: boolean;
  /** Label each stroke with its order number, placed in clear space beside the stroke's start point. */
  strokeStarts?: ([number, number] | null)[];
  color?: string;
}

/** Static rendering of a kanji from its ordered KanjiVG stroke paths. */
export function KanjiGlyph({ strokePaths, size, showGrid = true, strokeStarts, color }: KanjiGlyphProps) {
  const { colors } = useTheme();
  const labels = useMemo(
    () =>
      strokeStarts
        ? placeStrokeLabels(strokePaths, strokeStarts, {
            box: VIEWBOX,
            obstacles: showGrid ? gridObstacles(VIEWBOX) : [],
          })
        : null,
    [strokePaths, strokeStarts, showGrid],
  );
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}>
      {showGrid ? (
        <>
          <Line
            x1={HALF}
            y1={0}
            x2={HALF}
            y2={VIEWBOX}
            stroke={colors.gridLine}
            strokeWidth={0.75}
            strokeDasharray="3 3"
          />
          <Line
            x1={0}
            y1={HALF}
            x2={VIEWBOX}
            y2={HALF}
            stroke={colors.gridLine}
            strokeWidth={0.75}
            strokeDasharray="3 3"
          />
        </>
      ) : null}
      {strokePaths.map((d, index) => (
        <Path
          key={index}
          d={d}
          stroke={color ?? colors.text}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
      {labels?.map((point, index) =>
        point ? (
          <SvgText
            key={`n${index}`}
            x={point[0]}
            // SVG text is positioned by its baseline; shift down so the digits centre on the point.
            y={point[1] + LABEL_SIZE * 0.35}
            fontSize={LABEL_SIZE}
            fontWeight="600"
            fontFamily={Fonts.latin}
            fill={colors.indigo}
            textAnchor="middle"
          >
            {index + 1}
          </SvgText>
        ) : null,
      )}
    </Svg>
  );
}
