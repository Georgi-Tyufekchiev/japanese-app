import { X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { IconSize, MaxScale, PRESSED_OPACITY, Spacing, TextStyles, Type, Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** The top of a full-screen writing page for one kanji: close, the kanji and its meaning (never cut off). */
export function WritingHeader({
  literal,
  meaning,
  onClose,
  onLayout,
}: {
  literal: string;
  /** Undefined while the kanji loads. */
  meaning?: string;
  onClose: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.header} onLayout={onLayout}>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
        style={({ pressed }) => [styles.close, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <X color={colors.text} size={IconSize.lg} />
      </Pressable>
      <View style={styles.title}>
        <Text style={[styles.literal, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
          {literal}
        </Text>
        {meaning ? <Text style={[styles.meaning, { color: colors.textSecondary }]}>{meaning}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  // The glyph, not the 44 pt box, lines up with the page margin.
  close: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    marginRight: -Spacing.sm,
  },
  title: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.sm,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
  },
  meaning: {
    ...TextStyles.body,
    flexShrink: 1,
  },
});
