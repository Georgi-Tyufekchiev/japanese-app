import type { ChoiceKey, WearSlot } from './catalogue';
import type { Purchase } from './coins';

/**
 * What the shop remembers on this PC, and the file it can be carried in (docs/pc-shop.md 5). Pure: serialize, parse,
 * validate and merge. Nothing here touches user.db: purchases never travel with a backup or a sync.
 */

export interface ShopState {
  version: 1;
  /** One per item id, ever. */
  purchases: Purchase[];
  /** Slot id -> item id. */
  placements: Record<string, string>;
  worn: Partial<Record<WearSlot, string>>;
  choices: Partial<Record<ChoiceKey, string>>;
  /** The furthest stock station the learner has seen in the shop, for the 新入荷 tag. */
  seenStockStation: number;
  updatedAt: string;
  /** When the shop file was last downloaded. */
  downloadedAt?: string;
}

export const SHOP_FILE_FORMAT = 'onigi-shop';
export const SHOP_VERSION = 1;

export const WEAR_SLOTS: readonly WearSlot[] = ['tamaNeck', 'tamaHead', 'yukiNeck'];
export const CHOICE_KEYS: readonly ChoiceKey[] = ['theme', 'cursor', 'paper', 'prints', 'sound'];

export function emptyShop(): ShopState {
  return { version: SHOP_VERSION, purchases: [], placements: {}, worn: {}, choices: {}, seenStockStation: 0, updatedAt: '' };
}

export class ShopFileError extends Error {}

export function owns(state: ShopState, itemId: string): boolean {
  return state.purchases.some((purchase) => purchase.item === itemId);
}

/** The file's text: format and version first, then the state. */
export function serializeShopFile(state: ShopState): string {
  return JSON.stringify({ format: SHOP_FILE_FORMAT, ...state }, null, 2);
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The strings of `source` under `keys`; anything else is left out. */
function pickStrings<K extends string>(source: unknown, keys: readonly K[]): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  if (!isRecord(source)) return out;
  for (const key of keys) if (typeof source[key] === 'string' && source[key] !== '') out[key] = source[key];
  return out;
}

/** The earlier purchase of each item id, in the order they were made (the same whatever order they came in). */
function uniquePurchases(purchases: readonly Purchase[]): Purchase[] {
  const first = new Map<string, Purchase>();
  for (const purchase of purchases) {
    const known = first.get(purchase.item);
    if (!known || purchase.at < known.at || (purchase.at === known.at && purchase.price < known.price)) first.set(purchase.item, purchase);
  }
  return [...first.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.item < b.item ? -1 : a.item > b.item ? 1 : 0));
}

/**
 * The state in a value read from storage or a file; throws a plain message for anything that isn't one. Unknown item
 * ids are kept (a newer catalogue's file in an older build); unknown fields are dropped.
 */
export function validateShop(value: unknown): ShopState {
  if (!isRecord(value)) throw new ShopFileError('This is not a shop file.');
  if (typeof value.version !== 'number' || !Number.isInteger(value.version) || value.version < 1) {
    throw new ShopFileError('This shop file has no version, so it cannot be read.');
  }
  if (value.version > SHOP_VERSION) throw new ShopFileError('This shop file was made by a newer Onigi Reader. Update it first.');
  if (!Array.isArray(value.purchases)) throw new ShopFileError('This shop file has no list of purchases.');

  const purchases: Purchase[] = [];
  for (const row of value.purchases) {
    if (!isRecord(row) || typeof row.item !== 'string' || row.item === '' || typeof row.at !== 'string') {
      throw new ShopFileError('A purchase in this shop file is damaged.');
    }
    if (typeof row.price !== 'number' || !Number.isFinite(row.price) || row.price < 0) {
      throw new ShopFileError('A purchase in this shop file has no price.');
    }
    purchases.push({ item: row.item, price: row.price, at: row.at });
  }

  const placements: Record<string, string> = {};
  if (isRecord(value.placements)) {
    for (const [slot, item] of Object.entries(value.placements)) if (typeof item === 'string' && item !== '') placements[slot] = item;
  }
  const seen = value.seenStockStation;
  const state: ShopState = {
    version: SHOP_VERSION,
    purchases: uniquePurchases(purchases),
    placements,
    worn: pickStrings(value.worn, WEAR_SLOTS),
    choices: pickStrings(value.choices, CHOICE_KEYS),
    seenStockStation: typeof seen === 'number' && Number.isInteger(seen) && seen >= 0 ? seen : 0,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : '',
    ...(typeof value.downloadedAt === 'string' ? { downloadedAt: value.downloadedAt } : {}),
  };
  return state;
}

/** Reads a shop file's text; refuses anything else with a plain message and writes nothing. */
export function parseShopFile(text: string): ShopState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ShopFileError('This is not a shop file: it is not readable JSON.');
  }
  if (!isRecord(parsed) || parsed.format !== SHOP_FILE_FORMAT) throw new ShopFileError('This is not a shop file.');
  return validateShop(parsed);
}

/** A stable text for a state's choices, to break a tie between equal `updatedAt` the same way from either side. */
const canonical = (state: ShopState): string => JSON.stringify([state.placements, state.worn, state.choices].map(sortedEntries));
const sortedEntries = (record: Record<string, unknown>): [string, unknown][] => Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

/**
 * Loading a shop file (5.2): purchases are the union by item id, the earlier kept with its price; placements, worn
 * and choices come from the side with the newer `updatedAt`, then anything not owned is dropped. Commutative, and
 * loading the same file twice changes nothing.
 */
export function mergeShops(a: ShopState, b: ShopState): ShopState {
  const purchases = uniquePurchases([...a.purchases, ...b.purchases]);
  const owned = new Set(purchases.map((purchase) => purchase.item));
  const newer = a.updatedAt > b.updatedAt ? a : b.updatedAt > a.updatedAt ? b : canonical(a) >= canonical(b) ? a : b;

  const placements: Record<string, string> = {};
  for (const [slot, item] of Object.entries(newer.placements)) if (owned.has(item)) placements[slot] = item;
  const worn = Object.fromEntries(Object.entries(newer.worn).filter(([, item]) => owned.has(item))) as ShopState['worn'];
  const choices = Object.fromEntries(Object.entries(newer.choices).filter(([, item]) => owned.has(item))) as ShopState['choices'];
  const downloadedAt = [a.downloadedAt, b.downloadedAt].filter((at): at is string => !!at).sort().pop();

  return {
    version: SHOP_VERSION,
    purchases,
    placements,
    worn,
    choices,
    seenStockStation: Math.max(a.seenStockStation, b.seenStockStation),
    updatedAt: a.updatedAt > b.updatedAt ? a.updatedAt : b.updatedAt,
    ...(downloadedAt ? { downloadedAt } : {}),
  };
}

/** How many items were bought since the last download, for the quiet line in Data (all of them before any download). */
export function boughtSinceDownload(state: ShopState): number {
  const since = state.downloadedAt;
  return state.purchases.filter((purchase) => !since || purchase.at > since).length;
}

/** The download's file name: `onigi-shop-YYYY-MM-DD.json`, the day in this PC's time zone. */
export function shopFileName(day: string): string {
  return `onigi-shop-${day}.json`;
}
