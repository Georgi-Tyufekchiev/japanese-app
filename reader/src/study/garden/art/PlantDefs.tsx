import { fill, ink, stroke } from '../palette';

const leaf = (d: string, light = false) => <path d={d} style={{ ...fill(light ? 'leafLight' : 'leaf'), ...ink(0.8) }} />;

const LEAVES = {
  lowL: 'M0,-9 C-7,-14 -13,-12 -15,-7 C-9,-5 -4,-6 0,-9 Z',
  lowR: 'M0,-15 C7,-21 13,-19 15,-14 C9,-12 4,-12 0,-15 Z',
  midL: 'M0,-27 C-6,-32 -11,-31 -12,-26 C-7,-24 -3,-25 0,-27 Z',
  topR: 'M0,-33 C6,-38 10,-37 11,-33 C7,-31 3,-31 0,-33 Z',
};

/** Flower heads, one per season: sakura, hydrangea, chrysanthemum, plum. */
function FlowerHead({ season }: { season: 'spring' | 'summer' | 'autumn' | 'winter' }) {
  const style = { ...fill('flower'), ...ink(0.6) };
  const centre = <circle r={season === 'autumn' ? 3 : season === 'summer' ? 1.6 : 2.4} style={fill('center')} />;
  if (season === 'spring')
    return (
      <>
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cy={-5.5} rx={4.2} ry={6} transform={`rotate(${a})`} style={style} />
        ))}
        {centre}
      </>
    );
  if (season === 'summer')
    return (
      <>
        <circle r={3.6} style={style} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <circle key={i} cx={Math.cos((i * Math.PI) / 3) * 6.4} cy={Math.sin((i * Math.PI) / 3) * 6.4} r={3.6} style={style} />
        ))}
        {centre}
      </>
    );
  if (season === 'autumn')
    return (
      <>
        {Array.from({ length: 12 }, (_, i) => (
          <ellipse key={i} cy={-6} rx={1.9} ry={6.5} transform={`rotate(${i * 30})`} style={style} />
        ))}
        {centre}
      </>
    );
  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => (
        <circle key={i} cx={Math.sin(i * 1.2566) * 5} cy={-Math.cos(i * 1.2566) * 5} r={3.8} style={style} />
      ))}
      {centre}
    </>
  );
}

/**
 * The plant symbols (docs/pc-garden.md 3.1, drawn in docs/pc-garden-art/): one `<g>` per stage at the origin (the
 * ground), referenced with `<use>` so a garden of thousands stays cheap. Colours come from the `--g-*` variables.
 */
export function PlantDefs() {
  return (
    <defs>
      <g id="p-seed">
        <ellipse rx={9} ry={3} style={fill('earthLine')} />
        <path d="M-3,-1 C-2.5,-4.5 2.5,-4.5 3,-1 Z" style={{ ...fill('wood'), ...ink(0.8) }} />
      </g>
      <g id="p-sprout">
        <path d="M0,0 C0.5,-6 -0.5,-12 0,-18" style={stroke('stem', 1.8)} />
        {leaf('M0,-13 C-5,-18 -10,-17 -12,-12 C-7,-10 -3,-11 0,-13 Z')}
        {leaf('M0,-16 C5,-22 10,-21 12,-16 C7,-14 3,-14 0,-16 Z', true)}
      </g>
      <g id="p-young">
        <path d="M0,0 C1,-12 -1,-24 0,-34" style={stroke('stem', 2)} />
        {leaf(LEAVES.lowL)}
        {leaf('M0,-14 C7,-20 13,-18 15,-13 C9,-11 4,-11 0,-14 Z', true)}
        {leaf('M0,-24 C-6,-29 -11,-28 -12,-23 C-7,-21 -3,-22 0,-24 Z', true)}
        {leaf('M0,-29 C5,-34 9,-33 10,-29 C6,-27 3,-27 0,-29 Z')}
      </g>
      <g id="p-bud">
        <path d="M0,0 C1,-15 -1,-30 0,-44" style={stroke('stem', 2.1)} />
        {leaf(LEAVES.lowL)}
        {leaf(LEAVES.lowR, true)}
        {leaf(LEAVES.midL, true)}
        <path d="M0,-56 C4,-52 5,-47 0,-43 C-5,-47 -4,-52 0,-56 Z" style={{ ...fill('bud'), ...ink(0.8) }} />
        <path d="M0,-43 C-3,-44 -5,-46 -5.5,-49 M0,-43 C3,-44 5,-46 5.5,-49" style={stroke('stem', 1.3)} />
      </g>
      <g id="p-flower-stem">
        <path d="M0,0 C1,-15 -1,-32 0,-46" style={stroke('stem', 2.2)} />
        {leaf(LEAVES.lowL)}
        {leaf(LEAVES.lowR, true)}
        {leaf(LEAVES.midL, true)}
        {leaf(LEAVES.topR)}
      </g>
      {(['spring', 'summer', 'autumn', 'winter'] as const).map((season) => (
        <g key={season} id={`flower-${season}`}>
          <FlowerHead season={season} />
        </g>
      ))}
      <g id="p-stake">
        <path d="M-11,8 L-11,-54" style={stroke('bamboo', 2.6)} />
        <path d="M-12.6,-16 L-9.4,-16 M-12.6,-36 L-9.4,-36" style={{ ...stroke('ink', 1), opacity: 0.6 }} />
        <path d="M-11,-28 C-7,-26 -3,-27 0,-29" style={stroke('straw', 1.3)} />
      </g>
      <g id="p-dry">
        <ellipse cy={1} rx={13} ry={3.6} style={fill('dry')} />
        <path d="M-8,1 L-4,0 L-2,2 M3,0 L7,1.6" style={stroke('earthLine', 0.9)} />
      </g>
      <path id="p-drop" d="M9,-72 C12,-68 13,-65 13,-63 C13,-60 11,-58 9,-58 C7,-58 5,-60 5,-63 C5,-65 6,-68 9,-72 Z" style={{ ...fill('drop'), opacity: 0.8 }} />
    </defs>
  );
}
