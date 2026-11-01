import { isGraduated, type Plant } from '@/utils/garden';
import { dayIndex } from '@/utils/today';

/**
 * The garden's life (docs/pc-garden.md 3.6): the time of day from the PC's clock, the day's weather from the date, and
 * what changed since the learner last looked. All derived; the only thing kept is the last snapshot, in this PC's
 * local storage, and only to decide what to animate.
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

/** Plants' sway angle in degrees: stronger in the wind. */
export const swayFor = (weather: Weather) => (weather === 'wind' ? 5 : 2);

/** What each plant looked like at the last visit: [box, thirsty]. */
export type Snapshot = Record<number, [number, 0 | 1]>;

export function snapshotOf(plants: Plant[]): Snapshot {
  return Object.fromEntries(plants.map((p) => [p.kanjiId, [p.box, p.thirsty ? 1 : 0]]));
}

export function parseSnapshot(raw: string | null): Snapshot | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Snapshot) : null;
  } catch {
    return null;
  }
}

export interface Changes {
  /** A new seed, pressed in. */
  added: Set<number>;
  /** Grew a stage: unfurls into the next one. */
  grew: Set<number>;
  /** Was thirsty, is watered now: perks up. */
  watered: Set<number>;
  /** Newly graduated: floats up the hill as a leaf. */
  graduated: Set<number>;
}

/**
 * What changed since `before`. With no earlier snapshot (the first visit on this PC) nothing is animated, and a demoted
 * kanji simply is its smaller stage: there is no sad animation.
 */
export function changesSince(before: Snapshot | null, plants: Plant[]): Changes {
  const changes: Changes = { added: new Set(), grew: new Set(), watered: new Set(), graduated: new Set() };
  if (!before) return changes;
  for (const plant of plants) {
    const was = before[plant.kanjiId];
    if (!was) {
      changes.added.add(plant.kanjiId);
      continue;
    }
    const [box, thirsty] = was;
    if (plant.box > box) changes.grew.add(plant.kanjiId);
    else if (thirsty === 1 && !plant.thirsty) changes.watered.add(plant.kanjiId);
    if (isGraduated(plant) && !(box === 5 && thirsty === 0)) changes.graduated.add(plant.kanjiId);
  }
  return changes;
}

export const noChanges = (): Changes => ({ added: new Set(), grew: new Set(), watered: new Set(), graduated: new Set() });
