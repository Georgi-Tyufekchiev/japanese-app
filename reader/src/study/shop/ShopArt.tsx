import { localDateString } from '@/services/srs/dates';
import { seasonFor } from '@/utils/garden';

import { paletteVars } from '../garden/palette';
import { SHOP_KOI } from '../garden/art/Pond';
import { GardenItem, hasItemArt, ITEM_VIEW } from '../garden/art/ShopItems';
import { BasketVariant } from '../garden/art/Stall';
import { TamaHat, TamaNeck, YukiWear } from '../garden/art/Wear';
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
  if (item.kind === 'wear' && item.wear) return <WearIcon item={item} />;
  if (item.kind === 'garden' || item.kind === 'wear') return <GardenIcon item={item} />;
  return <span className="shop-art tile" aria-hidden="true" />;
}

/** A garden item, a basket or a toy drawn small, in the garden's colours (the palette variables live on the scroll). */
function GardenIcon({ item }: { item: ShopItem }) {
  const vars = paletteVars(seasonFor(localDateString(new Date()))) as React.CSSProperties;
  const koi = SHOP_KOI[item.id];
  return (
    <span className="shop-art tile wide" aria-hidden="true" style={vars}>
      {koi ? (
        <svg viewBox="-24 -12 44 24" width={48} height={26}>
          <path d="M-13,0 L-20,-5 L-18,0 L-20,5 Z" style={{ fill: koi.patch }} />
          <path d="M-13,0 C-7,-5.5 6,-5.5 12,0 C6,5.5 -7,5.5 -13,0 Z" style={{ fill: koi.body, stroke: 'var(--g-ink)', strokeWidth: 0.6 }} />
          <ellipse cx={8.5} cy={-1} rx={2.6} ry={2} style={{ fill: koi.head }} />
        </svg>
      ) : item.fits?.includes('basket') ? (
        <svg viewBox="-52 -22 104 58" width={52} height={30}>
          <g transform="translate(-200,-342)">
            <BasketVariant id={item.id} occupant={null} awayNote={false} />
          </g>
        </svg>
      ) : hasItemArt(item.id) ? (
        <svg viewBox={ITEM_VIEW[item.id]} width={52} height={40}>
          <GardenItem id={item.id} season={seasonFor(localDateString(new Date()))} />
        </svg>
      ) : null}
    </span>
  );
}

/** The piece alone, drawn as it is on the figure (the garden's palette variables live on the scroll, so set them here). */
function WearIcon({ item }: { item: ShopItem }) {
  const vars = paletteVars(seasonFor(localDateString(new Date()))) as React.CSSProperties;
  const view = item.wear === 'tamaHead' ? '-26 -72 52 30' : item.wear === 'tamaNeck' ? '-18 -34 36 26' : item.id === 'yuki-haramaki' ? '-20 -16 40 16' : '-16 -28 32 20';
  return (
    <span className="shop-art tile" aria-hidden="true" style={vars}>
      <svg viewBox={view} width={44} height={36}>
        {item.wear === 'tamaNeck' && <TamaNeck item={item.id} pose="sit" />}
        {item.wear === 'tamaHead' && <TamaHat item={item.id} pose="sit" />}
        {item.wear === 'yukiNeck' && <YukiWear item={item.id} pose="sit" />}
      </svg>
    </span>
  );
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
