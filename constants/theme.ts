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
}

export const Colors: Record<'light' | 'dark', ThemeColors> = {
  light: {
    background: '#F8F9FA',
    surface: '#FFFFFF',
    text: '#1C1C1E',
    textSecondary: '#6B7280',
    border: '#E2E8F0',
    gridLine: '#E2E8F0',
    vermilion: '#E5484D',
    indigo: '#3E63DD',
    sage: '#30A46C',
    amber: '#C27C0E',
  },
  dark: {
    background: '#121214',
    surface: '#1C1C1E',
    text: '#F2F2F7',
    textSecondary: '#8E8E93',
    border: '#2C2C2E',
    gridLine: '#3A3A3C',
    vermilion: '#E5484D',
    indigo: '#3E63DD',
    sage: '#30A46C',
    amber: '#FFB224',
  },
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
