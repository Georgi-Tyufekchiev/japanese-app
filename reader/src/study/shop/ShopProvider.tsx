import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { getJourneyFacts } from '@/services/db/garden';
import { getTodayPlan } from '@/services/db/today';
import { legsWalked } from '@/utils/journey';

import { coinStatus, loadCoinFacts, type CoinStatus } from '../../shop/coinFacts';
import { effectiveLook, applyLook, mirrorLook } from '../../shop/look';
import { useShop } from '../../shop/store';
import { useDataStore } from '../dataStore';
import { ShopToast } from './ShopToast';
import { usePreview, useSessions } from './shopUi';
import type { CoinFacts } from '../../shop/coins';

interface ShopData {
  facts: CoinFacts;
  /** Legs walked: how far the stall's stock has arrived. */
  leg: number;
}

/** What the badge, the pane and Data need: coins from the history, how far Tama has walked, what was bought. */
export interface ShopContextValue {
  /** Null until the first load; the shop then shows nothing rather than a wrong balance. */
  coins: CoinStatus | null;
  leg: number;
  /** False until `chrome.storage` has been read. */
  storeLoaded: boolean;
}

const ShopContext = createContext<ShopContextValue>({ coins: null, leg: 0, storeLoaded: false });

export const useShopContext = (): ShopContextValue => useContext(ShopContext);

async function loadShopData(): Promise<ShopData> {
  const now = new Date();
  const plan = await getTodayPlan(now);
  const [facts, journey] = await Promise.all([loadCoinFacts(), getJourneyFacts(now, plan)]);
  return { facts, leg: legsWalked(journey.studyDaysBefore) };
}

/**
 * Loads the shop's facts (docs/pc-shop.md 2.5: recomputed on load, after each session and after a merge; held still
 * while a session is open) and its saved state, and puts the bought look on Study. Wrap what is shown once the
 * database is ready.
 */
export function ShopProvider({ children }: { children: ReactNode }) {
  const revision = useDataStore((s) => s.revision);
  const sessions = useSessions((s) => s.open);
  const [visible, setVisible] = useState(0);
  const [data, setData] = useState<ShopData | null>(null);
  const shop = useShop((s) => s.shop);
  const storeLoaded = useShop((s) => s.loaded);
  const trying = usePreview((s) => s.trying);

  useEffect(() => {
    void useShop.getState().load();
  }, []);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setVisible((v) => v + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // Not while a session is open: the badge never moves mid-review, and ticks up once when the last session closes.
  useEffect(() => {
    if (sessions > 0) return;
    let active = true;
    loadShopData().then(
      (next) => active && setData(next),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [revision, visible, sessions]);

  // What the learner chose is the look, with a preview over it. The mirror is written only once the shop has loaded,
  // or the empty state would wipe the first-paint cache.
  useEffect(() => {
    if (!storeLoaded) return;
    mirrorLook(shop.choices);
  }, [storeLoaded, shop.choices]);
  useEffect(() => {
    if (!storeLoaded && !trying) return;
    applyLook(effectiveLook(shop.choices, trying));
  }, [storeLoaded, shop.choices, trying]);

  // Esc ends a preview before anything else takes it (docs/pc-shop.md 3).
  useEffect(() => {
    if (!trying) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      usePreview.getState().end();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [trying]);

  const coins = useMemo(() => (data ? coinStatus(data.facts, shop.purchases) : null), [data, shop.purchases]);
  const value = useMemo(() => ({ coins, leg: data?.leg ?? 0, storeLoaded }), [coins, data, storeLoaded]);

  return (
    <ShopContext.Provider value={value}>
      {children}
      <ShopToast />
    </ShopContext.Provider>
  );
}
