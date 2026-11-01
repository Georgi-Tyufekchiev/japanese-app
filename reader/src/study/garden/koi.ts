/**
 * The pond's koi (docs/pc-garden.md 3.4): one per 100 known words, up to twelve, each with a fixed colour by index.
 * Pure and seeded so it is tested without a DOM; the drawing moves them each frame with `stepKoi`.
 */
export const MAX_KOI = 12;

/** The water the koi may swim in, in the pond's own coordinates (the pond's centre and half-axes). */
export const POND_WATER = { cx: 162, cy: 478, rx: 112, ry: 46 };

export function koiCount(knownWords: number): number {
  return Math.min(MAX_KOI, Math.max(0, Math.floor(knownWords / 100)));
}

/** Koi by index, fixed: body is always white; the patch and the head colour vary, as do the tail. */
export const KOI_STYLES: { patch: string; head: string }[] = [
  { patch: '#D9733F', head: '#D9733F' },
  { patch: '#D9A441', head: '#F4EFE6' },
  { patch: '#4A423A', head: '#D9733F' },
  { patch: '#D9733F', head: '#F4EFE6' },
  { patch: '#C2493F', head: '#C2493F' },
  { patch: '#4A423A', head: '#F4EFE6' },
  { patch: '#D9A441', head: '#D9A441' },
  { patch: '#D9733F', head: '#4A423A' },
  { patch: '#8E9BB0', head: '#F4EFE6' },
  { patch: '#C2493F', head: '#F4EFE6' },
  { patch: '#D9A441', head: '#D9733F' },
  { patch: '#4A423A', head: '#4A423A' },
];

export interface KoiState {
  x: number;
  y: number;
  heading: number;
  tx: number;
  ty: number;
  /** Seconds until a new wandering target. */
  wait: number;
  /** Seconds left of swimming to a click's ripple. */
  drawn: number;
  /** Phase of the tail's sway. */
  phase: number;
}

const inWater = (x: number, y: number, scale = 1) =>
  ((x - POND_WATER.cx) / (POND_WATER.rx * scale)) ** 2 + ((y - POND_WATER.cy) / (POND_WATER.ry * scale)) ** 2 <= 1;

/** A fixed place in the water for koi `index` (golden-angle spiral), so a reload starts them where they were. */
export function startKoi(index: number): KoiState {
  const angle = index * 2.399963;
  const r = Math.sqrt((index + 0.5) / MAX_KOI) * 0.8;
  const x = POND_WATER.cx + Math.cos(angle) * POND_WATER.rx * r;
  const y = POND_WATER.cy + Math.sin(angle) * POND_WATER.ry * r;
  return { x, y, heading: angle + Math.PI / 2, tx: x, ty: y, wait: 0, drawn: 0, phase: index * 1.7 };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function pickTarget(k: KoiState, rand: () => number) {
  const angle = rand() * Math.PI * 2;
  const r = Math.sqrt(rand()) * 0.85;
  k.tx = POND_WATER.cx + Math.cos(angle) * POND_WATER.rx * r;
  k.ty = POND_WATER.cy + Math.sin(angle) * POND_WATER.ry * r;
  k.wait = 3 + rand() * 5;
}

/** Moves one koi on by `dt` seconds: turn toward the target, swim, and stay inside the water. Mutates `k`. */
export function stepKoi(k: KoiState, dt: number, rand: () => number): void {
  k.phase += dt * 6;
  if (k.drawn > 0) k.drawn = Math.max(0, k.drawn - dt);
  k.wait -= dt;
  const dx = k.tx - k.x;
  const dy = k.ty - k.y;
  const arrived = Math.hypot(dx, dy) < 8;
  if (k.wait <= 0 || (arrived && k.drawn <= 0)) pickTarget(k, rand);
  const diff = wrap(Math.atan2(k.ty - k.y, k.tx - k.x) - k.heading);
  const turn = 1.8 * dt;
  k.heading += Math.max(-turn, Math.min(turn, diff));
  const speed = arrived && k.drawn > 0 ? 2 : k.drawn > 0 ? 30 : 13;
  k.x += Math.cos(k.heading) * speed * dt;
  k.y += Math.sin(k.heading) * speed * dt;
  if (!inWater(k.x, k.y)) {
    // Past the edge: put it back just inside and turn it toward the middle.
    const back = Math.atan2(POND_WATER.cy - k.y, POND_WATER.cx - k.x);
    k.heading += wrap(back - k.heading) * Math.min(1, 4 * dt);
    const pull = 0.97;
    k.x = POND_WATER.cx + (k.x - POND_WATER.cx) * pull;
    k.y = POND_WATER.cy + (k.y - POND_WATER.cy) * pull;
  }
}

/** A click on the water: the `count` nearest koi swim to it for a few seconds. */
export function drawKoi(koi: KoiState[], x: number, y: number, count = 3): void {
  const tx = Math.max(POND_WATER.cx - POND_WATER.rx * 0.9, Math.min(POND_WATER.cx + POND_WATER.rx * 0.9, x));
  const ty = Math.max(POND_WATER.cy - POND_WATER.ry * 0.85, Math.min(POND_WATER.cy + POND_WATER.ry * 0.85, y));
  [...koi]
    .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
    .slice(0, count)
    .forEach((k) => {
      k.tx = tx;
      k.ty = ty;
      k.drawn = 6;
      k.wait = 8;
    });
}

/** Which word the learner's koi stands for: koi 0 is the 100th known word. */
export function koiWord(index: number): number {
  return (index + 1) * 100;
}

/** Whether a point (pond coordinates) is on the water, for clicks. */
export function onWater(x: number, y: number): boolean {
  return inWater(x, y, 1.1);
}
