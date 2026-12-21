import { Colors } from '@/constants/theme';

/**
 * Reels is the one screen that is always dark, whatever the phone's appearance (docs/songs.md 11.2): its colours are
 * the dark tokens, so amber and sage are the shades that read on a video.
 */
export const R = Colors.dark;

/** Plain black overlays on the video (scrims, the dim, the glass of the bubble and the sheets). */
export const Scrim = {
  dim: 'rgba(0,0,0,0.22)',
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

/** The width the rail and its margin take on the right: bubbles and lines stay out of it. */
export const RAIL_ZONE = 72;

/** The lyric's gentle shadow (a larger one than the labels'). */
export const LYRIC_SHADOW = {
  textShadowColor: Scrim.shadow,
  textShadowOffset: { width: 0, height: 2 },
  textShadowRadius: 10,
} as const;
