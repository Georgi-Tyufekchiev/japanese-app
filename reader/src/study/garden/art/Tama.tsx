import type { KeyboardEvent } from 'react';

import type { Wearing } from '../../../shop/wearing';
import { fill, ink, stroke } from '../palette';
import { TamaHat, TamaNeck, YukiWear } from './Wear';

/**
 * Tama (a white calico, always round) and Yuki (a Shiba), ported from docs/pc-garden-art/tama.dc.html. Ground is y = 0,
 * the figure faces right; the caller flips it with `facing`. Colours are the palette's `--g-*` variables.
 */
export function TamaDefs() {
  const tail = 'M14,-4 C30,-6 32,-24 24,-34';
  return (
    <defs>
      <g id="t-head">
        <path d="M-14,-40 L-13,-55 L-3,-47 Z" style={{ ...fill('fur'), ...ink(1.3) }} />
        <path d="M14,-40 L13,-55 L3,-47 Z" style={{ ...fill('patch'), ...ink(1.3) }} />
        <path d="M-11.5,-44 L-11.5,-51 L-6,-47 Z" style={fill('blush')} />
        <ellipse cy={-37} rx={16} ry={12.5} style={fill('fur')} />
        <path d="M3,-49 C10,-48 15,-44 15.5,-38 C10,-40 6,-43 3,-49 Z" style={fill('patch')} />
        <ellipse cy={-37} rx={16} ry={12.5} style={{ ...ink(1.2), fill: 'none' }} />
        <path d="M-1.6,-32.5 L1.6,-32.5 L0,-31 Z" style={{ ...fill('nose'), ...ink(0.6) }} />
        <path d="M0,-31 Q-1.8,-29 -3.6,-30 M0,-31 Q1.8,-29 3.6,-30" style={stroke('ink', 1)} />
        <ellipse cx={-10} cy={-33} rx={2.6} ry={1.6} style={{ ...fill('blush'), opacity: 0.8 }} />
        <ellipse cx={10} cy={-33} rx={2.6} ry={1.6} style={{ ...fill('blush'), opacity: 0.8 }} />
        <path d="M-12,-33 L-21,-34 M-12,-31 L-20,-29 M12,-33 L21,-34 M12,-31 L20,-29" style={stroke('soft', 0.8)} />
      </g>
      <g id="t-sit">
        <path d={tail} style={stroke('ink', 7.5)} />
        <path d={tail} style={stroke('fur', 4.8)} />
        <path d="M-17,0 C-22,-14 -17,-30 0,-31 C17,-30 22,-14 17,0 Z" style={fill('fur')} />
        <path d="M-17,-2 C-20,-12 -17,-22 -10,-26 C-8,-16 -10,-8 -9,-1 Z" style={fill('patchDark')} />
        <path d="M8,-28 C14,-26 18,-20 19,-12 C13,-14 9,-20 8,-28 Z" style={fill('patch')} />
        <path d="M-17,0 C-22,-14 -17,-30 0,-31 C17,-30 22,-14 17,0 Z" style={{ ...ink(1.2), fill: 'none' }} />
        <ellipse cx={-6} cy={-1} rx={4.5} ry={3} style={{ ...fill('fur'), ...ink(1.2) }} />
        <ellipse cx={6} cy={-1} rx={4.5} ry={3} style={{ ...fill('fur'), ...ink(1.2) }} />
      </g>
      <path id="t-eyes-happy" d="M-8.5,-36 Q-6,-39.5 -3.5,-36 M3.5,-36 Q6,-39.5 8.5,-36" style={stroke('ink', 1.5)} />
      <g id="t-eyes-open">
        <ellipse cx={-6} cy={-37} rx={1.8} ry={2.4} style={fill('ink')} />
        <ellipse cx={6} cy={-37} rx={1.8} ry={2.4} style={fill('ink')} />
        <circle cx={-5.4} cy={-38} r={0.6} fill="#fff" />
        <circle cx={6.6} cy={-38} r={0.6} fill="#fff" />
      </g>
      <g id="t-curled">
        <path d="M27,-8 C22,-1 2,0 -18,-5" style={stroke('ink', 7.5)} />
        <path d="M27,-8 C22,-1 2,0 -18,-5" style={stroke('fur', 4.8)} />
        <path d="M-30,4 C-32,-14 -14,-26 4,-26 C22,-26 32,-14 30,4 Z" style={fill('fur')} />
        <path d="M4,-25.5 C14,-25 22,-19 25,-10 C17,-12 10,-16 4,-25.5 Z" style={fill('patch')} />
        <path d="M-30,4 C-32,-14 -14,-26 4,-26 C22,-26 32,-14 30,4" style={stroke('ink', 1.2)} />
        <path d="M-25,-19 L-27,-31 L-18,-24 Z" style={{ ...fill('fur'), ...ink(1.3) }} />
        <path d="M-10,-24 L-5,-34 L-2,-22 Z" style={{ ...fill('patchDark'), ...ink(1.3) }} />
        <ellipse cx={-14} cy={-14} rx={14} ry={11} style={fill('fur')} />
        <path d="M-20,-24 C-14,-26 -9,-23 -8,-18 C-13,-19 -17,-20 -20,-24 Z" style={fill('patchDark')} />
        <ellipse cx={-14} cy={-14} rx={14} ry={11} style={{ ...ink(1.5), fill: 'none' }} />
        <path d="M-21,-13 Q-19,-11 -17,-13 M-11,-13 Q-9,-11 -7,-13" style={stroke('ink', 1.3)} />
        <path d="M-15,-9.5 L-12,-9.5 L-13.5,-8.2 Z" style={fill('nose')} />
        <ellipse cx={-22} cy={-9.5} rx={2.4} ry={1.4} style={{ ...fill('blush'), opacity: 0.85 }} />
        <ellipse cx={-5.5} cy={-9.5} rx={2.4} ry={1.4} style={{ ...fill('blush'), opacity: 0.85 }} />
      </g>
      <g id="t-walk">
        <path d="M-21,-14 C-32,-22 -30,-36 -24,-40" style={stroke('ink', 7)} />
        <path d="M-21,-14 C-32,-22 -30,-36 -24,-40" style={stroke('fur', 4.4)} />
        <path d="M-24,-40 C-23,-41 -22,-42 -21,-42" style={stroke('patch', 4.4)} />
        <path d="M-14,-6 L-18,2 M-6,-6 L-4,2 M8,-6 L4,2 M15,-6 L18,2" style={stroke('ink', 6)} />
        <path d="M-14,-6 L-18,2 M-6,-6 L-4,2 M8,-6 L4,2 M15,-6 L18,2" style={stroke('fur', 3.6)} />
        <path d="M-22,-12 C-22,-24 -8,-28 6,-26 C18,-24 22,-16 20,-8 C18,-2 -20,-2 -22,-12 Z" style={fill('fur')} />
        <path d="M-10,-26 C-4,-27 2,-26 6,-25 C4,-20 -4,-19 -10,-26 Z" style={fill('patch')} />
        <path d="M-22,-12 C-22,-20 -18,-24 -14,-25 C-14,-18 -16,-10 -20,-6 Z" style={fill('patchDark')} />
        <path d="M-22,-12 C-22,-24 -8,-28 6,-26 C18,-24 22,-16 20,-8 C18,-2 -20,-2 -22,-12 Z" style={{ ...ink(1.2), fill: 'none' }} />
        <path d="M14,-31 L15,-43 L22,-35 Z" style={{ ...fill('fur'), ...ink(1.3) }} />
        <path d="M24,-35 L31,-43 L31,-31 Z" style={{ ...fill('patch'), ...ink(1.3) }} />
        <ellipse cx={23} cy={-27} rx={12} ry={10} style={{ ...fill('fur'), ...ink(1.2) }} />
        <ellipse cx={27} cy={-28} rx={1.6} ry={2.2} style={fill('ink')} />
        <path d="M34,-25 L35.5,-24 L34,-23 Z" style={{ ...fill('nose'), ...ink(0.6) }} />
        <ellipse cx={29} cy={-23} rx={2.4} ry={1.4} style={{ ...fill('blush'), opacity: 0.8 }} />
        <path d="M30,-24 L38,-26 M30,-22 L37,-20" style={stroke('soft', 0.8)} />
      </g>
      <g id="t-postcard">
        <g transform="translate(20,-2) rotate(-10)">
          <rect y={-25} width={20} height={26} rx={1} style={{ ...fill('card'), ...ink(0.9) }} />
          <rect x={2.5} y={-22.5} width={15} height={12} style={fill('water')} />
          <path d="M2.5,-14 L8,-18 L12,-15 L17.5,-19 L17.5,-10.5 L2.5,-10.5 Z" style={fill('leaf')} />
          <circle cx={14.5} cy={-4.5} r={2.6} style={fill('red')} />
          <path d="M3,-6 L10,-6 M3,-3 L9,-3" style={stroke('soft', 0.8)} />
        </g>
      </g>
      <g id="y-sit">
        <path d="M14,-3 C34,-4 34,-26 20,-26" style={stroke('ink', 8)} />
        <path d="M14,-3 C34,-4 34,-26 20,-26" style={stroke('shiba', 5.2)} />
        <path d="M-15,0 C-19,-13 -11,-25 0,-25 C11,-25 19,-13 15,0 Z" style={{ ...fill('shiba'), ...ink(1.2) }} />
        <path d="M-6,0 C-8,-9 -4,-17 0,-19 C4,-17 8,-9 6,0 Z" style={fill('cream')} />
        <ellipse cx={-5} cy={-1} rx={4.2} ry={2.8} style={{ ...fill('cream'), ...ink(1) }} />
        <ellipse cx={5} cy={-1} rx={4.2} ry={2.8} style={{ ...fill('cream'), ...ink(1) }} />
        <path d="M-10,-34 L-10,-47 L-2,-38 Z" style={{ ...fill('shibaDark'), ...ink(1.2) }} />
        <path d="M10,-34 L10,-47 L2,-38 Z" style={{ ...fill('shibaDark'), ...ink(1.2) }} />
        <ellipse cy={-30} rx={12.5} ry={10} style={{ ...fill('shiba'), ...ink(1.2) }} />
        <ellipse cx={-4.5} cy={-26} rx={5.5} ry={4.5} style={fill('cream')} />
        <ellipse cx={4.5} cy={-26} rx={5.5} ry={4.5} style={fill('cream')} />
        <ellipse cy={-27} rx={4.5} ry={3.6} style={fill('cream')} />
        <circle cx={-5.5} cy={-37} r={1.5} style={fill('cream')} />
        <circle cx={5.5} cy={-37} r={1.5} style={fill('cream')} />
        <ellipse cx={-5.5} cy={-32.5} rx={1.3} ry={1.7} style={fill('ink')} />
        <ellipse cx={5.5} cy={-32.5} rx={1.3} ry={1.7} style={fill('ink')} />
        <ellipse cy={-28.6} rx={2.2} ry={1.5} style={fill('ink')} />
        <path d="M0,-27.4 Q-1.8,-24.6 -4,-25.6 M0,-27.4 Q1.8,-24.6 4,-25.6" style={stroke('ink', 0.9)} />
        <path d="M-9,-22 C-3,-19 3,-19 9,-22" style={stroke('red', 2.4)} />
      </g>
      <g id="y-walk">
        <path d="M-20,-14 C-30,-18 -30,-34 -20,-34" style={stroke('ink', 7)} />
        <path d="M-20,-14 C-30,-18 -30,-34 -20,-34" style={stroke('shiba', 4.4)} />
        <path d="M-12,-6 L-15,2 M-5,-6 L-3,2 M7,-6 L4,2 M13,-6 L16,2" style={stroke('ink', 5.4)} />
        <path d="M-12,-6 L-15,2 M-5,-6 L-3,2 M7,-6 L4,2 M13,-6 L16,2" style={stroke('shibaDark', 3.2)} />
        <path d="M-20,-12 C-20,-23 -8,-26 5,-24 C16,-22 19,-15 18,-8 C16,-2 -18,-2 -20,-12 Z" style={{ ...fill('shiba'), ...ink(1.2) }} />
        <path d="M-6,-3 C-2,-9 8,-9 12,-3 Z" style={fill('cream')} />
        <path d="M12,-30 L13,-41 L19,-34 Z" style={{ ...fill('shibaDark'), ...ink(1.2) }} />
        <path d="M22,-34 L28,-41 L29,-30 Z" style={{ ...fill('shibaDark'), ...ink(1.2) }} />
        <ellipse cx={21} cy={-26} rx={11} ry={9} style={{ ...fill('shiba'), ...ink(1.2) }} />
        <ellipse cx={26} cy={-23} rx={6.5} ry={4.6} style={fill('cream')} />
        <ellipse cx={25} cy={-29} rx={1.4} ry={1.9} style={fill('ink')} />
        <ellipse cx={31} cy={-25} rx={1.9} ry={1.4} style={fill('ink')} />
        <path d="M12,-19 C16,-16 20,-16 24,-18" style={stroke('red', 2.2)} />
      </g>
    </defs>
  );
}

export type FigurePose = 'curled' | 'sit' | 'walk';

const activate = (act?: () => void) => (event: KeyboardEvent) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    act?.();
  }
};

/** Tama in one pose, facing `facing`. The group is clickable (a pet) and focusable. */
export function TamaFigure({
  pose,
  facing,
  happy,
  postcard,
  purring,
  rolling,
  wear = {},
  road = false,
  onPet,
  onRoll,
}: {
  /** What Tama wears (bought in the shop); the hat only on the road (`road`), as 三度笠 are worn. */
  wear?: Wearing;
  road?: boolean;
  pose: FigurePose;
  facing: 1 | -1;
  happy: boolean;
  postcard: boolean;
  purring: boolean;
  rolling: boolean;
  onPet: () => void;
  onRoll: () => void;
}) {
  return (
    <g
      className="garden-tama"
      role="button"
      tabIndex={0}
      aria-label="Tama"
      onClick={onPet}
      onDoubleClick={onRoll}
      onKeyDown={activate(onPet)}
    >
      <g transform={`scale(${facing},1)`}>
        {pose === 'walk' ? (
          <g className="garden-tama-walk">
            <use href="#t-walk" />
            <TamaNeck item={wear.tamaNeck} pose="walk" />
            {road && <TamaHat item={wear.tamaHead} pose="walk" />}
          </g>
        ) : pose === 'curled' ? (
          <g className="garden-breathe">
            <use href="#t-curled" />
            <TamaNeck item={wear.tamaNeck} pose="curled" />
          </g>
        ) : (
          <g className={rolling ? 'garden-roll' : undefined}>
            <use href="#t-sit" />
            <TamaNeck item={wear.tamaNeck} pose="sit" />
            <use href="#t-head" />
            <use href={happy ? '#t-eyes-happy' : '#t-eyes-open'} />
            {road && <TamaHat item={wear.tamaHead} pose="sit" />}
            {postcard && <use href="#t-postcard" />}
          </g>
        )}
      </g>
      {purring && (
        <text className="garden-purr" y={-66} textAnchor="middle" lang="ja" style={{ fill: 'var(--amber)', fontSize: 15, fontWeight: 600 }}>
          ゴロゴロ
        </text>
      )}
      <rect x={-30} y={-60} width={60} height={66} fill="transparent" />
    </g>
  );
}

/** Yuki the Shiba, sitting or trotting. Click for a bark. */
export function YukiFigure({
  pose,
  facing,
  barking,
  neck,
  onClick,
}: { pose: 'sit' | 'walk'; facing: 1 | -1; barking: boolean; neck?: string; onClick?: () => void }) {
  return (
    <g className="garden-yuki" role="button" tabIndex={0} aria-label="Yuki" onClick={onClick} onKeyDown={activate(onClick)}>
      <g transform={`scale(${facing},1)`}>
        <g className={pose === 'walk' ? 'garden-tama-walk' : 'garden-wag'}>
          <use href={pose === 'walk' ? '#y-walk' : '#y-sit'} />
          <YukiWear item={neck} pose={pose} />
        </g>
      </g>
      {barking && (
        <text className="garden-purr" y={-56} textAnchor="middle" lang="ja" style={{ ...fill('red'), fontSize: 15, fontWeight: 700 }}>
          ワン！
        </text>
      )}
      <rect x={-24} y={-52} width={48} height={56} fill="transparent" />
    </g>
  );
}

/** The folded note in the basket while Tama is on the road. */
export function BasketNote() {
  return (
    <g transform="translate(-6,-2) rotate(-8)">
      <rect x={-12} y={-10} width={24} height={14} rx={1} style={{ ...fill('card'), ...ink(0.9) }} />
      <path d="M-12,-10 L0,-2 L12,-10" style={stroke('soft', 0.8)} />
      <circle cx={6} cy={1} r={2} style={fill('red')} />
    </g>
  );
}
