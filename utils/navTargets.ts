/**
 * How the navigation panel opens a page that is not a tab, given the pathname showing now.
 * - Already there: nothing.
 * - A page in the tab stack the learner is already in that the stack holds (My words opened from Lists): `dismissTo`,
 *   so the stack goes back to it instead of stacking a second copy. Never when the stack doesn't hold it: `dismissTo`
 *   then replaces the page showing, and Lists opened from Words would leave the Words tab with no Words page under it.
 * - Otherwise (another tab, Settings, the journey): `push`; a page inside a tab's stack takes the anchor, so the
 *   stack starts with its first page under it.
 */
export type NavCall = { method: 'none' | 'dismissTo' | 'push'; options?: { withAnchor: true } };

const TAB_STACKS = ['/words', '/kanji', '/lessons'];

const stackOf = (path: string) => TAB_STACKS.find((stack) => path === stack || path.startsWith(`${stack}/`));

export function navCall(href: string, pathname: string, inStack: boolean): NavCall {
  const targetStack = stackOf(href);
  if (pathname === href) return { method: 'none' };
  if (targetStack && stackOf(pathname) === targetStack) return { method: inStack ? 'dismissTo' : 'push' };
  return targetStack ? { method: 'push', options: { withAnchor: true } } : { method: 'push' };
}

/**
 * Whether a tab's stack (its route names, as the navigator keeps them: 'index', 'lists/index', 'lists/[id]') holds the
 * page at `href` ('/words/lists'). Only plain pages, as the panel opens: no dynamic segments.
 */
export function stackHolds(href: string, routeNames: readonly string[]): boolean {
  const stack = stackOf(href);
  if (!stack) return false;
  const rest = href.slice(stack.length).replace(/^\//, '');
  const wanted = rest === '' ? ['index'] : [rest, `${rest}/index`];
  return routeNames.some((name) => wanted.includes(name));
}

/** The tab route a stack lives in ('/words' -> 'words'), or null for a page outside the tabs' stacks. */
export function stackTab(href: string): string | null {
  const stack = stackOf(href);
  return stack ? stack.slice(1) : null;
}
