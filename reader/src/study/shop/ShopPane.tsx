import { useEffect, useMemo, useRef, useState } from 'react';

import { itemById, STATIC_SLOTS, type ChoiceKey, type ShopItem, type SlotKind, type WearSlot } from '../../shop/catalogue';
import type { ShopState } from '../../shop/shopFile';
import type { Season } from '@/utils/garden';
import { seasonFor } from '@/utils/garden';
import { localDateString } from '@/services/srs/dates';

import { arriving, inStall } from '../../shop/stock';
import { canBuy, useShop } from '../../shop/store';
import { PREVIEW_POSES } from '../../shop/wearing';
import { navigate } from '../nav';
import { slotPositions, type ScrollLayout } from '../garden/layout';
import { fittingSlots, previewSlot } from '../garden/slotChoice';
import { Coin } from './TopBar';
import { PaperSample, ShopArt } from './ShopArt';
import { isBuilt, useArranging, useCameraRequest, usePreview, useTamaHere, useToast } from './shopUi';
import { useShopContext } from './ShopProvider';

const nf = new Intl.NumberFormat('en');
type Tab = 'garden' | 'wear' | 'study' | 'yours';
const TAB_LIST: { id: Tab; glyph: string; label: string }[] = [
  { id: 'garden', glyph: '庭', label: 'Garden' },
  { id: 'wear', glyph: '猫', label: 'Tama & Yuki' },
  { id: 'study', glyph: '書斎', label: 'Study' },
  { id: 'yours', glyph: '蔵', label: 'Yours' },
];

const SEASONS: { id: Season; glyph: string; label: string }[] = [
  { id: 'spring', glyph: '春', label: 'Spring' },
  { id: 'summer', glyph: '夏', label: 'Summer' },
  { id: 'autumn', glyph: '秋', label: 'Autumn' },
  { id: 'winter', glyph: '冬', label: 'Winter' },
];

/** A set of things of one kind, of which one is in use (a theme) or worn (the neck): how it reads and how it is set. */
interface Group {
  id: string;
  title: string;
  tab: 'garden' | 'wear' | 'study';
  match: (item: ShopItem) => boolean;
  current: (shop: ShopState) => string | undefined;
  set: (id: string | undefined) => void;
  /** The free default, or "nothing", always there (not for things that are placed in the garden). */
  none?: { name: string; english: string };
  verbs: { use: string; inUse: string; off?: string };
}

const choice = (key: Exclude<ChoiceKey, 'prints' | 'sound'>, title: string, none: Group['none']): Group => ({
  id: key,
  title,
  tab: 'study',
  match: (item) => item.kind === key,
  current: (shop) => shop.choices[key],
  set: (id) => useShop.getState().choose(key, id),
  none,
  verbs: { use: 'Use', inUse: 'In use' },
});

const worn = (slot: WearSlot, title: string): Group => ({
  id: slot,
  title,
  tab: 'wear',
  match: (item) => item.wear === slot,
  current: (shop) => shop.worn[slot],
  set: (id) => useShop.getState().wear(slot, id),
  none: { name: 'なし', english: 'nothing' },
  verbs: { use: 'Wear', inUse: 'Worn', off: 'Take off' },
});

/** Things that stand in the garden (or on the veranda): placed in a slot, not worn or chosen. */
const placed = (id: string, title: string, tab: 'garden' | 'wear', kinds: SlotKind[], kind: ShopItem['kind']): Group => ({
  id,
  title,
  tab,
  match: (item) => item.kind === kind && !item.wear && !!item.fits?.some((k) => kinds.includes(k)),
  current: () => undefined,
  set: () => undefined,
  verbs: { use: 'Place it', inUse: 'Placed' },
});

/** The free defaults are always there (docs/pc-shop.md 3.1). */
const GROUPS: Group[] = [
  placed('beds', 'Beds & path', 'garden', ['corner', 'path', 'step'], 'garden'),
  placed('pond', 'Pond', 'garden', ['shore', 'edge', 'bridge', 'koi'], 'garden'),
  placed('hill', 'Hill & gate', 'garden', ['foot', 'bench', 'gate'], 'garden'),
  placed('veranda', 'Veranda', 'garden', ['eave'], 'garden'),
  placed('basket', 'Tama’s basket', 'wear', ['basket'], 'wear'),
  placed('toys', 'Toys', 'wear', ['floor'], 'wear'),
  choice('theme', 'Themes', { name: '和紙', english: 'washi, the colours Study starts with' }),
  choice('cursor', 'Cursor', { name: '標準', english: 'the ordinary pointer' }),
  choice('paper', 'Pen paper', { name: '無地', english: 'plain, the canvas as it is' }),
  worn('tamaNeck', 'Tama · neck'),
  worn('tamaHead', 'Tama · head'),
  worn('yukiNeck', 'Yuki · neck'),
];

interface Row {
  key: string;
  index: number;
  /** Absent: the group's default ("nothing") row, in Yours. */
  item?: ShopItem;
}

/**
 * The shop (土産屋, docs/pc-shop.md 1.1): in the garden's side pane. Study's looks and what Tama and Yuki wear are on the
 * shelf now; the garden's things and the extras follow as their art lands. ←/→ tabs, ↑/↓ rows, P preview, Enter buy, Esc.
 */
export function ShopPane({ onClose, layout }: { onClose: () => void; layout: ScrollLayout | null }) {
  const { coins, leg, storeLoaded } = useShopContext();
  const shop = useShop((s) => s.shop);
  const trying = usePreview((s) => s.trying);
  const pose = usePreview((s) => s.pose);
  const tamaHere = useTamaHere((s) => s.here);
  const [tab, setTab] = useState<Tab>('garden');
  const previewSeason = usePreview((s) => s.season);
  const previewNight = usePreview((s) => s.night);
  const slots = useMemo(() => (layout ? slotPositions(layout) : []), [layout]);
  const today = seasonFor(localDateString(new Date()));
  const [confirming, setConfirming] = useState<string | null>(null);
  const [focused, setFocused] = useState(0);
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  const balance = coins?.balance ?? 0;

  const owned = useMemo(() => new Set(shop.purchases.map((p) => p.item)), [shop.purchases]);
  const stall = useMemo(() => inStall(leg).filter(isBuilt), [leg]);
  // Yours lists everything owned that can be shown, even stock from a station this PC's journey hasn't reached (a shop file).
  const yours = useMemo(() => shop.purchases.map((p) => itemById(p.item)).filter((i): i is ShopItem => !!i && isBuilt(i)), [shop.purchases]);
  const coming = useMemo(() => arriving(leg).filter((a) => isBuilt(a.item) && (tab === 'yours' || GROUPS.some((g) => g.tab === tab && g.match(a.item)))), [leg, tab]);
  const waiting = shop.purchases.filter((p) => {
    const item = itemById(p.item);
    return item && !isBuilt(item);
  }).length;

  // What each group of this tab shows: the stall's items on the shelf tabs, and what is owned (with the default) in Yours.
  const sections = useMemo(() => {
    let index = 0;
    const visible = GROUPS.filter((g) => tab === 'yours' || g.tab === tab);
    return visible.map((group) => {
      const items = (tab === 'yours' ? yours : stall).filter(group.match);
      const list: Row[] = [
        ...(tab === 'yours' && group.none ? [{ key: `${group.id}:none`, index: index++ }] : []),
        ...items.map((item) => ({ key: item.id, item, index: index++ })),
      ];
      return { group, rows: list };
    });
  }, [tab, stall, yours]);
  const rowCount = sections.reduce((n, s) => n + s.rows.length, 0);

  // Opening the shop shows the stock that has arrived; the 新入荷 tag goes away.
  useEffect(() => {
    if (storeLoaded) useShop.getState().markSeen(leg);
  }, [storeLoaded, leg]);

  // The keys (←/→, ↑/↓, P, Enter) work from the pane: opening it, or changing tab, puts the focus on the first row.
  useEffect(() => {
    rows.current[0]?.focus({ preventScroll: true });
  }, [tab]);

  // After Buy or Use the clicked button is gone or disabled and the focus would fall to the page, taking the keys with it.
  const focusedRow = useRef(0);
  focusedRow.current = focused;
  const refocus = () => requestAnimationFrame(() => rows.current[focusedRow.current]?.focus({ preventScroll: true }));
  const moveFocus = (to: number) => {
    const next = Math.max(0, Math.min(rowCount - 1, to));
    setFocused(next);
    rows.current[next]?.focus();
  };

  const buy = (item: ShopItem) => {
    if (useShop.getState().buy(item, balance, leg) === 'ok') useToast.getState().show(item.id);
    setConfirming(null);
    refocus();
  };
  const togglePreview = (item: ShopItem) => {
    if (trying?.id === item.id) return usePreview.getState().end();
    usePreview.getState().start(item);
    // The camera finds Tama (the hat is for the road, at the gate) or Yuki (on the veranda's side).
    if (item.wear) navigate({ section: 'garden', place: item.wear === 'tamaHead' ? 'gate' : 'veranda' });
    // A garden item: the camera flies to its slot (docs/pc-shop.md 3).
    const slot = item.fits ? previewSlot(item, slots, useShop.getState().shop.placements) : null;
    if (slot) useCameraRequest.getState().flyTo(slot.x);
  };
  /** Place an owned item: straight into its slot when only one fits, else the scroll arranges and the learner picks. */
  const place = (item: ShopItem) => {
    const fits = fittingSlots(item, slots);
    if (fits.length === 1) useShop.getState().place(fits[0].id, item.id);
    else {
      useArranging.getState().start(item.id);
      // Show where it can go: its own slot if it is placed, else the first that fits.
      const here = fits.find((slot) => shop.placements[slot.id] === item.id) ?? fits[0];
      if (here) useCameraRequest.getState().flyTo(here.x);
    }
    refocus();
  };
  const slotOf = (item: ShopItem): string | undefined => Object.keys(shop.placements).find((id) => shop.placements[id] === item.id);
  const slotLabel = (id: string) => STATIC_SLOTS.find((x) => x.id === id)?.label ?? 'Far corner of the bed';
  const rowAt = (index: number): Row | undefined => sections.flatMap((s) => s.rows).find((r) => r.index === index);
  const switchTab = (next: Tab) => {
    setTab(next);
    setFocused(0);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const onButton = (event.target as HTMLElement).closest('button') !== null;
    const row = rowAt(focused);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const at = TAB_LIST.findIndex((t) => t.id === tab);
      switchTab(TAB_LIST[(at + (event.key === 'ArrowRight' ? 1 : TAB_LIST.length - 1)) % TAB_LIST.length].id);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveFocus(focused + (event.key === 'ArrowDown' ? 1 : -1));
    } else if ((event.key === 'p' || event.key === 'P') && !onButton && row?.item) {
      togglePreview(row.item);
    } else if (event.key === 'Enter' && !onButton && tab !== 'yours' && row?.item) {
      if (!owned.has(row.item.id) && canBuy(shop, row.item, balance, leg) === 'ok') setConfirming(row.item.id);
    } else if (event.key === 'Escape' && confirming) {
      // Not the pane: the confirm closes first (a preview was already ended in the capture phase).
      event.stopPropagation();
      setConfirming(null);
      refocus();
    }
  };

  const renderRow = (group: Group, row: Row) => {
    const { item } = row;
    const using = group.current(shop);
    const have = !!item && owned.has(item.id);
    const inUse = (item?.id ?? undefined) === using;
    const check = item ? canBuy(shop, item, balance, leg) : 'ok';
    const compact = tab === 'yours';
    const name = item ? item.name : (group.none?.name ?? '');
    const english = item ? item.english : (group.none?.english ?? '');
    const placeable = !!item?.fits;
    const at = item ? slotOf(item) : undefined;
    const useButton = (
      <button
        className="button small"
        disabled={inUse && !group.verbs.off}
        onClick={() => {
          group.set(inUse ? undefined : item?.id);
          refocus();
        }}
      >
        {inUse ? (group.verbs.off ?? group.verbs.inUse) : (item ? group.verbs.use : (group.verbs.off ?? group.verbs.use))}
      </button>
    );
    return (
      <li
        key={row.key}
        ref={(el) => {
          rows.current[row.index] = el;
        }}
        tabIndex={row.index === focused ? 0 : -1}
        className={`shop-row${compact ? ' compact' : ''}${item && trying?.id === item.id ? ' trying' : ''}`}
        aria-label={item ? `${item.name}, ${item.english}, ${have ? 'yours' : `${nf.format(item.price)} 文`}` : `${group.none?.name ?? ''}, ${group.none?.english ?? ''}`}
        onFocus={() => setFocused(row.index)}
      >
        {item ? <ShopArt item={item} /> : <span className="shop-art tile" aria-hidden="true" />}
        <div className="shop-info">
          <p className="shop-name">
            <span lang="ja">{name}</span> <span className="muted">{english}</span>
          </p>
          {item && !compact && <p className="muted shop-story">{item.story}</p>}
          {item?.seasons && (
            <p className="muted shop-story">
              <span lang="ja">✿</span> shows in {item.seasons.map((x) => SEASONS.find((q) => q.id === x)?.label.toLowerCase()).join(' and ')}
              {item.offSeasonNormal ? '; the rest of the year the usual look' : ''}
            </p>
          )}
          {at && <p className="muted shop-story">Placed: {slotLabel(at)}</p>}
          {item && confirming === item.id && (
            <p className="shop-confirm">
              Buy <span lang="ja">{item.name}</span> for {nf.format(item.price)} 文?{' '}
              <button className="button small" autoFocus onClick={() => buy(item)}>
                Buy
              </button>{' '}
              <button
                className="button small outline"
                onClick={() => {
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
          {!compact && item && <span className="shop-price">{have ? 'Yours' : `${nf.format(item.price)} 文`}</span>}
          {!compact && item && !have && check === 'too-dear' && <span className="muted shop-short">{nf.format(item.price - balance)} to go</span>}
          <span className="shop-actions">
            {item && (
              <button className="button small outline" aria-pressed={trying?.id === item.id} onClick={() => togglePreview(item)}>
                {trying?.id === item.id ? 'Stop trying' : 'Preview'}
              </button>
            )}
            {have && placeable && item ? (
              <>
                <button className="button small" onClick={() => place(item)}>
                  {at ? 'Move' : 'Place it'}
                </button>
                {at && (
                  <button
                    className="button small outline"
                    onClick={() => {
                      useShop.getState().putAway(at);
                      refocus();
                    }}
                  >
                    Put away
                  </button>
                )}
              </>
            ) : have || !item ? (
              useButton
            ) : (
              <button className="button small" disabled={check !== 'ok'} onClick={() => setConfirming(confirming === item.id ? null : item.id)}>
                Buy
              </button>
            )}
          </span>
        </div>
      </li>
    );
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
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`shop-tab${tab === t.id ? ' on' : ''}`} onClick={() => switchTab(t.id)}>
            <span lang="ja">{t.glyph}</span> {t.label}
          </button>
        ))}
      </div>

      {coins === null && tab !== 'yours' && <p className="muted">Counting your coins…</p>}
      {tab !== 'yours' && trying?.kind === 'paper' && <PaperSample />}
      {trying?.fits && (
        <div className="shop-poses" role="group" aria-label="Season and time to see it in">
          {SEASONS.map((x) => (
            <button
              key={x.id}
              className="tool"
              aria-pressed={(previewSeason ?? today) === x.id}
              title={x.label}
              onClick={() => usePreview.getState().setSeason(x.id)}
            >
              <span lang="ja">{x.glyph}</span>
            </button>
          ))}
          <button className="tool" aria-pressed={previewNight !== true} onClick={() => usePreview.getState().setNight(false)}>
            Day
          </button>
          <button className="tool" aria-pressed={previewNight === true} onClick={() => usePreview.getState().setNight(true)}>
            Night
          </button>
        </div>
      )}
      {tab !== 'yours' && trying?.wear && (
        <div className="shop-poses" role="group" aria-label="Pose to try it in">
          {PREVIEW_POSES.map((p) => (
            <button
              key={p.id}
              className="tool"
              aria-pressed={(pose ?? (trying.wear === 'tamaHead' ? 'road' : null)) === p.id}
              onClick={() => usePreview.getState().setPose(p.id)}
            >
              {p.label}
            </button>
          ))}
          {!tamaHere && <p className="muted">Tama is out on the road today; the preview shows when Tama is home.</p>}
        </div>
      )}

      {sections.map(({ group, rows: list }) =>
        list.length === 0 ? null : (
          <section key={group.id} className="shop-group">
            <h3 className="section-title">{group.title}</h3>
            <ul className="shop-rows">{list.map((row) => renderRow(group, row))}</ul>
          </section>
        ),
      )}
      {tab === 'yours' && yoursEmpty(sections) && <p className="muted">Nothing bought yet.</p>}

      {coming.length > 0 && tab !== 'yours' && (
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
      {tab === 'yours' && waiting > 0 && (
        <p className="muted">
          {waiting} {waiting === 1 ? 'thing' : 'things'} you own will show once the garden can hold {waiting === 1 ? 'it' : 'them'}.
        </p>
      )}
    </aside>
  );
}

/** In Yours with only the default rows: nothing owned yet. */
function yoursEmpty(sections: { rows: Row[] }[]): boolean {
  return sections.every((s) => s.rows.every((r) => !r.item));
}
