/**
 * The phone's palette. `colors.ts` also feeds Onigi Reader on the PC, so the phone's own dark mode (a deep indigo page,
 * periwinkle controls, warm off-white ink) lives here and `theme.ts` exports it under the shared names. Light mode is
 * the shared palette.
 */
import {
  Colors as Shared,
  jlptColor as sharedJlptColor,
  jlptTextColor as sharedJlptTextColor,
  leitnerColor as sharedLeitnerColor,
  leitnerTextColor as sharedLeitnerTextColor,
  type ThemeColors,
} from './colors';

type Level = 1 | 2 | 3 | 4 | 5;

export const PhoneColors: Record<'light' | 'dark', ThemeColors> = {
  light: Shared.light,
  dark: {
    background: '#161E32',
    surface: '#202B45',
    text: '#FFF9EF',
    textSecondary: '#BCC8E0',
    border: '#35415B',
    gridLine: '#3F4C6A',
    // The dark accents are light, so one shade does for text, borders and fills, with ink on the fill.
    indigo: '#ACC6FF',
    sage: '#7DE4B7',
    vermilion: '#FFABA1',
    amber: '#FFD078',
    indigoText: '#ACC6FF',
    sageText: '#7DE4B7',
    vermilionText: '#FFABA1',
    amberText: '#FFD078',
    indigoFill: '#ACC6FF',
    sageFill: '#7DE4B7',
    vermilionFill: '#FFABA1',
    amberFill: '#FFD078',
    indigoSoft: '#28395B',
    sageSoft: '#1E3F45',
    vermilionSoft: '#45303F',
    amberSoft: '#40392F',
    onAccent: '#161E32',
    onSolid: '#161E32',
    onMidtone: '#161E32',
    onAmberFill: '#161E32',
  },
};

/**
 * A switch's track when on, in both modes: the light indigo. iOS keeps the thumb white, so the dark mode's periwinkle is
 * too pale for it.
 */
export const SWITCH_ON = Shared.light.indigo;

/** The dimmed page behind a sheet or the drawer. */
export const SCRIM = 'rgba(8, 12, 24, 0.6)';

/** On the navy page N4 and N3 are under 4.5:1 as small text on their tint, so their text is lifted. */
const DARK_JLPT_TEXT: Partial<Record<Level, string>> = { 4: '#94AAFF', 3: '#C49DF4' };

/** New is a cool grey here, to sit on navy; the shared warm grey reads as a stain. */
const DARK_NEW = '#8D96AE';
const DARK_NEW_TEXT = '#AAB3C9';

export const jlptColor = sharedJlptColor;

export function jlptTextColor(level: Level, isDark: boolean): string {
  return (isDark ? DARK_JLPT_TEXT[level] : undefined) ?? sharedJlptTextColor(level, isDark);
}

/** Colour of a writing status; `null` is New. */
export function leitnerColor(status: Level | null, isDark: boolean): string {
  return status === null && isDark ? DARK_NEW : sharedLeitnerColor(status, isDark);
}

export function leitnerTextColor(status: Level | null, isDark: boolean): string {
  return status === null && isDark ? DARK_NEW_TEXT : sharedLeitnerTextColor(status, isDark);
}
