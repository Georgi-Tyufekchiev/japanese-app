/**
 * Which key is the search's, and which a layer keeps from the page under it. What floats over a page takes the keys
 * while it is up (the search, the keys card, the practice sheet): the page must not act on them. Each such layer
 * listens in the capture phase and stops what this keeps; the browser's own (typing, Tab, a button's Enter) still
 * happens.
 */
export const isSearchKey = (event: { key: string; ctrlKey: boolean; altKey?: boolean }): boolean =>
  event.ctrlKey && !event.altKey && event.key.toLowerCase() === 'k';

/** Ctrl+K opens and closes the search from anywhere, so no layer keeps it. */
export const keptFromPage = (event: { key: string; ctrlKey: boolean; altKey?: boolean }): boolean => !isSearchKey(event);
