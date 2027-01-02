import { create } from 'zustand';

/**
 * Light or dark, for this PC only (like its voice): the system's choice unless the learner picks one. Kept in the
 * page's local storage, so it is set before the first paint; the colours themselves are in theme.css, where
 * `data-theme` on <html> wins over the system's preference.
 */
export const THEME_CHOICES = ['system', 'light', 'dark'] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

const KEY = 'onigi-reader:theme';

/** The choice an arrow key moves to from `choice`, round the ends (a radio group); null for any other key. */
export function choiceForKey(choice: ThemeChoice, key: string): ThemeChoice | null {
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0;
  if (step === 0) return null;
  return THEME_CHOICES[(THEME_CHOICES.indexOf(choice) + step + THEME_CHOICES.length) % THEME_CHOICES.length];
}

function stored(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY);
    return THEME_CHOICES.includes(value as ThemeChoice) ? (value as ThemeChoice) : 'system';
  } catch {
    return 'system';
  }
}

function apply(choice: ThemeChoice): void {
  if (choice === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
}

export const useTheme = create<{ choice: ThemeChoice; choose: (choice: ThemeChoice) => void }>((set) => ({
  choice: stored(),
  choose: (choice) => {
    try {
      if (choice === 'system') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, choice);
    } catch {
      // Storage refused (a locked-down profile): the choice lasts until the page closes.
    }
    apply(choice);
    set({ choice });
  },
}));

/** Called before the first render, so the page never flashes the other theme. */
export function applyStoredTheme(): void {
  apply(stored());
}

/** Whether the page is dark now, whichever way that was decided. */
export function isDark(choice: ThemeChoice): boolean {
  return choice === 'dark' || (choice === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
}
