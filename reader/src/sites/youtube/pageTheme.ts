/** What the panel's CSS looks for (`:host-context(html[data-onigi-dark])`), beside YouTube's own `html[dark]`. */
export const DARK_ATTRIBUTE = 'data-onigi-dark';

/** Relative brightness 0-1 of a computed `rgb(a)` colour, or null when it is transparent or unreadable. */
export function brightness(color: string): number | null {
  const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?/.exec(color);
  if (!m || (m[4] !== undefined && Number(m[4]) === 0)) return null;
  return (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
}

/**
 * Whether the page itself is dark, judged by its background rather than by the attribute YouTube happens to set, so
 * the panel matches what the learner sees (a dark page with a white panel was reported).
 */
export function pageIsDark(): boolean {
  for (const element of [document.querySelector('ytd-app'), document.body, document.documentElement]) {
    if (!element) continue;
    const value = brightness(getComputedStyle(element).backgroundColor);
    if (value !== null) return value < 0.4;
  }
  return document.documentElement.hasAttribute('dark');
}

/** Keeps the attribute on <html> in step with the page's theme; returns a function that stops it. */
export function watchPageTheme(): () => void {
  const apply = () => document.documentElement.toggleAttribute(DARK_ATTRIBUTE, pageIsDark());
  apply();
  const observer = new MutationObserver(apply);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['dark', 'class', 'style'] });
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', apply);
  return () => {
    observer.disconnect();
    media.removeEventListener('change', apply);
    document.documentElement.removeAttribute(DARK_ATTRIBUTE);
  };
}
