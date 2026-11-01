import { itemById } from './catalogue';
import { CURSORS, PAPER_TEXTURES, themeCss, themeSet, type CursorId, type PaperId } from './themes';

/**
 * How Study looks with what was bought (docs/pc-shop.md 4.4): a theme's surface tokens, a cursor, a paper under the
 * pen canvas's strokes. Study only, never the YouTube overlay. `shop` in chrome.storage is the truth; the choice is
 * mirrored in localStorage only so the first paint is right (storage is async), as theme.ts does for light and dark.
 */

export interface Look {
  theme?: string;
  cursor?: string;
  paper?: string;
}

const MIRROR_KEY = 'onigi-reader:shop-theme';
const STYLE_ID = 'onigi-shop-theme';

/** The look to show: the learner's choices, with whatever is being tried (a preview) over them. */
export function effectiveLook(choices: Look, trying: { id: string } | null): Look {
  const item = trying ? itemById(trying.id) : undefined;
  if (!trying || !item) return choices;
  if (item.kind === 'theme') return { ...choices, theme: trying.id };
  if (item.kind === 'cursor') return { ...choices, cursor: trying.id };
  if (item.kind === 'paper') return { ...choices, paper: trying.id };
  return choices;
}

/** Puts a look on the page. Unknown ids (a newer catalogue's file) show the default. */
export function applyLook(look: Look, root: HTMLElement = document.documentElement): void {
  const set = themeSet(look.theme);
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.head.append(style);
  }
  style.textContent = set ? themeCss(set) : '';
  if (set) root.dataset.shopTheme = set.id;
  else delete root.dataset.shopTheme;

  const cursor = look.cursor ? CURSORS[look.cursor as CursorId] : undefined;
  if (cursor) {
    root.dataset.shopCursor = look.cursor;
    root.style.setProperty('--shop-cursor', cursor);
  } else {
    delete root.dataset.shopCursor;
    root.style.removeProperty('--shop-cursor');
  }

  const paper = look.paper ? PAPER_TEXTURES[look.paper as PaperId] : undefined;
  if (paper) root.style.setProperty('--paper-texture', paper);
  else root.style.removeProperty('--paper-texture');
}

/** Remembers the learner's choices (not a preview) for the next first paint. */
export function mirrorLook(look: Look): void {
  try {
    localStorage.setItem(MIRROR_KEY, JSON.stringify(look));
  } catch {
    // Storage refused: the next start flashes the default look until `shop` has loaded; nothing else depends on it.
  }
}

function mirrored(): Look {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(MIRROR_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    const { theme, cursor, paper } = parsed as Record<string, unknown>;
    return {
      ...(typeof theme === 'string' ? { theme } : {}),
      ...(typeof cursor === 'string' ? { cursor } : {}),
      ...(typeof paper === 'string' ? { paper } : {}),
    };
  } catch {
    return {};
  }
}

/** Called before the first render, with the theme (ui/theme.ts), so the page never flashes the default look. */
export function applyStoredLook(): void {
  applyLook(mirrored());
}
