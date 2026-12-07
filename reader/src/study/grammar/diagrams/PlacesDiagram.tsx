import { placeRows, type PlaceMark } from '@/utils/diagrams/places';
import { stripRuby } from '@/utils/ruby';

import { speakJapanese } from '../../../speech';
import { RubyText } from '../../../ui/RubyText';
import './places.css';
import type { DiagramProps } from './types';

const WIDTH = 56;
const HEIGHT = 24;
const MID = HEIGHT / 2;
const END = WIDTH - 6;

/** How the particle sits against its place: a dot, an area, an arrow to the dot, an arrow, a line with two ends. */
function Mark({ mark }: { mark: PlaceMark }) {
  return (
    <svg className={`places-mark places-mark-${mark}`} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width={WIDTH} height={HEIGHT} aria-hidden="true">
      {mark === 'dot' && <circle className="places-fill" cx={WIDTH / 2} cy={MID} r={5} />}
      {mark === 'area' && <rect className="places-area" x={4} y={3} width={WIDTH - 8} height={HEIGHT - 6} rx={6} />}
      {mark === 'arrive' && (
        <>
          <line x1={4} y1={MID} x2={END - 9} y2={MID} />
          <polyline points={`${END - 15},${MID - 5} ${END - 9},${MID} ${END - 15},${MID + 5}`} />
          <circle className="places-fill" cx={END - 1} cy={MID} r={5} />
        </>
      )}
      {mark === 'towards' && (
        <>
          <line x1={4} y1={MID} x2={END} y2={MID} />
          <polyline points={`${END - 6},${MID - 5} ${END},${MID} ${END - 6},${MID + 5}`} />
        </>
      )}
      {mark === 'line' && (
        <>
          <line x1={8} y1={MID} x2={WIDTH - 8} y2={MID} />
          <circle className="places-fill" cx={7} cy={MID} r={4} />
          <circle className="places-fill" cx={WIDTH - 7} cy={MID} r={4} />
        </>
      )}
    </svg>
  );
}

/**
 * The places diagram (utils/diagrams/places.ts) in Onigi Reader, as KanjiApp's: each particle of place and motion, its
 * mark and a place with it. `highlight` marks its pattern's rows and quiets the rest; with none (the Particles page)
 * every mark is indigo. A click says the particle as it is read.
 */
export function PlacesDiagram({ id, highlight }: DiagramProps) {
  return (
    <div className="places-diagram">
      {placeRows(id).map((row) => {
        const marked = highlight !== undefined && row.patternId === highlight;
        const quiet = highlight !== undefined && !marked;
        return (
          <button
            key={row.label}
            className={`places-row${marked ? ' places-row-marked' : ''}${quiet ? ' places-row-quiet' : ''}`}
            onClick={() => void speakJapanese(row.spoken)}
            aria-label={`${row.particle}, ${row.label}: ${stripRuby(row.phrase)}`}
          >
            <span className="places-particle">
              <span lang="ja">{row.particle}</span>
              <span className="muted">{row.label}</span>
            </span>
            <Mark mark={row.mark} />
            <span className="places-chip" lang="ja">
              <RubyText text={row.phrase} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
