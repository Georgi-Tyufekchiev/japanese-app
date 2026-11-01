import { fill, ink, stroke } from '../palette';

/**
 * What Tama and Yuki wear (docs/pc-shop.md 4.3), drawn in the garden's ink style over the figures of `Tama.tsx`: same
 * ground line (y = 0), facing right, palette colours, 1.2 / 0.8 outlines. Each piece is placed for the three poses
 * (sit, walk, curled); a pose where it would be hidden hides it (the hat when curled asleep).
 */
export type WearPose = 'sit' | 'walk' | 'curled';

/** The neck of each pose: where the band runs, and where something hangs from it. */
const NECK: Record<WearPose, { band: string; hang: [number, number]; knot: [number, number] }> = {
  sit: { band: 'M-11,-27.5 Q0,-21.5 11,-27.5', hang: [0, -21.5], knot: [-9, -25] },
  walk: { band: 'M12.5,-33 C16.5,-26 16,-18 12,-12.5', hang: [15.5, -18], knot: [14, -14] },
  curled: { band: 'M-3.5,-24 Q2,-14 -1.5,-4.5', hang: [1, -9], knot: [0, -17] },
};

/** 手ぬぐい: an indigo cotton cloth in the 麻の葉 pattern, tied with the ends hanging. */
function Tenugui({ pose }: { pose: WearPose }) {
  const { band, knot } = NECK[pose];
  const [kx, ky] = knot;
  return (
    <g>
      <path d={band} style={stroke('ink', 6.6)} />
      <path d={band} style={stroke('cloth', 5)} />
      {/* 麻の葉: a few fine crossed strokes along the cloth, in the paper white */}
      <path d={band} style={{ ...stroke('card', 5), strokeDasharray: '0.7 4.2', opacity: 0.85 }} />
      <path d={`M${kx},${ky} l-5,8 l5,-1.5 l3,3 Z`} style={{ ...fill('cloth'), ...ink(0.9) }} />
    </g>
  );
}

/** 鈴: a red collar with a small brass bell. */
function Bell({ pose }: { pose: WearPose }) {
  const { band, hang } = NECK[pose];
  const [bx, by] = hang;
  return (
    <g>
      <path d={band} style={stroke('ink', 4.6)} />
      <path d={band} style={stroke('red', 3)} />
      <circle cx={bx} cy={by + 2.6} r={3} style={{ ...fill('gold'), ...ink(0.9) }} />
      <path d={`M${bx - 3},${by + 2.8} L${bx + 3},${by + 2.8} M${bx},${by + 3.2} L${bx},${by + 5.4}`} style={stroke('ink', 0.7)} />
    </g>
  );
}

/** What goes on Tama's neck, if anything; the figure draws it between the body and the head. */
export function TamaNeck({ item, pose }: { item: string | undefined; pose: WearPose }) {
  if (item === 'tama-tenugui') return <Tenugui pose={pose} />;
  if (item === 'tama-bell') return <Bell pose={pose} />;
  return null;
}

/** 三度笠: a traveller's straw hat, drawn over the head. Asleep and curled, it is off (on the basket's edge, unseen). */
export function TamaHat({ item, pose }: { item: string | undefined; pose: WearPose }) {
  if (item !== 'tama-kasa' || pose === 'curled') return null;
  if (pose === 'walk') {
    return (
      <g transform="rotate(-7 23 -36)">
        <ellipse cx={23} cy={-36} rx={17} ry={4} style={{ ...fill('straw'), ...ink(1) }} />
        <path d="M12.5,-37 L23,-54 L33.5,-37 Z" style={{ ...fill('dry'), ...ink(1.1) }} />
        <path d="M17,-45 L19,-37 M23,-52 L23,-37 M29,-45 L27,-37" style={stroke('straw', 0.9)} />
        <path d="M12.5,-38.5 Q23,-35 33.5,-38.5" style={stroke('red', 1.6)} />
      </g>
    );
  }
  return (
    <g>
      <ellipse cx={0} cy={-47} rx={21} ry={5} style={{ ...fill('straw'), ...ink(1) }} />
      <path d="M-13,-48 L0,-68 L13,-48 Z" style={{ ...fill('dry'), ...ink(1.1) }} />
      <path d="M-6,-58 L-8,-48 M0,-66 L0,-48 M6,-58 L8,-48" style={stroke('straw', 0.9)} />
      <path d="M-13,-49.5 Q0,-45.5 13,-49.5" style={stroke('red', 1.6)} />
    </g>
  );
}

/**
 * Yuki's neck: the red cord Yuki came with is part of the figure; a bought collar covers it, and the belly warmer is
 * worn over the middle (the cord stays). `pose` is Yuki's, sit or walk.
 */
export function YukiWear({ item, pose }: { item: string | undefined; pose: 'sit' | 'walk' }) {
  if (item === 'yuki-collar') {
    const band = pose === 'sit' ? 'M-10,-22.5 C-3,-18.5 3,-18.5 10,-22.5' : 'M11.5,-20.5 C16,-16.5 20.5,-16.5 24.5,-19';
    const [tx, ty] = pose === 'sit' ? [0, -17.2] : [18, -15.2];
    return (
      <g>
        <path d={band} style={stroke('ink', 5.2)} />
        <path d={band} style={stroke('cloth', 3.8)} />
        <circle cx={tx} cy={ty} r={2.2} style={{ ...fill('gold'), ...ink(0.8) }} />
      </g>
    );
  }
  if (item === 'yuki-haramaki') {
    const stripes = [0.2, 0.5, 0.8];
    return pose === 'sit' ? (
      <g>
        <path d="M-16,-12 C-6,-9 6,-9 16,-12 L15.4,-4.5 C6,-1.5 -6,-1.5 -15.4,-4.5 Z" style={{ ...fill('cloth'), ...ink(0.9) }} />
        {stripes.map((t) => (
          <path key={t} d={`M${-16 + 32 * t},${-10.6 + 1.2 * Math.sin(t * Math.PI)} L${-15.4 + 30.8 * t},${-3.4}`} style={stroke('card', 1.2)} />
        ))}
      </g>
    ) : (
      <g>
        <path d="M-4,-23.5 C-3,-14 -3,-8 -4,-2.6 L4.5,-2.6 C5.5,-8 5.5,-14 4.5,-23.5 Z" style={{ ...fill('cloth'), ...ink(0.9) }} />
        {stripes.map((t) => (
          <path key={t} d={`M-3.4,${-23 + 20 * t} L4.4,${-23 + 20 * t}`} style={stroke('card', 1.2)} />
        ))}
      </g>
    );
  }
  return null;
}
