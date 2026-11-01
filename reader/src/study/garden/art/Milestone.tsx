import { fill, ink, stroke } from '../palette';

/**
 * The 道標 (milestone) in the square before the gate (docs/pc-garden-journey.md 4): a stone post with 東海道 down its
 * face and an arrow toward the road. Drawn with its ground centre at (0, 0).
 */
export function Milestone() {
  return (
    <g filter="url(#g-wobble)">
      <ellipse cy={1} rx={22} ry={4} style={{ fill: '#000', opacity: 0.14 }} />
      <path d="M-14,0 L-13,-62 L-8,-70 L8,-70 L13,-62 L14,0 Z" style={{ ...fill('stone'), ...ink(1.2) }} />
      <path d="M-9,-60 L-9,-6" style={{ ...stroke('deckLine', 0.8), opacity: 0.6 }} />
      <text
        lang="ja"
        x={0}
        y={-52}
        textAnchor="middle"
        style={{ fontSize: 13, fill: 'var(--g-ink)', writingMode: 'vertical-rl', fontFamily: 'var(--font-kanji)' }}
        pointerEvents="none"
      >
        東海道
      </text>
      <path d="M-4,-14 L10,-14 M5,-18 L10,-14 L5,-10" style={stroke('red', 1.6)} />
    </g>
  );
}
