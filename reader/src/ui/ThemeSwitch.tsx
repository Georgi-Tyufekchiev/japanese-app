import { THEME_CHOICES, useTheme, type ThemeChoice } from './theme';

const LABELS: Record<ThemeChoice, { text: string; title: string }> = {
  system: { text: 'Auto', title: 'As Windows is set' },
  light: { text: '☀', title: 'Light' },
  dark: { text: '☾', title: 'Dark' },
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
          title={LABELS[option].title}
          className={option === choice ? 'on' : undefined}
          onClick={() => choose(option)}
        >
          {LABELS[option].text}
        </button>
      ))}
    </div>
  );
}
