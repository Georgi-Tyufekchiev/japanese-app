import { useEffect, useMemo, useRef, useState } from 'react';

import { choiceKey, itemById, itemsOfTab, type ChoiceKey, type ShopItem } from '../../shop/catalogue';
import { arriving, inStall } from '../../shop/stock';
import { canBuy, useShop } from '../../shop/store';
import { Coin } from './TopBar';
import { PaperSample, ShopArt } from './ShopArt';
import { isBuilt, usePreview, useToast } from './shopUi';
import { useShopContext } from './ShopProvider';

const nf = new Intl.NumberFormat('en');
type Tab = 'study' | 'yours';
const TAB_LIST: { id: Tab; glyph: string; label: string }[] = [
  { id: 'study', glyph: '書斎', label: 'Study' },
  { id: 'yours', glyph: '蔵', label: 'Yours' },
];

/** The free defaults, always there (docs/pc-shop.md 3.1). */
const DEFAULTS: Record<'theme' | 'cursor' | 'paper', { name: string; english: string }> = {
  theme: { name: '和紙', english: 'washi, the colours Study starts with' },
  cursor: { name: '標準', english: 'the ordinary pointer' },
  paper: { name: '無地', english: 'plain, the canvas as it is' },
};
const KIND_TITLE: Record<'theme' | 'cursor' | 'paper', string> = { theme: 'Themes', cursor: 'Cursor', paper: 'Pen paper' };
const STUDY_KINDS = ['theme', 'cursor', 'paper'] as const;

/**
 * The shop (土産屋, docs/pc-shop.md 1.1): in the garden's side pane. Study's themes, cursors and papers are on the shelf
 * now; the garden, Tama and the extras follow as their art lands. ←/→ tabs, ↑/↓ rows, P preview, Enter buy, Esc.
 */
export function ShopPane({ onClose }: { onClose: () => void }) {
  const { coins, leg, storeLoaded } = useShopContext();
  const shop = useShop((s) => s.shop);
  const trying = usePreview((s) => s.trying);
  const [tab, setTab] = useState<Tab>('study');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [focused, setFocused] = useState(0);
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  const balance = coins?.balance ?? 0;

  const owned = useMemo(() => new Set(shop.purchases.map((p) => p.item)), [shop.purchases]);
  const stall = useMemo(() => inStall(leg).filter(isBuilt), [leg]);
  const shelf = useMemo(() => itemsOfTab('study', stall), [stall]);
  const yours = useMemo(() => shop.purchases.map((p) => itemById(p.item)).filter((i): i is ShopItem => !!i && isBuilt(i)), [shop.purchases]);
  const coming = useMemo(() => arriving(leg).filter((a) => isBuilt(a.item)), [leg]);
  const waiting = shop.purchases.filter((p) => {
    const item = itemById(p.item);
    return item && !isBuilt(item);
  }).length;

  // Opening the shop shows the stock that has arrived; the 新入荷 tag goes away.
  useEffect(() => {
    if (storeLoaded) useShop.getState().markSeen(leg);
  }, [storeLoaded, leg]);

  // The keys (←/→, ↑/↓, P, Enter) work from the pane: opening it, or changing tab, puts the focus on the first row.
  useEffect(() => {
    rows.current[0]?.focus({ preventScroll: true });
  }, [tab]);

  const rowCount = tab === 'study' ? shelf.length : yours.length + STUDY_KINDS.length;
  const moveFocus = (to: number) => {
    const next = Math.max(0, Math.min(rowCount - 1, to));
    setFocused(next);
    rows.current[next]?.focus();
  };

  // After Buy or Use the clicked button is gone or disabled and the focus would fall to the page, taking the keys with it.
  const focusedRow = useRef(0);
  focusedRow.current = focused;
  const refocus = () => requestAnimationFrame(() => rows.current[focusedRow.current]?.focus({ preventScroll: true }));
  const choose = (key: ChoiceKey, itemId: string | undefined) => {
    useShop.getState().choose(key, itemId);
    refocus();
  };
  const buy = (item: ShopItem) => {
    if (useShop.getState().buy(item, balance, leg) === 'ok') useToast.getState().show(item.id);
    setConfirming(null);
    refocus();
  };
  const togglePreview = (item: ShopItem) => (trying?.id === item.id ? usePreview.getState().end() : usePreview.getState().start(item));

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const onButton = (event.target as HTMLElement).closest('button') !== null;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      setTab(tab === 'study' ? 'yours' : 'study');
      setFocused(0);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveFocus(focused + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (tab === 'study' && (event.key === 'p' || event.key === 'P') && !onButton) {
      const item = shelf[focused];
      if (item) togglePreview(item);
    } else if (tab === 'study' && event.key === 'Enter' && !onButton) {
      const item = shelf[focused];
      if (item && !owned.has(item.id) && canBuy(shop, item, balance, leg) === 'ok') setConfirming(item.id);
    } else if (event.key === 'Escape' && confirming) {
      // Not the pane: the confirm closes first (a preview was already ended in the capture phase).
      event.stopPropagation();
      setConfirming(null);
      refocus();
    }
  };

  return (
    <aside className="card garden-pane shop-pane" aria-label="The shop" onKeyDown={onKeyDown}>
      <button className="link garden-pane-close" onClick={onClose} aria-label="Close the shop">
        ×
      </button>
      <header className="shop-head">
        <h2 lang="ja">土産屋</h2>
        <span className="muted">the shop</span>
        <span className="shop-balance" aria-label={`${nf.format(balance)} 文`}>
          <Coin /> {nf.format(balance)} 文
        </span>
      </header>
      <div className="shop-tabs" role="tablist">
        {TAB_LIST.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`shop-tab${tab === t.id ? ' on' : ''}`}
            onClick={() => {
              setTab(t.id);
              setFocused(0);
            }}
          >
            <span lang="ja">{t.glyph}</span> {t.label}
          </button>
        ))}
      </div>

      {tab === 'study' && (
        <>
          {trying?.kind === 'paper' && <PaperSample />}
          {coins === null && <p className="muted">Counting your coins…</p>}
          {STUDY_KINDS.map((kind) => {
            const items = shelf.filter((item) => item.kind === kind);
            if (items.length === 0) return null;
            return (
              <section key={kind} className="shop-group">
                <h3 className="section-title">{KIND_TITLE[kind]}</h3>
                <ul className="shop-rows">
                  {items.map((item) => {
                    const index = shelf.indexOf(item);
                    const have = owned.has(item.id);
                    const check = canBuy(shop, item, balance, leg);
                    const key = choiceKey(item);
                    return (
                      <li
                        key={item.id}
                        ref={(el) => {
                          rows.current[index] = el;
                        }}
                        tabIndex={index === focused ? 0 : -1}
                        className={`shop-row${trying?.id === item.id ? ' trying' : ''}`}
                        aria-label={`${item.name}, ${item.english}, ${have ? 'yours' : `${nf.format(item.price)} 文`}`}
                        onFocus={() => setFocused(index)}
                      >
                        <ShopArt item={item} />
                        <div className="shop-info">
                          <p className="shop-name">
                            <span lang="ja">{item.name}</span> <span className="muted">{item.english}</span>
                          </p>
                          <p className="muted shop-story">{item.story}</p>
                          {confirming === item.id && (
                            <p className="shop-confirm">
                              Buy <span lang="ja">{item.name}</span> for {nf.format(item.price)} 文?{' '}
                              <button className="button small" autoFocus onClick={() => buy(item)}>
                                Buy
                              </button>{' '}
                              <button className="button small outline" onClick={() => {
                                  setConfirming(null);
                                  refocus();
                                }}
                              >
                                Not now
                              </button>
                            </p>
                          )}
                        </div>
                        <div className="shop-side">
                          <span className="shop-price">{have ? 'Yours' : `${nf.format(item.price)} 文`}</span>
                          {!have && check === 'too-dear' && <span className="muted shop-short">{nf.format(item.price - balance)} to go</span>}
                          <span className="shop-actions">
                            <button className="button small outline" aria-pressed={trying?.id === item.id} onClick={() => togglePreview(item)}>
                              {trying?.id === item.id ? 'Stop trying' : 'Preview'}
                            </button>
                            {have && key ? (
                              <button
                                className="button small"
                                disabled={shop.choices[key] === item.id}
                                onClick={() => choose(key, item.id)}
                              >
                                {shop.choices[key] === item.id ? 'In use' : 'Use'}
                              </button>
                            ) : (
                              !have && (
                                <button
                                  className="button small"
                                  disabled={check !== 'ok'}
                                  onClick={() => setConfirming(confirming === item.id ? null : item.id)}
                                >
                                  Buy
                                </button>
                              )
                            )}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {coming.length > 0 && (
            <section className="shop-group shop-coming">
              <h3 className="section-title">Arriving with the journey</h3>
              <ul className="shop-rows">
                {coming.map(({ item, from, station, legsAway }) => (
                  <li key={item.id} className="shop-row faint">
                    <ShopArt item={item} />
                    <div className="shop-info">
                      <p className="shop-name">
                        <span lang="ja">{item.name}</span> <span className="muted">{item.english}</span>
                      </p>
                      <p className="muted shop-story">
                        Comes with Tama from <span lang="ja">{from}</span> ({station}), in {legsAway} {legsAway === 1 ? 'leg' : 'legs'}.
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {tab === 'yours' && (
        <>
          {STUDY_KINDS.map((kind, groupIndex) => {
            const items = yours.filter((item) => item.kind === kind);
            const using = shop.choices[kind];
            const rowIndex = (n: number) => yours.filter((i) => STUDY_KINDS.indexOf(i.kind as (typeof STUDY_KINDS)[number]) < groupIndex).length + groupIndex + n;
            const entries: { id: string | undefined; name: string; english: string; item?: ShopItem }[] = [
              { id: undefined, ...DEFAULTS[kind] },
              ...items.map((item) => ({ id: item.id, name: item.name, english: item.english, item })),
            ];
            return (
              <section key={kind} className="shop-group">
                <h3 className="section-title">{KIND_TITLE[kind]}</h3>
                <ul className="shop-rows">
                  {entries.map((entry, n) => {
                    const index = rowIndex(n);
                    const inUse = (using ?? undefined) === entry.id;
                    return (
                      <li
                        key={entry.id ?? 'default'}
                        ref={(el) => {
                          rows.current[index] = el;
                        }}
                        tabIndex={index === focused ? 0 : -1}
                        className="shop-row compact"
                        onFocus={() => setFocused(index)}
                      >
                        {entry.item ? <ShopArt item={entry.item} /> : <span className="shop-art tile" aria-hidden="true" />}
                        <div className="shop-info">
                          <p className="shop-name">
                            <span lang="ja">{entry.name}</span> <span className="muted">{entry.english}</span>
                          </p>
                        </div>
                        <div className="shop-side">
                          <span className="shop-actions">
                            {entry.item && (
                              <button className="button small outline" onClick={() => togglePreview(entry.item!)}>
                                {trying?.id === entry.item.id ? 'Stop trying' : 'Preview'}
                              </button>
                            )}
                            <button className="button small" disabled={inUse} onClick={() => choose(kind, entry.id)}>
                              {inUse ? 'In use' : 'Use'}
                            </button>
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {waiting > 0 && (
            <p className="muted">
              {waiting} {waiting === 1 ? 'thing' : 'things'} you own will show once the garden can hold {waiting === 1 ? 'it' : 'them'}.
            </p>
          )}
        </>
      )}
    </aside>
  );
}
