import { R } from '@/components/songs/reels/palette';

export { R, Scrim, Tint, TEXT_SHADOW, LYRIC_SHADOW, CHOICE_HEIGHT } from '@/components/songs/reels/palette';

/** The gap game's own tints (the Reels palette's accents at the strengths the prototype used on its dark stage). */
export const Game = {
  /** the stage behind the lyrics */
  stage: 'rgba(255,255,255,0.05)',
  stageBorder: 'rgba(255,255,255,0.14)',
  /** a choice at rest, and its border */
  choice: 'rgba(255,255,255,0.08)',
  choiceBorder: 'rgba(255,255,255,0.22)',
  right: 'rgba(61,214,140,0.38)',
  lit: 'rgba(61,214,140,0.24)',
  wrong: 'rgba(255,90,96,0.3)',
  missSlot: 'rgba(255,90,96,0.14)',
  /** an open gap, and the active one */
  slot: 'rgba(255,255,255,0.1)',
  slotActive: 'rgba(255,255,255,0.24)',
  /** the active gap in Fever */
  slotFever: 'rgba(255,178,36,0.4)',
  slotBar: 'rgba(157,176,255,0.18)',
  /** Listen: the soft bars standing for hidden words */
  soft: 'rgba(255,255,255,0.22)',
  /** the sage flash over a line cleared without a miss */
  clear: 'rgba(61,214,140,0.25)',
  /** the countdown / paused veil over the video */
  veil: 'rgba(10,8,22,0.55)',
  stageFever: R.amberFill,
} as const;
