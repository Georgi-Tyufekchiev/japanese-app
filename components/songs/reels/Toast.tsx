import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Radius, Spacing, Type } from '@/constants/theme';

import { R, Scrim } from './palette';

export interface ToastData {
  id: number;
  text: string;
  /** The Undo button; the toast stays for `UNDO_MS` when there is one. */
  undo?: () => void;
  /** 'amber': guidance (the video cannot play here), in the amber text shade. */
  tone?: 'amber';
}

/** A small pill at the top of the screen, with an optional Undo. */
export function Toast({ toast, topInset }: { toast: ToastData; topInset: number }) {
  return (
    <View style={[styles.wrap, { top: topInset + 12 }]} pointerEvents="box-none" accessibilityLiveRegion="polite">
      <View style={styles.pill}>
        <Text style={[styles.text, toast.tone === 'amber' && styles.amber]} numberOfLines={2}>
          {toast.text}
        </Text>
        {toast.undo ? (
          <Pressable onPress={toast.undo} accessibilityRole="button" style={({ pressed }) => [styles.undo, pressed && styles.pressed]}>
            <Text style={styles.undoLabel}>Undo</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 64,
    right: 64,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingLeft: Spacing.md,
    paddingRight: Spacing.sm,
    minHeight: 40,
    backgroundColor: Scrim.toast,
    borderRadius: Radius.pill,
  },
  text: {
    flexShrink: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.text,
    paddingVertical: Spacing.sm,
  },
  amber: {
    color: R.amberText,
  },
  undo: {
    minHeight: 32,
    minWidth: 44,
    paddingHorizontal: Spacing.md - 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: R.amberFill,
  },
  undoLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.sm,
    color: R.onAmberFill,
  },
  pressed: {
    opacity: 0.7,
  },
});
