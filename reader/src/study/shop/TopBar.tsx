import { useEffect, useRef, useState } from 'react';

import { DAILY_CAP } from '../../shop/coins';
import { openShop, usePreview, useShopPane } from './shopUi';
import { useShopContext } from './ShopProvider';

const nf = new Intl.NumberFormat('en');

/** An Edo copper coin, 文: round, with a square hole. Drawn small, in the amber the app already uses for guidance. */
export function Coin({ size = 18 }: { size?: number }) {
  return (
    <svg className="coin" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="var(--amber)" stroke="var(--text-secondary)" strokeWidth="1.2" />
      <rect x="8.4" y="8.4" width="7.2" height="7.2" fill="var(--surface)" stroke="var(--text-secondary)" strokeWidth="1" />
    </svg>
  );
}

/** What the badge's hover says: "Today 64 / 100 文 · reviews 52, saved lines 6, known words 6". */
export function coinTooltip(today: { total: number; counts: { reviews: number; practice: number; dailies: number; savedLines: number; knownWords: number } } | null): string {
  if (!today) return `Today 0 / ${DAILY_CAP} 文`;
  const parts = [
    ['reviews', today.counts.reviews],
    ['practice', today.counts.practice],
    ['dailies', today.counts.dailies],
    ['saved lines', today.counts.savedLines],
    ['known words', today.counts.knownWords],
  ]
    .filter(([, n]) => (n as number) > 0)
    .map(([label, n]) => `${label} ${n}`);
  return `Today ${today.total} / ${DAILY_CAP} 文${parts.length ? ` · ${parts.join(', ')}` : ''}`;
}

/**
 * The coin badge, always visible at the top right of Study: `◎ 1,240`. A click opens the shop. It never animates during
 * a review; after a session it ticks up once (Reduce Motion: it just changes).
 */
export function CoinBadge() {
  const { coins } = useShopContext();
  const balance = coins?.balance ?? null;
  const last = useRef<number | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (balance === null) return;
    if (last.current !== null && balance > last.current) setTick((n) => n + 1);
    last.current = balance;
  }, [balance]);

  if (balance === null) return null;
  const tooltip = coinTooltip(coins?.today ?? null);
  return (
    <button className="coin-badge" title={tooltip} aria-label={`Shop. ${nf.format(balance)} 文. ${tooltip}`} onClick={openShop}>
      <Coin />
      <span key={tick} className={tick > 0 ? 'coin-count tick' : 'coin-count'}>
        {nf.format(balance)}
      </span>
    </button>
  );
}

/** "Trying 藍 · Keep trying · Back to mine · Esc": the bar over all of Study while a theme, cursor or paper is tried. */
function PreviewBar() {
  const trying = usePreview((s) => s.trying);
  if (!trying) return null;
  return (
    <div className="preview-bar" role="status">
      <span>
        Trying <b lang="ja">{trying.name}</b>
      </span>
      <button className="link" onClick={() => useShopPane.getState().set(false)}>
        Keep trying
      </button>
      <button className="link" onClick={() => usePreview.getState().end()}>
        Back to mine
      </button>
      <span className="muted">
        <kbd>Esc</kbd>
      </span>
    </div>
  );
}

/** The strip at the top of Study's main pane: the preview bar on the left, the coin badge on the right. */
export function TopBar() {
  return (
    <div className="topbar">
      <PreviewBar />
      <CoinBadge />
    </div>
  );
}
