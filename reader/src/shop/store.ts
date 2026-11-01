import { create } from 'zustand';
import { browser, type Browser } from 'wxt/browser';

import { CATALOGUE, choiceKey, fitsSlot, itemById, type ChoiceKey, type ShopItem, type WearSlot } from './catalogue';
import { emptyShop, mergeShops, owns, validateShop, type ShopState } from './shopFile';

/**
 * The shop's state on this PC (docs/pc-shop.md 5.1): `chrome.storage.local`, key `shop`, one store for every Study
 * tab. Never user.db, so backups, merge and sync are untouched by anything bought. Game logic (journey, garden,
 * coins) never reads this.
 *
 * The transitions below are pure (state in, state out), tested without storage; the store only keeps and saves.
 */

export const SHOP_KEY = 'shop';

export type BuyCheck = 'ok' | 'unknown' | 'owned' | 'not-yet' | 'too-dear';

/** Whether `item` can be bought now: in the stall (its station reached), not owned, and the balance covers it. */
export function canBuy(state: ShopState, item: ShopItem | undefined, balance: number, leg: number): BuyCheck {
  if (!item || !CATALOGUE.includes(item)) return 'unknown';
  if (owns(state, item.id)) return 'owned';
  if (item.station > leg) return 'not-yet';
  return item.price > balance ? 'too-dear' : 'ok';
}

const touch = (state: ShopState, at: string): ShopState => ({ ...state, updatedAt: at });

/** `record` without `key`. */
function omit<V>(record: Partial<Record<string, V>>, key: string): Record<string, V> {
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key)) as Record<string, V>;
}

/** Adds the purchase at the catalogue's price (kept with the price paid, so later price changes never alter a balance). */
export function withPurchase(state: ShopState, item: ShopItem, at: string): ShopState {
  if (owns(state, item.id)) return state;
  return touch({ ...state, purchases: [...state.purchases, { item: item.id, price: item.price, at }] }, at);
}

/** Undo (10 s after buying): the purchase never happened, and neither did any placement, wear or choice it made. */
export function withoutPurchase(state: ShopState, itemId: string, at: string): ShopState {
  if (!owns(state, itemId)) return state;
  const keep = <V extends string>(record: Record<string, V>): Record<string, V> =>
    Object.fromEntries(Object.entries(record).filter(([, id]) => id !== itemId));
  return touch(
    {
      ...state,
      purchases: state.purchases.filter((purchase) => purchase.item !== itemId),
      placements: keep(state.placements),
      worn: keep(state.worn as Record<string, string>) as ShopState['worn'],
      choices: keep(state.choices as Record<string, string>) as ShopState['choices'],
    },
    at,
  );
}

/** Puts an owned garden item in a slot it fits; the item leaves any other slot (it is one item), a taken slot swaps out. */
export function withPlacement(state: ShopState, slotId: string, itemId: string, at: string): ShopState {
  const item = itemById(itemId);
  if (!owns(state, itemId) || !item || !fitsSlot(item, slotId)) return state;
  const placements = Object.fromEntries(Object.entries(state.placements).filter(([, id]) => id !== itemId));
  placements[slotId] = itemId;
  return touch({ ...state, placements }, at);
}

/** Takes what is in a slot back to the storehouse (it stays owned). */
export function withoutPlacement(state: ShopState, slotId: string, at: string): ShopState {
  if (!(slotId in state.placements)) return state;
  return touch({ ...state, placements: omit(state.placements, slotId) }, at);
}

/** Dresses Tama or Yuki in an owned item that fits the slot, or takes the slot's item off (`itemId` undefined). */
export function withWorn(state: ShopState, slot: WearSlot, itemId: string | undefined, at: string): ShopState {
  if (itemId === undefined) {
    if (!(slot in state.worn)) return state;
    return touch({ ...state, worn: omit(state.worn, slot) as ShopState['worn'] }, at);
  }
  const item = itemById(itemId);
  if (!owns(state, itemId) || item?.wear !== slot) return state;
  return touch({ ...state, worn: { ...state.worn, [slot]: itemId } }, at);
}

/** Chooses an owned theme, cursor, paper, print edition or sound pack; undefined goes back to the free default. */
export function withChoice(state: ShopState, key: ChoiceKey, itemId: string | undefined, at: string): ShopState {
  if (itemId === undefined) {
    if (!(key in state.choices)) return state;
    return touch({ ...state, choices: omit(state.choices, key) as ShopState['choices'] }, at);
  }
  const item = itemById(itemId);
  if (!owns(state, itemId) || !item || choiceKey(item) !== key) return state;
  return touch({ ...state, choices: { ...state.choices, [key]: itemId } }, at);
}

/** Records the furthest stock the learner has seen, which clears the 新入荷 tag. Not a change to what they own. */
export function withSeenStock(state: ShopState, station: number): ShopState {
  return station > state.seenStockStation ? { ...state, seenStockStation: station } : state;
}

export function withDownloaded(state: ShopState, at: string): ShopState {
  return { ...state, downloadedAt: at };
}

/** Where the state is kept. `chrome.storage.local` in the extension; tests pass a memory one. */
export interface ShopStorage {
  read(): Promise<unknown>;
  write(state: ShopState): Promise<void>;
  /** Calls `listener` when another Study tab changed the stored state; returns how to stop. */
  watch(listener: (value: unknown) => void): () => void;
}

export function chromeShopStorage(): ShopStorage {
  return {
    read: async () => (await browser.storage.local.get(SHOP_KEY))[SHOP_KEY],
    write: (state) => browser.storage.local.set({ [SHOP_KEY]: state }),
    watch: (listener) => {
      const onChanged = (changes: Record<string, Browser.storage.StorageChange>, area: string) => {
        if (area === 'local' && SHOP_KEY in changes) listener(changes[SHOP_KEY].newValue);
      };
      browser.storage.onChanged.addListener(onChanged);
      return () => browser.storage.onChanged.removeListener(onChanged);
    },
  };
}

/** A stored value as a state: a missing or damaged one is an empty shop (the file, not this, is the way to recover). */
function readState(value: unknown): ShopState {
  if (value === undefined || value === null) return emptyShop();
  try {
    return validateShop(value);
  } catch {
    return emptyShop();
  }
}

export interface ShopStore {
  shop: ShopState;
  /** False until the first read from storage. */
  loaded: boolean;
  /** Reads storage and starts following other tabs; call once. */
  load(): Promise<void>;
  buy(item: ShopItem, balance: number, leg: number): BuyCheck;
  undo(itemId: string): void;
  place(slotId: string, itemId: string): void;
  putAway(slotId: string): void;
  wear(slot: WearSlot, itemId: string | undefined): void;
  choose(key: ChoiceKey, itemId: string | undefined): void;
  markSeen(station: number): void;
  /** Merges a loaded shop file in (5.2); returns what was added. */
  loadFile(file: ShopState): { added: number };
  markDownloaded(): void;
}

/** The store over `storage`; `now` is injectable so tests can fix the time. */
export function createShopStore(storage: ShopStorage, now: () => string = () => new Date().toISOString()) {
  return create<ShopStore>((set, get) => {
    const apply = (next: ShopState) => {
      if (next === get().shop) return;
      set({ shop: next });
      void storage.write(next);
    };
    return {
      shop: emptyShop(),
      loaded: false,
      async load() {
        set({ shop: readState(await storage.read()), loaded: true });
        storage.watch((value) => set({ shop: readState(value) }));
      },
      buy(item, balance, leg) {
        const check = canBuy(get().shop, item, balance, leg);
        if (check === 'ok') apply(withPurchase(get().shop, item, now()));
        return check;
      },
      undo: (itemId) => apply(withoutPurchase(get().shop, itemId, now())),
      place: (slotId, itemId) => apply(withPlacement(get().shop, slotId, itemId, now())),
      putAway: (slotId) => apply(withoutPlacement(get().shop, slotId, now())),
      wear: (slot, itemId) => apply(withWorn(get().shop, slot, itemId, now())),
      choose: (key, itemId) => apply(withChoice(get().shop, key, itemId, now())),
      markSeen: (station) => apply(withSeenStock(get().shop, station)),
      loadFile(file) {
        const before = get().shop;
        const merged = mergeShops(before, file);
        apply(merged);
        return { added: merged.purchases.length - before.purchases.length };
      },
      markDownloaded: () => apply(withDownloaded(get().shop, now())),
    };
  });
}

/** The one store of a Study tab. */
export const useShop = createShopStore(chromeShopStorage());
