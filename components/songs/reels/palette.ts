import { Colors } from '@/constants/theme';

/**
 * Reels is the one screen that is always dark, whatever the phone's appearance (docs/songs.md 11.2): its colours are
 * the dark tokens, so amber and sage are the shades that read on a video.
 */
export const R = Colors.dark;

/** Plain black overlays on the picture. */
export const Scrim = {
  /** over the blurred cover behind an album cover */
  still: 'rgba(0,0,0,0.38)',
  glass: 'rgba(0,0,0,0.82)',
  toast: 'rgba(0,0,0,0.72)',
  sheetScrim: 'rgba(0,0,0,0.35)',
  hairline: 'rgba(255,255,255,0.22)',
  shadow: 'rgba(0,0,0,0.8)',
} as const;

/** The legible shadow behind every white letter over a bright clip. */
export const TEXT_SHADOW = {
  textShadowColor: Scrim.shadow,
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 6,
} as const;

/** A human translation under a lyric line: white, a little softer than the line itself. */
export const TRANSLATION_TEXT = 'rgba(255,255,255,0.85)';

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

/** The tints behind a highlighted word (a quiz's word, a Remember card's word) and the dark pills of the quiz choices. */
export const Tint = {
  amber: 'rgba(255,178,36,0.28)',
  amberSlot: 'rgba(255,178,36,0.32)',
  /** the word whose panel is open */
  picked: 'rgba(255,255,255,0.2)',
  sage: 'rgba(61,214,140,0.2)',
  sageGlow: 'rgba(61,214,140,0.9)',
  pill: 'rgba(20,18,30,0.94)',
  /** a phrase of the breakdown's English line, on a sheet */
  chunk: 'rgba(255,255,255,0.08)',
  pillBorder: 'rgba(255,255,255,0.3)',
} as const;

/** A choice and a button under a quiz are at least this tall (above the 44 minimum: the quiz is played by thumb). */
export const CHOICE_HEIGHT = 56;
