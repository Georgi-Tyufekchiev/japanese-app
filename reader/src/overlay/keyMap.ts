/**
 * Every letter key of the overlay on a video or song (docs/pc-reader.md 7.5), beside Esc: the handler, the tooltips
 * and the popup's badge read this. Anything else the overlay does is a click.
 */
export const KEY = { previous: 'a', same: 's', next: 'd', english: 'e', card: 'b', save: 'x' } as const;

export const keyName = (key: keyof typeof KEY): string => KEY[key].toUpperCase();
