/**
 * What every site's page messages share (docs/pc-reader.md 10.3). A page script and a content script talk over
 * `window.postMessage`, which the page itself can read and fake: nothing secret goes over it, and every message is
 * checked for its tag, direction and shape before it is used.
 */

export type Side = 'page' | 'content';

/** A message's fields when it carries this site's tag and comes from the given side; else null. */
export function envelope(data: unknown, bridge: string, from: Side): Record<string, unknown> | null {
  const m = data as Record<string, unknown> | null;
  return m && m.bridge === bridge && m.from === from ? m : null;
}

export const post = (bridge: string, from: Side, body: object): void => window.postMessage({ bridge, from, ...body }, location.origin);

/** A message without its envelope. */
export type Unmarked<M> = M extends unknown ? Omit<M, 'bridge' | 'from'> : never;

export const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

export const LANGUAGE = /^[a-zA-Z]{2,3}(-[\w]{1,8})*$/;
export const isJapaneseCode = (code: string) => code === 'ja' || code.startsWith('ja-');
export const isEnglishCode = (code: string) => code === 'en' || code.startsWith('en-');
