import { describe, expect, it } from 'vitest';

import {
  boughtSinceDownload,
  emptyShop,
  mergeShops,
  parseShopFile,
  serializeShopFile,
  shopFileName,
  ShopFileError,
  type ShopState,
} from '../shopFile';

const state = (extra: Partial<ShopState> = {}): ShopState => ({ ...emptyShop(), ...extra });
const bought = (item: string, price: number, at: string) => ({ item, price, at });

const full = state({
  purchases: [
    bought('moss-stone', 80, '2026-10-01T01:00:00Z'),
    bought('tama-tenugui', 150, '2026-10-01T02:00:00Z'),
    bought('theme-ai', 800, '2026-10-05T01:00:00Z'),
    bought('toy-yarn', 60, '2026-10-06T01:00:00Z'),
  ],
  placements: { 'path.side-1': 'moss-stone' },
  worn: { tamaNeck: 'tama-tenugui' },
  choices: { theme: 'theme-ai' },
  seenStockStation: 9,
  updatedAt: '2026-10-06T01:00:00Z',
  downloadedAt: '2026-10-02T01:00:00Z',
});

describe('the shop file', () => {
  it('round-trips identically', () => {
    const text = serializeShopFile(full);
    expect(JSON.parse(text)).toMatchObject({ format: 'onigi-shop', version: 1 });
    expect(parseShopFile(text)).toEqual(full);
    expect(serializeShopFile(parseShopFile(text))).toBe(text);
  });

  it('keeps unknown item ids (a newer catalogue’s file in an older build)', () => {
    const newer = state({
      purchases: [bought('future-lantern', 100, '2026-10-01T01:00:00Z')],
      placements: { 'pond.shore': 'future-lantern' },
      updatedAt: '2026-10-02T00:00:00Z',
    });
    expect(parseShopFile(serializeShopFile(newer))).toEqual(newer);
  });

  it('refuses a file that is not a shop file, with a plain message', () => {
    expect(() => parseShopFile('not json')).toThrow(ShopFileError);
    expect(() => parseShopFile('[]')).toThrow('This is not a shop file.');
    expect(() => parseShopFile('{"format":"kanjiapp-backup","version":11}')).toThrow('This is not a shop file.');
    expect(() => parseShopFile('{"format":"onigi-shop","version":1}')).toThrow('list of purchases');
    expect(() => parseShopFile('{"format":"onigi-shop","version":1,"purchases":[{"item":"x"}]}')).toThrow(ShopFileError);
    expect(() => parseShopFile('{"format":"onigi-shop","version":1,"purchases":[{"item":"x","price":-5,"at":"2026-10-01"}]}')).toThrow('no price');
    expect(() => parseShopFile('{"format":"onigi-shop","version":99,"purchases":[]}')).toThrow('newer Onigi Reader');
  });

  it('names the download by its day', () => {
    expect(shopFileName('2026-11-01')).toBe('onigi-shop-2026-11-01.json');
  });

  it('counts what was bought since the last download', () => {
    expect(boughtSinceDownload(full)).toBe(2);
    expect(boughtSinceDownload({ ...full, downloadedAt: undefined })).toBe(4);
    expect(boughtSinceDownload(emptyShop())).toBe(0);
  });
});

describe('loading a shop file merges', () => {
  const here = state({
    purchases: [bought('moss-stone', 80, '2026-10-01T01:00:00Z'), bought('toy-yarn', 60, '2026-10-03T01:00:00Z')],
    placements: { 'path.side-1': 'moss-stone' },
    choices: {},
    updatedAt: '2026-10-03T01:00:00Z',
    seenStockStation: 2,
  });
  const there = state({
    purchases: [bought('moss-stone', 90, '2026-10-02T01:00:00Z'), bought('theme-ai', 800, '2026-10-05T01:00:00Z')],
    placements: { 'path.side-2': 'moss-stone' },
    choices: { theme: 'theme-ai' },
    updatedAt: '2026-10-05T01:00:00Z',
    seenStockStation: 5,
  });

  it('unions purchases by item id, the earlier kept with its price', () => {
    const merged = mergeShops(here, there);
    expect(merged.purchases.map((p) => p.item).sort()).toEqual(['moss-stone', 'theme-ai', 'toy-yarn']);
    expect(merged.purchases.find((p) => p.item === 'moss-stone')).toEqual(bought('moss-stone', 80, '2026-10-01T01:00:00Z'));
  });

  it('takes placements, worn and choices from the newer side, and the furthest stock seen', () => {
    const merged = mergeShops(here, there);
    expect(merged.placements).toEqual({ 'path.side-2': 'moss-stone' });
    expect(merged.choices).toEqual({ theme: 'theme-ai' });
    expect(merged.updatedAt).toBe(there.updatedAt);
    expect(merged.seenStockStation).toBe(5);
  });

  it('drops a placement or choice of an item that is not owned', () => {
    const broken = state({ placements: { 'pond.shore': 'yukimi-doro' }, choices: { theme: 'theme-hinoki' }, updatedAt: '2026-10-09T00:00:00Z' });
    const merged = mergeShops(here, broken);
    expect(merged.placements).toEqual({});
    expect(merged.choices).toEqual({});
  });

  it('is commutative on purchases and in everything, and idempotent', () => {
    expect(mergeShops(here, there)).toEqual(mergeShops(there, here));
    const once = mergeShops(here, there);
    expect(mergeShops(once, there)).toEqual(once);
    expect(mergeShops(here, once)).toEqual(once);
    expect(mergeShops(once, once)).toEqual(once);
  });

  it('breaks a tie in updatedAt the same way from either side', () => {
    const a = state({ purchases: [bought('moss-stone', 80, '2026-10-01T01:00:00Z')], placements: { 'path.side-1': 'moss-stone' }, updatedAt: 'x' });
    const b = state({ purchases: [bought('moss-stone', 80, '2026-10-01T01:00:00Z')], placements: { 'path.side-3': 'moss-stone' }, updatedAt: 'x' });
    expect(mergeShops(a, b)).toEqual(mergeShops(b, a));
  });

  it('merges into an empty shop: a fresh PC loading its file gets everything back', () => {
    expect(mergeShops(emptyShop(), full)).toEqual(full);
  });
});
