import { useMemo } from 'react';

import { gridObstacles, placeStrokeLabels, type Point } from '@/utils/strokeLabels';

import { StrokeAnimationLayer, type StrokePlayer } from '../ink/strokes';

const VIEWBOX = 109;
const HALF = VIEWBOX / 2;
/** Stroke numbers in viewBox units, as KanjiApp's. */
const LABEL_SIZE = 8;

/**
 * A kanji drawn from its ordered KanjiVG strokes with each stroke's number placed beside its start, as KanjiApp's
 * KanjiGlyph (the placement is shared, utils/strokeLabels.ts). With a player, the stroke order draws itself over it.
 */
export function KanjiGlyph({
  strokePaths,
  strokeStarts,
  size,
  player,
}: {
  strokePaths: string[];
  strokeStarts: (Point | null)[];
  size: number;
  player?: StrokePlayer;
}) {
  const labels = useMemo(
    () => placeStrokeLabels(strokePaths, strokeStarts, { box: VIEWBOX, obstacles: gridObstacles(VIEWBOX) }),
    [strokePaths, strokeStarts],
  );
  const playing = player?.fractions ?? null;
  return (
    <svg className="glyph" width={size} height={size} viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`} role="img" aria-label="Stroke order">
      <g className="grid-lines">
        <line x1={HALF} y1={0} x2={HALF} y2={VIEWBOX} />
        <line x1={0} y1={HALF} x2={VIEWBOX} y2={HALF} />
      </g>
      <g className={playing ? 'glyph-strokes faint' : 'glyph-strokes'}>
        {strokePaths.map((d, index) => (
          <path key={index} d={d} />
        ))}
      </g>
      {playing && <StrokeAnimationLayer strokePaths={strokePaths} fractions={playing} />}
      <g className="glyph-labels">
        {labels.map((point, index) =>
          point ? (
            // SVG text sits on its baseline; shifted down so the digits centre on the point.
            <text key={index} x={point[0]} y={point[1] + LABEL_SIZE * 0.35} fontSize={LABEL_SIZE}>
              {index + 1}
            </text>
          ) : null,
        )}
      </g>
    </svg>
  );
}
