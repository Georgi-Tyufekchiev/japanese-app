import { Colors, SCRIM, withAlpha } from '@/constants/theme';

/**
 * Reels is the one screen that is always dark, whatever the phone's appearance (docs/songs.md 11.2): its colours are
 * the phone's dark palette (`constants/phoneColors.ts`).
 */
export const R = Colors.dark;

/**
 * The layers over a picture. The words stand on a fade of the page's indigo (`SHADE`), at least `SHADE_AT_WORDS` dense
 * where the first of them is: white then reads at 4.5:1 even over a white frame.
 */
export const SHADE = R.background;
export const SHADE_AT_WORDS = 0.68;

export const Scrim = {
  /** over the blurred cover behind an album cover */
  still: withAlpha(R.background, 0.55),
  /** a cue's and a top button's backing over the picture */
  glass: withAlpha(R.background, 0.9),
  disc: withAlpha(R.background, 0.62),
  toast: withAlpha(R.surface, 0.97),
  sheetScrim: SCRIM,
  /** the line's progress track, and marks over the picture */
  hairline: withAlpha(R.text, 0.24),
  shadow: 'rgba(0,0,0,0.8)',
} as const;

/** The legible shadow behind every light letter over a bright clip. */
export const TEXT_SHADOW = {
  textShadowColor: Scrim.shadow,
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 6,
} as const;

/** A human translation under a lyric line: a little softer than the line itself. */
export const TRANSLATION_TEXT = withAlpha(R.text, 0.9);

/** The width the rail and its margin take on the right: lines stay out of it. */
export const RAIL_ZONE = 72;

/** The lyric's gentle shadow (a larger one than the labels'). */
export const LYRIC_SHADOW = {
  textShadowColor: Scrim.shadow,
  textShadowOffset: { width: 0, height: 2 },
  textShadowRadius: 10,
} as const;

/** The top row (Back, the gear) under the status bar. */
export const HEADER_HEIGHT = 52;

/** The rail with all five buttons (52 each, 8 apart): an album cover ends above it. */
export const RAIL_HEIGHT = 5 * 52 + 4 * 8;

/**
 * The tints behind a highlighted word (a quiz's word, a Remember card's word), the one indigo of what is chosen, and
 * the boxes of the quiz choices (outlined, as every answer choice).
 */
export const Tint = {
  amber: withAlpha(R.amber, 0.28),
  amberSlot: withAlpha(R.amber, 0.32),
  /** the word whose panel is open, the line being sung in Timing */
  picked: withAlpha(R.indigo, 0.3),
  sage: withAlpha(R.sage, 0.22),
  sageGlow: withAlpha(R.sage, 0.9),
  pill: withAlpha(R.surface, 0.94),
  pillBorder: R.textSecondary,
} as const;

/** A choice and a button under a quiz are at least this tall (above the 44 minimum: the quiz is played by thumb). */
export const CHOICE_HEIGHT = 56;
