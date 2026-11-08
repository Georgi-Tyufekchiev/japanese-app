/**
 * What the toolbar popup, the background and the any-page scripts say to each other (docs/pc-sources.md V6). Every
 * message is read through a function that checks its shape: a page can't send to the extension (no
 * `externally_connectable`), but a content script runs next to a page and its messages are less trusted (10.3).
 */

/** Every site: the optional permission "any page" asks for (docs/pc-reader.md 10.1). */
export const ANY_PAGE_ORIGINS = ['https://*/*', 'http://*/*'];

/** Asks the background to load the any-page script: from the bootstrap (its own tab and frame) or the toolbar popup (`tabId`). */
export const INJECT_MESSAGE = 'onigi-reader:anypage-inject';

/** The toolbar popup's commands to the any-page script of a tab. */
export const PAGE_MESSAGE = 'onigi-reader:anypage';

export type PageCommand = 'underline' | 'clear' | 'status';

const COMMANDS: readonly PageCommand[] = ['underline', 'clear', 'status'];

/** Where "Underline this page" is: reading and breaking down the page's text, or done with the counts. */
export interface PageStatus {
  state: 'off' | 'reading' | 'done' | 'error';
  /** Dictionary words on the page, each counted once, and how many are known / being learned. */
  words: number;
  known: number;
  learning: number;
  /** Only the start of a very long page was read. */
  truncated: boolean;
  message?: string;
}

export const NO_STATUS: PageStatus = { state: 'off', words: 0, known: 0, learning: 0, truncated: false };

export const readPageCommand = (message: unknown): PageCommand | null => {
  const m = message as { type?: unknown; command?: unknown } | null;
  return m?.type === PAGE_MESSAGE && COMMANDS.includes(m.command as PageCommand) ? (m.command as PageCommand) : null;
};

/** The tab the popup wants the script in; undefined from the bootstrap (the sender's own tab). */
export const readInject = (message: unknown): { tabId?: number } | null => {
  const m = message as { type?: unknown; tabId?: unknown } | null;
  if (m?.type !== INJECT_MESSAGE) return null;
  return Number.isInteger(m.tabId) && (m.tabId as number) >= 0 ? { tabId: m.tabId as number } : {};
};

/** Set on the page's isolated world by the any-page script, so it is loaded once (the bootstrap and the popup both ask). */
export const LOADED_FLAG = '__onigiReaderAnyPage';
/** The bootstrap's last pointer position and whether Shift is down, for the script's first look-up. */
export const POINTER_KEY = '__onigiReaderPointer';

export interface PointerState {
  x: number;
  y: number;
  shift: boolean;
}

/** The built files (WXT names them after the entrypoint). */
export const ANYPAGE_FILE = '/content-scripts/anypage.js' as const;
export const BOOTSTRAP_FILE = '/content-scripts/bootstrap.js' as const;
