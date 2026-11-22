/**
 * How the navigation panel opens a page that is not a tab, given the pathname showing now.
 * - Already there: nothing.
 * - A page in the tab stack the learner is already in (Lists from Words): `dismissTo`, so a stack that holds the page
 *   goes back to it instead of stacking a second copy.
 * - Otherwise (another tab, Settings, the journey): `push`; a page inside a tab's stack takes the anchor, so the
 *   stack starts with its first page under it.
 */
export type NavCall = { method: 'none' | 'dismissTo' | 'push'; options?: { withAnchor: true } };

const TAB_STACKS = ['/words', '/kanji', '/lessons'];

const stackOf = (path: string) => TAB_STACKS.find((stack) => path === stack || path.startsWith(`${stack}/`));

export function navCall(href: string, pathname: string): NavCall {
  const targetStack = stackOf(href);
  if (pathname === href) return { method: 'none' };
  if (targetStack && stackOf(pathname) === targetStack) return { method: 'dismissTo' };
  return targetStack ? { method: 'push', options: { withAnchor: true } } : { method: 'push' };
}
