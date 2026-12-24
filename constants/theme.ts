import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export { accentFill, gardenColors, OVERLAY_COLORS, withAlpha, type FillAccent, type GardenColors, type ThemeColors } from './colors';
// The phone's dark palette and the helpers that differ with it, under the shared names.
export { PhoneColors as Colors, SCRIM, SWITCH_ON, jlptColor, jlptTextColor, leitnerColor, leitnerTextColor } from './phoneColors';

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
  ms: 12,
  md: 16,
  lg: 24,
  xl: 40,
} as const;

/**
 * Font sizes by role. Mirrors Onigi Reader's reader/src/ui/tokens.css (--text-xs .. --text-2xl, --text-display) so the
 * two apps keep one scale; `note`, `body` and `title` are the phone's own. 12 is the floor: nothing smaller. Pick by
 * role, not by stepping up the ladder (`TextStyles` names the roles): xs captions and badges, sm meta, note secondary
 * lines, body row titles and reading text, md compact text, lg prominent lines, xl Japanese in a row, title a page's
 * heading, xxl a root screen's name, display a medium kanji or a big number, button the iOS button label. Large kanji (44, 56,
 * 120, 156) stay outside the scale, written where they are drawn.
 */
export const Type = {
  xs: 12,
  sm: 13,
  note: 14,
  md: 15,
  body: 16,
  lg: 18,
  xl: 22,
  title: 24,
  xxl: 28,
  display: 40,
  button: 17,
} as const;

/** Opacity of a pressed row, chip or link. */
export const PRESSED_OPACITY = 0.7;

/** Icon sizes: sm inline with small text or in a chip, md in a row or a button, lg in a header or a toolbar. */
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
  sm: 6,
  md: 10,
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

/**
 * A page's column: on a phone the whole width; on an iPad no wider than comfortable reading, in the middle. Spread it
 * into a scroll view's content style. Grids, prints, the player and the writing canvas may be wider.
 */
export const ReadingColumn = { width: '100%', maxWidth: 680, alignSelf: 'center' } as const;

/**
 * Text by role: family, size, weight, line height and tracking, never colour. Two weights (regular and 600).
 */
export const TextStyles = {
  /** A root screen's name beside the menu button. */
  rootTitle: { fontFamily: Fonts.latin, fontSize: Type.xxl, fontWeight: '600', lineHeight: 34, letterSpacing: -0.6 },
  /** A page's or a lesson's heading. */
  title: { fontFamily: Fonts.latin, fontSize: Type.title, fontWeight: '600', lineHeight: 30, letterSpacing: -0.4 },
  /** The heading over a group of rows, and a sheet's section. */
  sectionTitle: { fontFamily: Fonts.latin, fontSize: Type.body, fontWeight: '600', lineHeight: 22 },
  /** A row's English title. */
  rowTitle: { fontFamily: Fonts.latin, fontSize: Type.body, lineHeight: 22 },
  /** The line under a row's title. */
  rowDetail: { fontFamily: Fonts.latin, fontSize: Type.note, lineHeight: 20 },
  /** Counts and facts beside something. */
  meta: { fontFamily: Fonts.latin, fontSize: Type.sm, lineHeight: 18 },
  /** Reading text in English. */
  body: { fontFamily: Fonts.latin, fontSize: Type.body, lineHeight: 24 },
  /** A word or pattern in a row. */
  jpRow: { fontFamily: Fonts.kanji, fontSize: Type.xl, lineHeight: 32 },
  /** A Japanese sentence. */
  jpSentence: { fontFamily: Fonts.kanji, fontSize: Type.xl, lineHeight: 36 },
  /** The page's own Japanese (a pattern's title). */
  jpLead: { fontFamily: Fonts.kanji, fontSize: 34, lineHeight: 48 },
  /** A large count in serif numerals. */
  numeral: { fontFamily: Fonts.kanji, fontSize: Type.display, lineHeight: 48, fontVariant: ['tabular-nums'] },
} as const satisfies Record<string, TextStyle>;

/** The heading over a card, section or sheet: sentence case, semibold. */
export const SECTION_TITLE_STYLE = TextStyles.sectionTitle;

/** The title of a sheet, the same as a detail page's header title. */
export const SHEET_TITLE_STYLE = {
  fontFamily: Fonts.latin,
  fontSize: Type.button,
  fontWeight: '600',
} as const;
