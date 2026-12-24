import { withAlpha } from '@/constants/theme';
import { CHOICE_HEIGHT, R } from '@/components/songs/reels/palette';

export { CHOICE_HEIGHT, R };
export { Scrim } from '@/components/songs/reels/palette';

/** A choice of the game is at least this tall, and four of them (2 x 2) keep this much room between turns. */
export const CHOICE_MIN = CHOICE_HEIGHT + 8;

/** The gap game's own tints of the phone palette: the blanks in a line, and the veil over the video. */
export const Game = {
  /** an open gap, the active one, and one in a line still hidden */
  slot: withAlpha(R.text, 0.1),
  slotActive: R.indigoSoft,
  slotBar: withAlpha(R.indigo, 0.18),
  /** Listen: the soft bars standing for hidden words */
  soft: withAlpha(R.text, 0.22),
  /** the sage flash over a line cleared without a miss */
  clear: R.sageSoft,
  /** the countdown veil and the cover's dim over the video */
  veil: withAlpha(R.background, 0.55),
} as const;
