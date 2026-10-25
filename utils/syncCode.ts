/** Sync codes (services/sync.ts): the same code on two devices pairs them. */

/** A short code that is easy to type on the other device: KANJI-4821. */
export function newSyncCode(random: () => number = Math.random): string {
  return `KANJI-${String(Math.floor(random() * 9000) + 1000)}`;
}

/** The code as sent over the air (FNV-1a), normalised so case and spaces don't matter. */
export function syncCodeHash(code: string): string {
  let hash = 0x811c9dc5;
  for (const ch of code.trim().toUpperCase().replace(/\s+/g, '')) {
    hash ^= ch.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
