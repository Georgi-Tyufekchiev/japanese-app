import { dayIndex } from '@/utils/today';

/**
 * The journey's weather and light (docs/journey.md): the time of day from the PC's clock and the day's weather from the
 * date. All derived; nothing is stored.
 */
export type TimeOfDay = 'morning' | 'day' | 'dusk' | 'night';

/** Morning 05–08, day 08–17, dusk 17–20, night otherwise; dark mode is always night-ish. */
export function timeOfDay(hour: number, dark: boolean): TimeOfDay {
  if (dark) return 'night';
  if (hour >= 5 && hour < 8) return 'morning';
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

export const TIME_LABEL: Record<TimeOfDay, string> = { morning: '朝', day: '昼', dusk: '夕', night: '夜' };
export const TIME_NAME: Record<TimeOfDay, string> = { morning: 'Morning', day: 'Day', dusk: 'Dusk', night: 'Night' };

/** How the scene is washed: a colour over everything, how strongly lights and lit windows show, stars, mist. */
export interface Veil {
  colour: string;
  opacity: number;
  /** The sky's two colours, top and horizon. */
  sky: [string, string];
  /** Lanterns glow. */
  glow: number;
  /** The shoji are lit from inside. */
  windows: number;
  stars: boolean;
}

export const VEILS: Record<TimeOfDay, Veil> = {
  morning: { sky: ['#EFE4CF', '#F8F3E8'], colour: '#EDE3CC', opacity: 0.16, glow: 0, windows: 0, stars: false },
  day: { sky: ['#E3DAC6', '#F6F1E7'], colour: '#000000', opacity: 0, glow: 0, windows: 0, stars: false },
  dusk: { sky: ['#DFA07A', '#F1DCC0'], colour: '#8C4A28', opacity: 0.13, glow: 0.55, windows: 0.5, stars: false },
  night: { sky: ['#36405F', '#545E7C'], colour: '#070B18', opacity: 0.62, glow: 0.9, windows: 0.92, stars: true },
};

export type Weather = 'fair' | 'rain' | 'wind';

/** Seeded by the date, so every device agrees: mostly fair, about one day in five rainy, one in ten windy. No network. */
export function weatherFor(date: string): Weather {
  const n = dayIndex(`weather:${date}`, 10);
  return n >= 8 ? 'rain' : n === 7 ? 'wind' : 'fair';
}
