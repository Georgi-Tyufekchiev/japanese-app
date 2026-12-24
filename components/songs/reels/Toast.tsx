import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';

import { R, Scrim } from './palette';

export interface ToastData {
  id: number;
  text: string;
  /** The Undo button; the toast stays for `UNDO_MS` when there is one. */
  undo?: () => void;
  /** 'amber': guidance (the video cannot play here), in the amber text shade. */
  tone?: 'amber';
}

const ENTER_MS = 160;
const EXIT_MS = 100; // the exit is shorter than the enter
const RISE = 6;

/**
 * A small bar at the top of the screen, with an optional Undo. It fades and settles in (opacity and 6 pt), and when
 * `toast` becomes null it fades out and lifts a little before it leaves; Reduce Motion: at once.
 */
export function Toast({ toast, topInset, reduceMotion = false }: { toast: ToastData | null; topInset: number; reduceMotion?: boolean }) {
  const [shown, setShown] = useState<ToastData | null>(toast);
  const [progress] = useState(() => new Animated.Value(toast ? 1 : 0));
  // The last toast shown, kept while its exit runs (set while rendering, as React advises for state from props).
  if (toast && toast !== shown) setShown(toast);
  useEffect(() => {
    if (toast) {
      if (reduceMotion) progress.setValue(1);
      else Animated.timing(progress, { toValue: 1, duration: ENTER_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      return;
    }
    if (reduceMotion) {
      progress.setValue(0);
      return;
    }
    Animated.timing(progress, { toValue: 0, duration: EXIT_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
      if (finished) setShown(null);
    });
  }, [toast, reduceMotion, progress]);
  const view = toast ?? (reduceMotion ? null : shown); // a new toast shows at once; a cleared one stays until its exit has run
  if (!view) return null;
  const leaving = toast === null;
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [-RISE, 0] });
  return (
    <View style={[styles.wrap, { top: topInset + 12 }]} pointerEvents="box-none" accessibilityLiveRegion="polite">
      <Animated.View style={[styles.pill, { opacity: progress, transform: [{ translateY }] }]} pointerEvents={leaving ? 'none' : 'auto'}>
        <Text style={[styles.text, view.tone === 'amber' && styles.amber]} numberOfLines={2}>
          {view.text}
        </Text>
        {view.undo ? (
          // 32 pt to look at, 44 pt to hit: the bar is 40 high, so the slop stays inside it and its margin.
          <Pressable
            onPress={view.undo}
            accessibilityRole="button"
            hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}
            style={({ pressed }) => [styles.undo, pressed && styles.pressed]}
          >
            <Text style={styles.undoLabel}>Undo</Text>
          </Pressable>
        ) : null}
      </Animated.View>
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
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: R.border,
  },
  text: {
    flexShrink: 1,
    ...TextStyles.rowDetail,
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
    borderRadius: Radius.sm,
    backgroundColor: R.indigoFill,
  },
  undoLabel: {
    fontFamily: Fonts.latin,
    fontWeight: '600',
    fontSize: Type.note,
    color: R.onAccent,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
