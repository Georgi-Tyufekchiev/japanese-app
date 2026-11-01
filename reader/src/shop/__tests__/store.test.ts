import { describe, expect, it } from 'vitest';

import { itemById } from '../catalogue';
import { emptyShop, type ShopState } from '../shopFile';
import {
  canBuy,
  createShopStore,
  withChoice,
  withoutPlacement,
  withoutPurchase,
  withPlacement,
  withPurchase,
  withWorn,
  type ShopStorage,
} from '../store';

const AT = '2026-10-10T10:00:00Z';
const item = (id: string) => itemById(id)!;

function owned(...ids: string[]): ShopState {
  return ids.reduce((state, id) => withPurchase(state, item(id), AT), emptyShop());
}

describe('buying', () => {
  it('checks the stall, ownership and the balance', () => {
    const state = owned('moss-stone');
    expect(canBuy(state, item('toy-yarn'), 60, 0)).toBe('ok');
    expect(canBuy(state, item('toy-yarn'), 59, 0)).toBe('too-dear');
    expect(canBuy(state, item('moss-stone'), 1000, 0)).toBe('owned');
    expect(canBuy(state, item('kadomatsu'), 1000, 0)).toBe('not-yet');
    expect(canBuy(state, undefined, 1000, 0)).toBe('unknown');
    expect(canBuy(state, { ...item('toy-yarn') }, 1000, 0)).toBe('unknown');
  });

  it('keeps the price paid, one purchase per item', () => {
    const once = withPurchase(emptyShop(), item('moss-stone'), AT);
    expect(once.purchases).toEqual([{ item: 'moss-stone', price: 80, at: AT }]);
    expect(withPurchase(once, item('moss-stone'), '2026-10-11T00:00:00Z')).toBe(once);
  });

  it('undoes a purchase as if it never happened, with what it placed, wore or chose', () => {
    let state = owned('moss-stone', 'tama-tenugui', 'theme-ai');
    state = withPlacement(state, 'path.side-1', 'moss-stone', AT);
    state = withWorn(state, 'tamaNeck', 'tama-tenugui', AT);
    state = withChoice(state, 'theme', 'theme-ai', AT);
    for (const id of ['moss-stone', 'tama-tenugui', 'theme-ai']) state = withoutPurchase(state, id, AT);
    expect(state.purchases).toEqual([]);
    expect(state.placements).toEqual({});
    expect(state.worn).toEqual({});
    expect(state.choices).toEqual({});
  });

  it('leaves a state alone when undoing something not owned', () => {
    const state = owned('moss-stone');
    expect(withoutPurchase(state, 'toy-yarn', AT)).toBe(state);
  });
});

describe('placing, wearing and choosing', () => {
  it('places an owned item only in a slot it fits, and each item in one place', () => {
    let state = owned('moss-stone');
    expect(withPlacement(state, 'pond.shore', 'moss-stone', AT)).toBe(state);
    expect(withPlacement(emptyShop(), 'path.side-1', 'moss-stone', AT).placements).toEqual({});
    state = withPlacement(state, 'path.side-1', 'moss-stone', AT);
    state = withPlacement(state, 'bed.N5.corner', 'moss-stone', AT);
    expect(state.placements).toEqual({ 'bed.N5.corner': 'moss-stone' });
  });

  it('swaps a taken slot, and puts an item away without losing it', () => {
    let state = owned('moss-stone', 'oki-doro');
    state = withPlacement(state, 'path.side-1', 'moss-stone', AT);
    state = withPlacement(state, 'path.side-1', 'oki-doro', AT);
    expect(state.placements).toEqual({ 'path.side-1': 'oki-doro' });
    state = withoutPlacement(state, 'path.side-1', AT);
    expect(state.placements).toEqual({});
    expect(state.purchases).toHaveLength(2);
  });

  it('dresses in the item’s own slot only, and takes off', () => {
    let state = owned('tama-tenugui', 'tama-kasa');
    expect(withWorn(state, 'tamaHead', 'tama-tenugui', AT)).toBe(state);
    state = withWorn(state, 'tamaNeck', 'tama-tenugui', AT);
    state = withWorn(state, 'tamaHead', 'tama-kasa', AT);
    expect(state.worn).toEqual({ tamaNeck: 'tama-tenugui', tamaHead: 'tama-kasa' });
    state = withWorn(state, 'tamaNeck', undefined, AT);
    expect(state.worn).toEqual({ tamaHead: 'tama-kasa' });
  });

  it('chooses an owned item of the right kind, and goes back to the free default', () => {
    let state = owned('theme-ai', 'cursor-paw');
    expect(withChoice(state, 'cursor', 'theme-ai', AT)).toBe(state);
    expect(withChoice(emptyShop(), 'theme', 'theme-ai', AT).choices).toEqual({});
    state = withChoice(state, 'theme', 'theme-ai', AT);
    state = withChoice(state, 'cursor', 'cursor-paw', AT);
    expect(state.choices).toEqual({ theme: 'theme-ai', cursor: 'cursor-paw' });
    expect(withChoice(state, 'theme', undefined, AT).choices).toEqual({ cursor: 'cursor-paw' });
  });
});

/** A storage kept in memory, with a hook for "another tab changed it". */
function memoryStorage(initial?: unknown) {
  let value = initial;
  const listeners: ((value: unknown) => void)[] = [];
  const storage: ShopStorage = {
    read: async () => value,
    write: async (state) => {
      value = JSON.parse(JSON.stringify(state));
    },
    watch: (listener) => {
      listeners.push(listener);
      return () => undefined;
    },
  };
  return { storage, stored: () => value, otherTab: (next: unknown) => listeners.forEach((l) => l(next)) };
}

describe('the store', () => {
  let clock = 0;
  const now = () => new Date(Date.UTC(2026, 9, 10, 10, 0, clock++)).toISOString();

  it('starts as an empty shop, and saves each purchase', async () => {
    const memory = memoryStorage();
    const store = createShopStore(memory.storage, now);
    await store.getState().load();
    expect(store.getState().loaded).toBe(true);
    expect(store.getState().shop.purchases).toEqual([]);

    expect(store.getState().buy(item('toy-yarn'), 100, 0)).toBe('ok');
    expect(store.getState().buy(item('toy-yarn'), 100, 0)).toBe('owned');
    expect(store.getState().buy(item('theme-sumi'), 100, 0)).toBe('too-dear');
    await Promise.resolve();
    expect((memory.stored() as ShopState).purchases.map((p) => p.item)).toEqual(['toy-yarn']);

    store.getState().undo('toy-yarn');
    await Promise.resolve();
    expect((memory.stored() as ShopState).purchases).toEqual([]);
  });

  it('reads what is stored, and treats a damaged value as an empty shop', async () => {
    const saved = withPurchase(emptyShop(), item('moss-stone'), AT);
    const store = createShopStore(memoryStorage(saved).storage, now);
    await store.getState().load();
    expect(store.getState().shop.purchases).toHaveLength(1);

    const broken = createShopStore(memoryStorage({ nonsense: true }).storage, now);
    await broken.getState().load();
    expect(broken.getState().shop).toEqual(emptyShop());
  });

  it('follows another Study tab', async () => {
    const memory = memoryStorage();
    const store = createShopStore(memory.storage, now);
    await store.getState().load();
    memory.otherTab(withPurchase(emptyShop(), item('cursor-paw'), AT));
    expect(store.getState().shop.purchases.map((p) => p.item)).toEqual(['cursor-paw']);
  });

  it('loads a shop file by merging, and says how many items it added', async () => {
    const memory = memoryStorage();
    const store = createShopStore(memory.storage, now);
    await store.getState().load();
    store.getState().buy(item('toy-yarn'), 100, 0);
    const file = owned('moss-stone', 'toy-yarn');
    expect(store.getState().loadFile(file)).toEqual({ added: 1 });
    expect(store.getState().loadFile(file)).toEqual({ added: 0 });
    expect(store.getState().shop.purchases.map((p) => p.item).sort()).toEqual(['moss-stone', 'toy-yarn']);
  });

  it('marks stock as seen without changing what is owned', async () => {
    const store = createShopStore(memoryStorage().storage, now);
    await store.getState().load();
    store.getState().markSeen(7);
    store.getState().markSeen(3);
    expect(store.getState().shop.seenStockStation).toBe(7);
    expect(store.getState().shop.updatedAt).toBe('');
  });
});
