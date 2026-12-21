import { StyleSheet } from 'react-native';

import { Fonts, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';

import { R, TEXT_SHADOW } from './palette';

/** What the Songs screens over a video share: one song caption, one sheet or menu row, one pressed look. */
export const SHARED = StyleSheet.create({
  /** "Artist · Title" under a card's words. */
  captionName: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    lineHeight: 21,
    color: R.text,
    ...TEXT_SHADOW,
  },
  /** The line's status under it: a tier smaller. */
  captionSub: {
    marginTop: Spacing.xs,
    fontFamily: Fonts.uiBold,
    fontSize: Type.sm,
    lineHeight: 18,
    color: R.text,
    ...TEXT_SHADOW,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    minHeight: 48,
  },
  rowLabel: {
    flexShrink: 1,
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
