import { Platform, type ViewStyle } from 'react-native';

export * from './colors';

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

/**
 * A faint 1 pt outline for a photo or print, so its edge holds against the page: pure black in light mode, pure white
 * in dark mode (a tinted outline picks up the surface under it and reads as dirt).
 */
export function imageOutline(isDark: boolean): Pick<ViewStyle, 'borderWidth' | 'borderColor'> {
  return { borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' };
}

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
