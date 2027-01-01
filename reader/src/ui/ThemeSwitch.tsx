import type { ReactNode } from 'react';

import { THEME_CHOICES, useTheme, type ThemeChoice } from './theme';

const TITLES: Record<ThemeChoice, string> = { system: 'As Windows is set', light: 'Light', dark: 'Dark' };

const icon = (path: string) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);

const FACES: Record<ThemeChoice, ReactNode> = {
  system: 'Auto',
  light: icon('M8 5.2a2.8 2.8 0 1 0 0 5.6a2.8 2.8 0 0 0 0-5.6M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1.1 1.1M11.9 11.9L13 13M3 13l1.1-1.1M11.9 4.1L13 3'),
  dark: icon('M13.5 9.8A5.8 5.8 0 0 1 6.2 2.5a5.8 5.8 0 1 0 7.3 7.3z'),
};

/** Light, dark or as the system: three cells of one control, for this PC (theme.ts). */
export function ThemeSwitch() {
  const { choice, choose } = useTheme();
  return (
    <div className="segmented" role="radiogroup" aria-label="Theme">
      {THEME_CHOICES.map((option) => (
        <button
          key={option}
          role="radio"
          aria-checked={option === choice}
          aria-label={TITLES[option]}
          title={TITLES[option]}
          className={option === choice ? 'on' : undefined}
          onClick={() => choose(option)}
        >
          {FACES[option]}
        </button>
      ))}
    </div>
  );
}
