import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Fonts, Radius, Spacing, Type } from '@/constants/theme';

import { R, Scrim } from './palette';

interface SheetProps {
  title: string;
  onClose: () => void;
  bottomInset: number;
  reduceMotion: boolean;
  children: ReactNode;
}

/** A dark glass sheet over the bottom of the screen (Words, Timing); the scrim behind it closes it. */
export function Sheet({ title, onClose, bottomInset, reduceMotion, children }: SheetProps) {
  const { height } = useWindowDimensions();
  const [slide] = useState(() => new Animated.Value(reduceMotion ? 0 : 1));
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(slide, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduceMotion, slide]);
  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.6] });
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      <Animated.View style={[styles.sheet, { paddingBottom: Spacing.md + bottomInset, maxHeight: height * 0.72, transform: [{ translateY }] }]}>
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
          <Pressable onPress={onClose} accessibilityRole="button" style={styles.close} hitSlop={8}>
            <Text style={styles.closeLabel}>Close</Text>
          </Pressable>
        </View>
        {children}
      </Animated.View>
    </View>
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
    backgroundColor: Scrim.glass,
    borderTopWidth: 1,
    borderTopColor: Scrim.hairline,
    borderTopLeftRadius: Radius.lg + 6,
    borderTopRightRadius: Radius.lg + 6,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  title: {
    flex: 1,
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    color: R.text,
  },
  close: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.textSecondary,
  },
});
