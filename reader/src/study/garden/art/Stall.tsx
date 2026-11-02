import type { ReactNode } from 'react';

import { fill, ink, stroke } from '../palette';
import { BasketNote } from './Tama';

/**
 * The stall by the gate (土産屋, docs/pc-shop.md 1) and the veranda's basket variants (docs/pc-shop.md 4.3), in the
 * garden's ink style. The stall is drawn with its ground centre at (0, 0): a short indigo noren with 土産, a sloped board
 * of goods, a bamboo honesty box (nobody minds the stall), a hanging sign that turns 開 / 準備中 (only cosmetic, a night
 * sign: the shop is still open) and, when Tama has brought new stock home, a paper tag 新入荷 until the shop is opened.
 */
export function Stall({ night, fresh }: { night: boolean; fresh: boolean }) {
  return (
    <g>
      {/* the ground it stands on: a soft shadow and a flagstone slab, so it sits in the square rather than on it */}
      <ellipse cy={4} rx={74} ry={9} style={{ fill: '#2E2720', opacity: 0.24 }} />
      <path d="M-66,0 C-40,-5 40,-5 66,0 L62,8 C32,13 -32,13 -62,8 Z" style={{ ...fill('stone'), ...ink(0.9) }} />
      <path d="M-56,1 L-20,-1 M-8,-2 L30,-1 M-30,6 L10,7" style={{ ...stroke('stoneTop', 1.4), opacity: 0.8 }} />
      <g filter="url(#g-wobble)">
      {/* the roof and posts */}
      <path d="M-44,-56 L44,-56 L38,-68 L-38,-68 Z" style={{ ...fill('roof'), ...ink(1.2) }} />
      <path d="M-34,-56 L-34,0 M34,-56 L34,0" style={stroke('wood', 4.4)} />
      {/* the board, sloped, with the stock laid out */}
      <path d="M-34,-18 L34,-18 L40,-6 L-40,-6 Z" style={{ ...fill('deck'), ...ink(1.1) }} />
      <path d="M-30,-12 L34,-12" style={stroke('deckLine', 0.8)} />
      <path d="M-28,-6 L-28,0 M28,-6 L28,0" style={stroke('wood', 3)} />
      <g>
        <path d="M-26,-18 L-26,-28 C-26,-31 -16,-31 -16,-28 L-16,-18 Z" style={{ ...fill('copper'), ...ink(0.8) }} />
        <rect x={-10} y={-26} width={10} height={8} style={{ ...fill('card'), ...ink(0.8) }} />
        <circle cx={8} cy={-23} r={4.6} style={{ ...fill('red'), ...ink(0.7) }} />
        <path d="M16,-18 L18,-30 L26,-30 L28,-18 Z" style={{ ...fill('tea'), ...ink(0.8) }} />
      </g>
      {/* the noren: short, indigo, 土産 */}
      <rect x={-34} y={-56} width={68} height={22} style={fill('cloth')} />
      <path d="M-34,-56 L-34,-34 M-11,-56 L-11,-34 M11,-56 L11,-34 M34,-56 L34,-34" style={{ stroke: '#000', opacity: 0.22, strokeWidth: 1 }} />
      <text y={-39} textAnchor="middle" lang="ja" style={{ ...fill('fur'), fontFamily: 'var(--font-kanji)', fontSize: 14, fontWeight: 700 }}>
        土産
      </text>
      {/* the honesty box: coins go in the slit */}
      <g transform="translate(52,0)">
        <rect x={-9} y={-18} width={18} height={18} style={{ ...fill('bamboo'), ...ink(1) }} />
        <path d="M-9,-10 L9,-10" style={stroke('wood', 0.8)} />
        <path d="M-4,-15 L4,-15" style={stroke('ink', 1.6)} />
      </g>
      {/* the sign: 開 by day, 準備中 at night */}
      <g transform="translate(-34,-34)">
        <path d="M0,0 L0,6" style={stroke('ink', 0.8)} />
        <rect x={-12} y={6} width={24} height={14} rx={2} style={{ ...fill('label'), ...ink(0.9) }} />
        <text y={17} textAnchor="middle" lang="ja" style={{ ...fill('labelText'), fontSize: night ? 6.4 : 10, fontWeight: 700 }}>
          {night ? '準備中' : '開'}
        </text>
      </g>
      {fresh && (
        <g transform="translate(14,-34)">
          <path d="M0,0 L0,5" style={stroke('ink', 0.7)} />
          <rect x={-8} y={5} width={16} height={11} rx={1} style={{ ...fill('card'), ...ink(0.8) }} />
          <text y={13.4} textAnchor="middle" lang="ja" style={{ ...fill('red'), fontSize: 5.4, fontWeight: 700 }}>
            新入荷
          </text>
        </g>
      )}
      </g>
    </g>
  );
}

/**
 * Tama's place on the veranda when the basket has been replaced (the default basket is Veranda's own): a woven bamboo
 * basket, a thick indigo cushion, or in winter a kotatsu. Whoever is inside is drawn where the basket's occupant goes.
 */
export function BasketVariant({ id, occupant, awayNote }: { id: string; occupant: ReactNode; awayNote: boolean }) {
  const inside = (
    <>
      {awayNote && (
        <g transform="translate(2,4)">
          <BasketNote />
        </g>
      )}
      {occupant && <g transform="translate(2,8)">{occupant}</g>}
    </>
  );
  if (id === 'basket-zabuton') {
    return (
      <g transform="translate(200,342)">
        <path d="M-42,8 C-42,-2 42,-2 42,8 L40,18 C20,26 -20,26 -40,18 Z" style={{ ...fill('cloth'), ...ink(1.2) }} />
        <ellipse cy={6} rx={38} ry={9} style={{ ...fill('cloth'), ...ink(0.8), filter: 'brightness(1.18)' }} />
        {inside}
        <path d="M-42,8 C-20,16 20,16 42,8" style={{ ...stroke('ink', 0.9), opacity: 0.5 }} />
        <circle cy={6} r={2.4} style={{ ...fill('gold'), ...ink(0.6) }} />
        <path d="M-42,8 l-4,3 M42,8 l4,3 M-40,18 l-4,3 M40,18 l4,3" style={stroke('gold', 1.4)} />
      </g>
    );
  }
  if (id === 'kotatsu') {
    return (
      <g transform="translate(200,342)">
        <ellipse cy={14} rx={50} ry={9} style={{ fill: '#2E2720', opacity: 0.3 }} />
        {inside}
        <path d="M-46,-4 L46,-4 L54,22 L-54,22 Z" style={{ ...fill('cushion'), ...ink(1.2) }} />
        <path d="M-30,-4 L-34,22 M-10,-4 L-11,22 M10,-4 L11,22 M30,-4 L34,22" style={{ stroke: '#FFF', opacity: 0.25, strokeWidth: 1.2 }} />
        <rect x={-44} y={-14} width={88} height={10} style={{ ...fill('wood'), ...ink(1.2) }} />
        <circle cx={20} cy={-19} r={4.4} style={{ fill: '#E08A2E', ...ink(0.7) }} />
        <path d="M20,-23 l2,-3" style={stroke('stem', 1.2)} />
      </g>
    );
  }
  // basket-bamboo: split bamboo, lighter than the default's weave.
  return (
    <g transform="translate(200,342)">
      <ellipse rx={38} ry={11} style={{ ...fill('basketIn'), ...ink() }} />
      <ellipse cy={3} rx={31} ry={7} style={fill('cushion')} />
      {inside}
      <path d="M-38,0 C-36,20 -24,30 0,30 C24,30 36,20 38,0 C30,8 -30,8 -38,0 Z" style={{ ...fill('straw'), ...ink() }} />
      <path d="M-34,10 C-20,16 20,16 34,10 M-30,19 C-16,24 16,24 30,19" style={stroke('bamboo', 1.4)} />
      <path d="M-24,6 L-20,28 M-12,8 L-10,30 M0,9 L0,30 M12,8 L10,30 M24,6 L20,28" style={{ ...stroke('bamboo', 0.9), opacity: 0.8 }} />
      <path d="M-38,0 C-30,8 30,8 38,0" style={stroke('bamboo', 3.6)} />
    </g>
  );
}
