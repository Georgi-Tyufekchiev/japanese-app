import { StyleSheet } from 'react-native';

import { Fonts, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';

import { R, Scrim, TEXT_SHADOW } from './palette';

/** What the Songs screens over a video share: one song caption, one sheet or menu row, one pressed look. */
export const SHARED = StyleSheet.create({
  /** "Artist · Title" under a card's words. */
  captionName: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.note,
    lineHeight: 20,
    color: R.text,
    ...TEXT_SHADOW,
  },
  /** The line's status under it: a tier smaller. */
  captionSub: {
    marginTop: Spacing.xs,
    fontFamily: Fonts.latin,
    fontWeight: '600',
    fontSize: Type.sm,
    lineHeight: 18,
    color: R.text,
    ...TEXT_SHADOW,
  },
  /** What keeps a white icon legible over a bright picture. */
  iconShadow: {
    shadowColor: Scrim.shadow,
    shadowOpacity: 1,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    minHeight: 52,
  },
  rowLabel: {
    flexShrink: 1,
    ...TextStyles.rowTitle,
    color: R.text,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
