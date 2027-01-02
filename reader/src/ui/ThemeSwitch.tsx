import type { KeyboardEvent } from 'react';

import { choiceForKey, THEME_CHOICES, useTheme, type ThemeChoice } from './theme';

const LABELS: Record<ThemeChoice, { text: string; name: string; title: string }> = {
  system: { text: 'Auto', name: 'Auto', title: 'As Windows is set' },
  light: { text: '☀', name: 'Light', title: 'Light' },
  dark: { text: '☾', name: 'Dark', title: 'Dark' },
};

/** Light, dark or as the system: three cells of one control, for this PC (theme.ts). Arrows move between them. */
export function ThemeSwitch() {
  const { choice, choose } = useTheme();
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = choiceForKey(choice, event.key);
    if (!next) return;
    event.preventDefault();
    // The arrows are this control's here, not the page's under it.
    event.stopPropagation();
    choose(next);
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-choice="${next}"]`)?.focus();
  };
  return (
    <div className="segmented" role="radiogroup" aria-label="Theme" onKeyDown={onKeyDown}>
      {THEME_CHOICES.map((option) => (
        <button
          key={option}
          role="radio"
          aria-checked={option === choice}
          aria-label={LABELS[option].name}
          title={LABELS[option].title}
          data-choice={option}
          tabIndex={option === choice ? 0 : -1}
          className={option === choice ? 'on' : undefined}
          onClick={() => choose(option)}
        >
          {LABELS[option].text}
        </button>
      ))}
    </div>
  );
}
