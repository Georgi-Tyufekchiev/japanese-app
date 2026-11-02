import { fill, stroke } from '../palette';

/** The garden's time of day and weather in SVG (docs/pc-garden.md 3.6), from docs/pc-garden-art/scene.dc.html. */
function rng(seed: number) {
  let s = (seed * 2654435761) % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** The blocks of `size` units that overlap x0..x1. */
function blocks(x0: number, x1: number, size: number): number[] {
  const out: number[] = [];
  for (let b = Math.max(0, Math.floor(x0 / size) - 1); b * size <= x1; b++) out.push(b);
  return out;
}

export function SkyGlowDefs() {
  return (
    <filter id="g-glow" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="9" />
    </filter>
  );
}

/** Stars over the sky, fixed in the scene (seeded by block), only where `x0..x1` is seen. */
export function Stars({ x0, x1 }: { x0: number; x1: number }) {
  return (
    <g pointerEvents="none">
      {blocks(x0, x1, 300).flatMap((b) => {
        const r = rng(b * 13 + 5);
        return Array.from({ length: 34 }, (_, i) => (
          <circle key={`${b}-${i}`} cx={b * 300 + r() * 300} cy={-1000 + r() * 1290} r={0.9 + r() * 1.4} style={{ fill: '#FFFFFF', opacity: 0.75 + r() * 0.25 }} />
        ));
      })}
    </g>
  );
}

/** The moon, high in the sky over the right of the view: `y` is the view's top edge, so it clears the trees at any zoom. */
export function Moon({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x},${y})`} pointerEvents="none">
      <circle r={46} filter="url(#g-glow)" style={{ fill: '#F3E9C8', opacity: 0.18 }} />
      <circle r={24} style={{ fill: '#F3E9C8' }} />
      <circle cx={-9} cy={-6} r={4} style={{ fill: '#E2D6AE' }} />
      <circle cx={8} cy={8} r={3} style={{ fill: '#E2D6AE' }} />
    </g>
  );
}

/** A lantern's glow: a warm blur behind it. */
export function Glow({ x, y, r, amount }: { x: number; y: number; r: number; amount: number }) {
  return <circle cx={x} cy={y} r={r} filter="url(#g-glow)" pointerEvents="none" style={{ fill: '#E9A54A', opacity: amount }} />;
}

/** The shoji and the room lit from inside (veranda coordinates). */
export function LitWindows({ amount }: { amount: number }) {
  return (
    <g opacity={amount} pointerEvents="none" mask="url(#g-lit-mask)">
      {/* The basket stays a dark shape in front of the lit room. */}
      <mask id="g-lit-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={400} height={600}>
        <rect width={400} height={600} fill="#fff" />
        <ellipse cx={200} cy={348} rx={41} ry={30} fill="#000" />
      </mask>
      <rect x={40} y={90} width={60} height={266} style={{ fill: '#F2D59C' }} />
      <rect x={180} y={90} width={52} height={266} style={{ fill: '#F2D59C' }} />
      <rect x={40} y={90} width={60} height={266} fill="url(#g-lattice)" />
      <rect x={180} y={90} width={52} height={266} fill="url(#g-lattice)" />
      <rect x={100} y={170} width={80} height={186} style={{ fill: '#E6B970' }} />
      <ellipse cx={160} cy={372} rx={150} ry={16} filter="url(#g-glow)" style={{ fill: '#E6B970', opacity: 0.35 }} />
    </g>
  );
}

/** Fireflies on a summer night, drifting over the beds and the yard. */
export function Fireflies({ x0, x1 }: { x0: number; x1: number }) {
  return (
    <g pointerEvents="none">
      {blocks(x0, x1, 400).flatMap((b) => {
        const r = rng(b * 31 + 9);
        return Array.from({ length: 6 }, (_, i) => {
          const x = b * 400 + r() * 400;
          const y = 380 + r() * 170;
          return (
            <g key={`${b}-${i}`} className="garden-flicker" style={{ animationDelay: `${-r() * 4}s` }}>
              <circle cx={x} cy={y} r={6} filter="url(#g-glow)" style={{ fill: '#E3EE9E', opacity: 0.35 }} />
              <circle cx={x} cy={y} r={1.8} style={{ fill: '#F1F8C6' }} />
            </g>
          );
        });
      })}
    </g>
  );
}

/** Puddles on a rainy day, with a ring that spreads in each. */
export function Puddles({ x0, x1 }: { x0: number; x1: number }) {
  return (
    <g pointerEvents="none">
      {blocks(x0, x1, 260).flatMap((b) => {
        const r = rng(b * 17 + 2);
        return Array.from({ length: 2 }, (_, i) => {
          const cx = b * 260 + r() * 260;
          const cy = 528 + r() * 58;
          const rx = 18 + r() * 16;
          return (
            <g key={`${b}-${i}`}>
              <ellipse cx={cx} cy={cy} rx={rx} ry={rx * 0.22} style={{ ...fill('water'), opacity: 0.6 }} />
              <ellipse cx={cx} cy={cy} rx={rx * 0.5} ry={rx * 0.11} className="garden-ring-pulse" style={{ ...stroke('waterEdge', 0.8), animationDelay: `${-r() * 2}s` }} />
            </g>
          );
        });
      })}
    </g>
  );
}

/** Rain rings on the pond: a few rings that spread and fade, in pond coordinates. */
export function PondRain() {
  const r = rng(77);
  return (
    <g pointerEvents="none">
      {Array.from({ length: 7 }, (_, i) => (
        <ellipse
          key={i}
          cx={90 + r() * 150}
          cy={450 + r() * 70}
          rx={6}
          ry={2}
          className="garden-ring-pulse"
          style={{ stroke: '#fff', strokeWidth: 0.9, fill: 'none', animationDelay: `${-r() * 2.4}s` }}
        />
      ))}
    </g>
  );
}
