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
 * Font sizes by role. Mirrors Onigi Reader's reader/src/ui/tokens.css (--text-xs .. --text-2xl, --text-display) so the
 * two apps keep one scale. 12 is the floor: nothing smaller. Pick by role, not by stepping up the ladder: xs captions
 * and badges, sm section titles and secondary lines, md body text and rows, lg sheet titles and prominent lines, xl and
 * xxl headings and headwords, display a medium kanji or a big number, button the iOS button label. Large kanji (44, 56,
 * 120, 156) stay outside the scale, written where they are drawn.
 */
export const Type = {
  xs: 12,
  sm: 13,
  md: 15,
  lg: 18,
  xl: 22,
  xxl: 28,
  display: 40,
  button: 17,
} as const;

/** Icon sizes: sm inline with small text or in a chip, md in a row or a button, lg in a header or a toolbar. */
/** Opacity of a pressed row, chip or link. */
export const PRESSED_OPACITY = 0.7;

/** The side inset of a button in a screen header (the Settings gear, Review's gear), so both sit alike. */
export const HEADER_BUTTON_INSET = Spacing.md;

export const IconSize = {
  sm: 16,
  md: 20,
  lg: 24,
} as const;

/**
 * `maxFontSizeMultiplier` caps for Dynamic Type: display for big kanji and headwords (already large, they would push
 * the page apart), label for the tab bar and dense chips (fixed space). Body text is never capped.
 */
export const MaxScale = {
  display: 1.3,
  label: 1.5,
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

/** The small label over a card, section or sheet: sentence case, semibold. */
export const SECTION_TITLE_STYLE = {
  fontFamily: Fonts.latin,
  fontSize: Type.sm,
  fontWeight: '600',
} as const;

/** The title of a sheet (form, page or bottom sheet); Hiragino, as titles often hold kanji. */
export const SHEET_TITLE_STYLE = {
  fontFamily: Fonts.uiBold,
  fontSize: Type.lg,
} as const;
