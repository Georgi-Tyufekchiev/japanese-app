import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Fonts, PRESSED_OPACITY, Radius, SHEET_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { AlwaysDark } from '@/hooks/useTheme';

import { R, Scrim } from './palette';

interface SheetProps {
  title: string;
  onClose: () => void;
  /** "Close" unless closing goes back to something ("Resume"). */
  closeLabel?: string;
  bottomInset: number;
  reduceMotion: boolean;
  /** The content scrolls to the edge of the screen and keeps the bottom inset itself. */
  scrolls?: boolean;
  /** Drawn over the sheet and its scrim, inside what VoiceOver keeps to (a toast with Undo). */
  overlay?: ReactNode;
  children: ReactNode;
}

/**
 * A dark sheet over the bottom of the screen (Words, Timing), looking as `BottomSheet` does but drawn in the screen
 * (not a Modal), so the toast's Undo stays over it; the scrim behind it closes it. It is modal to VoiceOver (the escape
 * gesture closes it). It slides in over
 * 280 ms and out over 200 (shorter), the scrim fading with it; Reduce Motion: no slide.
 */
export function Sheet({ title, onClose, closeLabel = 'Close', bottomInset, reduceMotion, scrolls = false, overlay, children }: SheetProps) {
  const { height } = useWindowDimensions();
  const [slide] = useState(() => new Animated.Value(reduceMotion ? 0 : 1));
  const closing = useRef(false);
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(slide, { toValue: 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduceMotion, slide]);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (reduceMotion) {
      onClose();
      return;
    }
    Animated.timing(slide, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => onClose());
  };
  // As tall as the sheet can be, so it slides out of sight whatever it holds.
  const maxHeight = height * 0.72;
  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [0, maxHeight] });
  const scrimOpacity = slide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  // Dark whatever the phone's appearance, shared rows and buttons included (the gap game's sheets are these too).
  return (
    <AlwaysDark value>
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal onAccessibilityEscape={close} collapsable={false}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: scrimOpacity }]} pointerEvents="none">
        <View style={styles.scrim} />
      </Animated.View>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button" accessibilityLabel={closeLabel} />
      <Animated.View style={[styles.sheet, { paddingBottom: scrolls ? 0 : Spacing.md + bottomInset, maxHeight, transform: [{ translateY }] }]}>
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header" numberOfLines={2}>
            {title}
          </Text>
          <Pressable onPress={close} accessibilityRole="button" style={({ pressed }) => [styles.close, pressed && styles.pressed]} hitSlop={8}>
            <Text style={styles.closeLabel}>{closeLabel}</Text>
          </Pressable>
        </View>
        {children}
      </Animated.View>
      {overlay}
    </View>
    </AlwaysDark>
  );
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFill as object,
    backgroundColor: Scrim.sheetScrim,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    backgroundColor: R.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  title: {
    flex: 1,
    ...SHEET_TITLE_STYLE,
    fontSize: Type.lg,
    color: R.text,
    fontVariant: ['tabular-nums'],
  },
  close: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  closeLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    color: R.indigoText,
  },
});
