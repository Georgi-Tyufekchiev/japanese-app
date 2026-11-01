import { CURSORS, PAPER_TEXTURES, themeSet, type CursorId, type PaperId, type SurfaceTokens } from '../../shop/themes';
import type { ShopItem } from '../../shop/catalogue';

/** The image inside a cursor's CSS value (`url("data:…") x y, auto`), to show it in a tile. */
function cursorImage(id: CursorId): string {
  return /^url\("(.*)"\)/.exec(CURSORS[id])?.[1] ?? '';
}

function Swatch({ tokens }: { tokens: SurfaceTokens }) {
  return (
    <span className="swatch" style={{ background: tokens.background, borderColor: tokens.border }}>
      <span className="swatch-card" style={{ background: tokens.surface, borderColor: tokens.border }}>
        <span className="swatch-line" style={{ background: tokens.text }} />
        <span className="swatch-line short" style={{ background: tokens.textSecondary }} />
      </span>
    </span>
  );
}

/** A small picture of an item for its row: a theme's light and dark paper, a cursor, a paper's texture. */
export function ShopArt({ item }: { item: ShopItem }) {
  if (item.kind === 'theme') {
    const set = themeSet(item.id);
    if (!set) return <span className="shop-art" />;
    return (
      <span className="shop-art pair" aria-hidden="true">
        <Swatch tokens={set.light} />
        <Swatch tokens={set.dark} />
      </span>
    );
  }
  if (item.kind === 'cursor') {
    return (
      <span className="shop-art tile" aria-hidden="true">
        <img src={cursorImage(item.id as CursorId)} width={32} height={32} alt="" />
      </span>
    );
  }
  if (item.kind === 'paper') {
    return <span className="shop-art tile paper" style={{ backgroundImage: PAPER_TEXTURES[item.id as PaperId] }} aria-hidden="true" />;
  }
  return <span className="shop-art tile" aria-hidden="true" />;
}

/** Strokes drawing themselves on the paper being tried, as the pen canvas will show them. */
export function PaperSample() {
  return (
    <div className="paper-sample" aria-label="Sample of the paper under a few strokes">
      <svg viewBox="0 0 109 109" width="160" height="160" aria-hidden="true">
        <g className="grid-lines">
          <line x1="54.5" y1="0" x2="54.5" y2="109" />
          <line x1="0" y1="54.5" x2="109" y2="54.5" />
        </g>
        <g className="ink sample-strokes" strokeWidth="4.5">
          <path d="M24 30 C44 27 66 27 86 30" pathLength="1" />
          <path d="M32 56 C48 53 64 53 78 56" pathLength="1" />
          <path d="M18 84 C42 80 70 80 92 84" pathLength="1" />
        </g>
      </svg>
    </div>
  );
}
