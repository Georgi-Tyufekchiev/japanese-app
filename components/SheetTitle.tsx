import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaxScale, PRESSED_OPACITY, SHEET_TITLE_STYLE, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface SheetTitleProps {
  children?: string;
  /** The sheet's visible way out: "Cancel" leads where leaving discards input, "Done" trails otherwise. */
  close?: 'Done' | 'Cancel';
  /** At the right, where Done would be (a "?" beside a Cancel). */
  trailing?: ReactNode;
}

/** Title rendered inside a form sheet's content, in place of a native header, with the sheet's Done or Cancel. */
export function SheetTitle({ children, close, trailing }: SheetTitleProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const button = close ? (
    <Pressable
      onPress={() => router.back()}
      accessibilityRole="button"
      style={({ pressed }) => [styles.close, close === 'Done' && styles.end, pressed && styles.pressed]}
    >
      <Text style={[styles.closeLabel, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
        {close}
      </Text>
    </Pressable>
  ) : null;
  return (
    <View style={styles.row}>
      {/* Both sides are as wide, so the title stays centred. */}
      <View style={styles.side}>{close === 'Cancel' ? button : null}</View>
      <View style={styles.middle}>
        {children ? (
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header" numberOfLines={2}>
            {children}
          </Text>
        ) : null}
      </View>
      <View style={[styles.side, styles.end]}>{close === 'Done' ? button : trailing}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  side: {
    minWidth: 64,
  },
  end: {
    alignItems: 'flex-end',
  },
  middle: {
    flex: 1,
  },
  title: {
    ...SHEET_TITLE_STYLE,
    textAlign: 'center',
  },
  close: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
  },
  closeLabel: {
    ...TextStyles.rowTitle,
    fontWeight: '600',
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
