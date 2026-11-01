import type { Gift } from '@/utils/garden';

import { fill, ink, stroke } from '../palette';

/**
 * The gifts that live on the veranda (docs/pc-garden.md 3.3), drawn only once Tama has brought them home: the lantern
 * and wind chime under the eaves, a low shelf (marquetry box, beckoning cat), the tea by the basket, the daruma and fan
 * inside the room. The noren is `Noren`, drawn over the doorway. Coordinates are the veranda's, from the scene art.
 */
export function VerandaGifts({ gifts }: { gifts: ReadonlySet<Gift> }) {
  const shelf = gifts.has('yosegi') || gifts.has('maneki');
  return (
    <g>
      {gifts.has('daruma') && (
        <g transform="translate(124,354)">
          <path d="M-10,0 C-12,-8 -9,-20 0,-20 C9,-20 12,-8 10,0 Z" style={{ ...fill('red'), ...ink(1) }} />
          <ellipse cy={-12} rx={6} ry={5} style={fill('fur')} />
          <circle cx={-2.4} cy={-12.5} r={1.4} style={fill('ink')} />
          {/* One eye is painted for a wish; the fan from Kyoto brings the second. */}
          <circle cx={2.4} cy={-12.5} r={1.4} style={gifts.has('sensu') ? fill('ink') : { ...ink(0.7), fill: 'none' }} />
          <path d="M-4,-5 C-2,-3 2,-3 4,-5" style={stroke('gold', 1.2)} />
        </g>
      )}
      {gifts.has('sensu') && (
        <g transform="translate(156,356) rotate(-8)">
          <path d="M0,0 L-17,-27 C-6,-36 6,-36 17,-27 Z" style={{ ...fill('card'), ...ink(1) }} />
          <path d="M0,0 L-11,-31 M0,0 L0,-33 M0,0 L11,-31" style={stroke('soft', 0.6)} />
          <circle cy={-24} r={4} style={fill('red')} />
        </g>
      )}
      {shelf && (
        <g>
          <rect x={40} y={350} width={64} height={4} style={{ ...fill('wood'), ...ink(1) }} />
          <rect x={44} y={354} width={3} height={6} style={fill('wood')} />
          <rect x={97} y={354} width={3} height={6} style={fill('wood')} />
        </g>
      )}
      {gifts.has('yosegi') && (
        <g transform="translate(58,350)">
          <rect x={-10} y={-12} width={20} height={12} style={{ ...fill('earth'), ...ink(1) }} />
          <path d="M-10,-8 L10,-8" style={stroke('wood', 0.8)} />
          <path d="M-7,-4 L-4,-7 L-1,-4 L-4,-1 Z M1,-4 L4,-7 L7,-4 L4,-1 Z" style={{ ...fill('trunk'), ...ink(0.5) }} />
        </g>
      )}
      {gifts.has('maneki') && (
        <g transform="translate(86,350)">
          <ellipse cy={-8} rx={8} ry={9} style={{ ...fill('fur'), ...ink(1) }} />
          <path d="M-6,-24 L-5,-31 L-1,-27 Z M6,-24 L5,-31 L1,-27 Z" style={{ ...fill('fur'), ...ink(0.9) }} />
          <circle cy={-21} r={7} style={{ ...fill('fur'), ...ink(1) }} />
          <ellipse cx={8} cy={-27} rx={2.6} ry={4} style={{ ...fill('fur'), ...ink(0.9) }} />
          <path d="M-5,-15 C-2,-13 2,-13 5,-15" style={stroke('red', 1.6)} />
          <circle cy={-13} r={1.6} style={fill('gold')} />
          <path d="M-3.5,-21 L-1.5,-21 M1.5,-21 L3.5,-21" style={stroke('ink', 0.9)} />
        </g>
      )}
      {gifts.has('yunomi') && (
        <g transform="translate(158,382)">
          <ellipse cy={0} rx={10} ry={3} style={{ ...fill('stone'), ...ink(0.8) }} />
          <path d="M-6,-1 L-7,-13 L7,-13 L6,-1 Z" style={{ ...fill('tea'), ...ink(1) }} />
          <path d="M-2,-17 C-4,-21 0,-23 -2,-27 M3,-17 C1,-21 5,-23 3,-27" style={{ ...stroke('soft', 0.9), opacity: 0.6 }} />
        </g>
      )}
      {gifts.has('chochin') && (
        <g transform="translate(66,90)">
          <path d="M0,0 L0,10" style={stroke('ink', 1)} />
          <rect x={-10} y={10} width={20} height={4} style={fill('patchDark')} />
          <rect x={-12} y={14} width={24} height={40} rx={6} style={{ fill: '#F1E2B8', ...ink(1) }} />
          <path d="M-12,20 L12,20 M-12,26 L12,26 M-12,32 L12,32 M-12,38 L12,38 M-12,44 L12,44 M-12,50 L12,50" style={{ stroke: '#C9B48A', strokeWidth: 0.8, fill: 'none' }} />
          <rect x={-10} y={54} width={20} height={4} style={fill('patchDark')} />
        </g>
      )}
      {gifts.has('furin') && (
        <g transform="translate(290,76)">
          <g className="garden-chime">
            <path d="M0,0 L0,9" style={stroke('ink', 0.8)} />
            <path d="M-8,18 C-8,8 8,8 8,18 Z" style={{ fill: '#C4D4E6', ...ink(0.9) }} />
            <circle cx={-2} cy={14} r={1.6} style={fill('red')} />
            <path d="M0,18 L0,28" style={stroke('ink', 0.7)} />
            <rect x={-4} y={28} width={8} height={20} style={{ ...fill('red'), ...ink(0.7) }} />
          </g>
        </g>
      )}
    </g>
  );
}

/** The stone lantern, standing on its foot at the origin (the yard's gift from the road). */
export function Toro() {
  return (
    <>
      <rect x={-12} y={-9} width={24} height={9} style={{ ...fill('stone'), ...ink(1) }} />
      <rect x={-4.5} y={-31} width={9} height={22} style={{ ...fill('stone'), ...ink(1) }} />
      <rect x={-12} y={-48} width={24} height={17} style={{ ...fill('stone'), ...ink(1) }} />
      <rect x={-5.5} y={-44} width={11} height={9} style={fill('stoneTop')} />
      <path d="M-21,-48 C-12,-52 -6,-58 0,-63 C6,-58 12,-52 21,-48 Z" style={{ ...fill('stone'), ...ink(1) }} />
      <circle cy={-66} r={2.8} style={{ ...fill('stone'), ...ink(0.9) }} />
    </>
  );
}

/** The Shigaraki tanuki, standing at the origin. */
export function Tanuki() {
  return (
    <>
      <ellipse cy={-12} rx={11} ry={13} style={{ ...fill('tanuki'), ...ink(1) }} />
      <ellipse cy={-8} rx={7} ry={8.5} style={fill('label')} />
      <circle cy={-29} r={8} style={{ ...fill('tanuki'), ...ink(1) }} />
      <ellipse cy={-27} rx={5} ry={3.4} style={fill('label')} />
      <circle cx={-2.4} cy={-29} r={1} style={fill('ink')} />
      <circle cx={2.4} cy={-29} r={1} style={fill('ink')} />
      <ellipse cy={-36.5} rx={12} ry={3.2} style={{ ...fill('straw'), ...ink(0.9) }} />
      <path d="M-5.5,-37.5 C-5.5,-44 5.5,-44 5.5,-37.5 Z" style={{ ...fill('straw'), ...ink(0.9) }} />
    </>
  );
}

/** The noren across the doorway: Arimatsu tie-dye with the 庭 on it, a gift from Narumi. */
export function Noren() {
  return (
    <g>
      <g filter="url(#g-wobble)">
        <rect x={100} y={90} width={80} height={80} style={fill('cloth')} />
        <rect x={100} y={90} width={80} height={80} fill="url(#g-shibori)" />
        <path d="M140,90 L140,170" style={{ stroke: '#000', opacity: 0.25, strokeWidth: 1 }} />
      </g>
      <text x={140} y={142} textAnchor="middle" lang="ja" style={{ ...fill('fur'), fontFamily: 'var(--font-kanji)', fontSize: 30, fontWeight: 700 }}>
        庭
      </text>
    </g>
  );
}
