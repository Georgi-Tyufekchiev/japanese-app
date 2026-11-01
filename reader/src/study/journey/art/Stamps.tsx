import { TOKAIDO } from '@/utils/tokaido';

import { TamaFigure } from '../../garden/art/Tama';
import { STATION_POINTS } from '../route';
import { stampLook, type TamaOnRoute } from '../stamps';

/** A station reached: a red hanko with its kanji knocked out, tilted and inked a little differently each time. */
export function Hanko({ station, selected }: { station: number; selected: boolean }) {
  const p = STATION_POINTS[station];
  const look = stampLook(station);
  const half = 12.5 * look.size * (selected ? 1.12 : 1);
  return (
    <g className="journey-hanko" transform={`translate(${p.x},${p.y}) rotate(${look.tilt.toFixed(1)})`} opacity={look.ink} pointerEvents="none">
      <rect x={-half} y={-half} width={half * 2} height={half * 2} rx={3.2} style={{ fill: 'var(--g-red)' }} />
      <rect x={-half + 2} y={-half + 2} width={half * 2 - 4} height={half * 2 - 4} rx={2} style={{ fill: 'none', stroke: '#FBF3E6', strokeWidth: 0.8, opacity: 0.55 }} />
      <text y={6.2} textAnchor="middle" lang="ja" style={{ fill: '#FBF3E6', fontSize: 17, fontFamily: 'var(--font-kanji)', fontWeight: 700 }}>
        {TOKAIDO[station].kanji}
      </text>
    </g>
  );
}

/** A station not reached yet: a faint ring on the paper. */
export function Ring({ station }: { station: number }) {
  const p = STATION_POINTS[station];
  return <circle cx={p.x} cy={p.y} r={6.5} className="journey-ring" pointerEvents="none" />;
}

/** The small amber ✦ that marks a gift Tama brought home from this station. */
export function GiftMark({ station }: { station: number }) {
  const p = STATION_POINTS[station];
  return (
    <text x={p.x + 14} y={p.y - 12} textAnchor="middle" className="journey-gift" pointerEvents="none">
      ✦
    </text>
  );
}

/** The indigo 土産 tag: new things for the stall arrive at this station (never the names, those stay in the shop). */
export function StallTag({ station, count, reached }: { station: number; count: number; reached: boolean }) {
  const p = STATION_POINTS[station];
  const width = count > 1 ? 40 : 30;
  return (
    <g transform={`translate(${p.x + 24},${p.y + 25})`} opacity={reached ? 1 : 0.5} pointerEvents="none">
      <rect x={-width / 2} y={-8} width={width} height={15} rx={4} className="journey-tag" />
      <text y={3.5} textAnchor="middle" lang="ja" className="journey-tag-text">
        {count > 1 ? `土産 ×${count}` : '土産'}
      </text>
    </g>
  );
}

/** Tama on the route: walking the next leg while away, otherwise sitting beside the station, with the postcard when back. */
export function TamaOnMap({ tama, onTama }: { tama: TamaOnRoute; onTama: () => void }) {
  const offset = tama.pose === 'sit' ? { x: 26, y: 24 } : { x: 0, y: 6 };
  return (
    <g transform={`translate(${tama.at.x + offset.x},${tama.at.y + offset.y}) scale(0.68)`}>
      <TamaFigure pose={tama.pose === 'walk' ? 'walk' : 'sit'} facing={-1} happy={false} postcard={tama.postcard} purring={false} rolling={false} onPet={onTama} onRoll={onTama} />
    </g>
  );
}
