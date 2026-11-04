import { createRandom, hashString } from './seed';

/**
 * A fixed shuffled order by day (docs/daily-games.md 3.1, 3.2): the items of a list are stepped through in an order
 * that depends only on the list's key and length, so an item comes back exactly when the whole list has been used.
 * (A new order for each pass would let an item from the end of one pass open the next.)
 */

const MS_PER_DAY = 86_400_000;

/** Days since 1 January 2000 for a local date YYYY-MM-DD (computed in UTC, so no daylight-saving edges). */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2000, 0, 1)) / MS_PER_DAY);
}

/** The local date YYYY-MM-DD `days` after `day`. */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

const orders = new Map<string, number[]>();

function fixedOrder(count: number, key: string): number[] {
  const id = `${key}#${count}`;
  let order = orders.get(id);
  if (!order) {
    order = createRandom(hashString(id)).shuffle(Array.from({ length: count }, (_, i) => i));
    orders.set(id, order);
  }
  return order;
}

/**
 * The index (0 .. count-1) of the item for step `step` of a list of `count` items. Steps are usually days
 * (`dayNumber`), or `dayNumber * perDay + slot` when a game takes several items a day.
 */
export function rotationIndex(count: number, step: number, key: string): number {
  if (count <= 0) return 0;
  return fixedOrder(count, key)[((step % count) + count) % count];
}

/** The item of a list for a day (`perDay` items a day, `slot` 0 .. perDay-1). */
export function rotationPick<T>(items: readonly T[], day: string, key: string, perDay = 1, slot = 0): T {
  return items[rotationIndex(items.length, dayNumber(day) * perDay + slot, key)];
}
