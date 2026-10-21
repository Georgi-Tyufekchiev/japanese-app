import { Platform } from 'react-native';

export interface ThemeColors {
  background: string;
  surface: string;
  text: string;
  textSecondary: string;
  border: string;
  gridLine: string;
  vermilion: string;
  indigo: string;
  sage: string;
  /** Non-blocking guidance, e.g. a stroke count that doesn't match. */
  amber: string;
  /** Soft tints of the accents, for highlighted backgrounds (chips, banners, today's progress). */
  indigoSoft: string;
  sageSoft: string;
  vermilionSoft: string;
  amberSoft: string;
}

/** Warm paper and sumi ink rather than cold greys; the accents stay the same. */
export const Colors: Record<'light' | 'dark', ThemeColors> = {
  light: {
    background: '#F7F3EC',
    surface: '#FFFDF8',
    text: '#22201C',
    textSecondary: '#6F685E',
    border: '#E8E0D3',
    gridLine: '#E3D9C9',
    vermilion: '#E5484D',
    indigo: '#3E63DD',
    sage: '#30A46C',
    amber: '#C27C0E',
    indigoSoft: '#E8EDFC',
    sageSoft: '#E3F4EA',
    vermilionSoft: '#FCE6E4',
    amberSoft: '#FAEFD9',
  },
  dark: {
    background: '#14120F',
    surface: '#1F1C18',
    text: '#F3EEE6',
    textSecondary: '#A39A8D',
    border: '#332E28',
    gridLine: '#433C34',
    vermilion: '#E5484D',
    indigo: '#5B7CF0',
    sage: '#30A46C',
    amber: '#FFB224',
    indigoSoft: '#1F2645',
    sageSoft: '#173326',
    vermilionSoft: '#3B1D1C',
    amberSoft: '#3A2C12',
  },
};

/** One colour per JLPT level (N5 first steps in green through N1 in vermilion), for charts and chips. */
export const JLPT_COLORS: Record<number, string> = {
  5: '#30A46C',
  4: '#12A594',
  3: '#3E63DD',
  2: '#8E4EC6',
  1: '#E5484D',
};

/** One colour per writing status, from New (grey) through Learning (warm) to Mastered (green). */
export const LEITNER_COLORS: Record<'new' | 1 | 2 | 3 | 4 | 5, string> = {
  new: '#A39A8D',
  1: '#E5484D',
  2: '#F06A2B',
  3: '#C27C0E',
  4: '#12A594',
  5: '#30A46C',
};

/** iOS system fonts; Android/web fall back to generic families. */
export const Fonts = {
  kanji: Platform.select({ ios: 'HiraMinProN-W3', default: 'serif' }),
  kanjiBold: Platform.select({ ios: 'HiraMinProN-W6', default: 'serif' }),
  ui: Platform.select({ ios: 'HiraginoSans-W3', default: 'sans-serif' }),
  uiBold: Platform.select({ ios: 'HiraginoSans-W6', default: 'sans-serif' }),
  latin: Platform.select({ ios: 'System', default: 'sans-serif' }),
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 40,
} as const;
