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
  /** Text on a solid bright accent (JLPT and box colours, amber): white, or the background in dark mode. */
  onAccent: string;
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
    onAccent: '#FFFFFF',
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
    onAccent: '#14120F',
  },
};

/**
 * One colour per JLPT level (N5 first steps in green through N1 in vermilion), for rings, strips and
 * chips. Dark mode uses brighter variants so they stay readable on the dark background.
 */
const JLPT_COLORS = {
  light: { 5: '#30A46C', 4: '#12A594', 3: '#3E63DD', 2: '#8E4EC6', 1: '#E5484D' },
  dark: { 5: '#3DD68C', 4: '#0BD8B6', 3: '#7B93F5', 2: '#B78AF0', 1: '#FF6369' },
} as const;

/** One colour per writing status, from New (grey) through Learning (warm) to Mastered (green). */
const LEITNER_COLORS = {
  light: { new: '#A39A8D', 1: '#E5484D', 2: '#F06A2B', 3: '#C27C0E', 4: '#12A594', 5: '#30A46C' },
  dark: { new: '#8F877B', 1: '#FF6369', 2: '#FF8B4A', 3: '#FFB224', 4: '#0BD8B6', 5: '#3DD68C' },
} as const;

export function jlptColor(level: 1 | 2 | 3 | 4 | 5, isDark: boolean): string {
  return JLPT_COLORS[isDark ? 'dark' : 'light'][level];
}

/** Colour of a writing status; `null` is New. */
export function leitnerColor(status: 1 | 2 | 3 | 4 | 5 | null, isDark: boolean): string {
  return LEITNER_COLORS[isDark ? 'dark' : 'light'][status ?? 'new'];
}

/** `#RRGGBB` with an opacity, for soft fills behind coloured text. */
export function withAlpha(hex: string, alpha: number): string {
  const byte = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `${hex}${byte.toString(16).padStart(2, '0')}`;
}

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

/**
 * Corner radii: sm for small chips and badges, md for buttons, inputs and rows, lg for cards, prompts, tiles
 * and sheets, pill for rounded chips and toggles. Circles use half their size instead.
 */
export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

/** The small uppercase label over a card, section or sheet. */
export const SECTION_TITLE_STYLE = {
  fontFamily: Fonts.latin,
  fontSize: 13,
  fontWeight: '600',
  letterSpacing: 0.6,
  textTransform: 'uppercase',
} as const;

/** The title of a sheet (form, page or bottom sheet); Hiragino, as titles often hold kanji. */
export const SHEET_TITLE_STYLE = {
  fontFamily: Fonts.uiBold,
  fontSize: 18,
} as const;
