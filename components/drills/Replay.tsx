import { Volume2 } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** What leads a question asked by ear: the replay button and Slower, on the page's left edge. */
export function Replay({ onPlay, onSlower, small = false }: {
  onPlay: () => void;
  onSlower: () => void;
  /** A shorter button where the screen is short (the keypad under it). */
  small?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <SquishPressable
        onPress={onPlay}
        accessibilityRole="button"
        accessibilityLabel="Play again"
        style={[styles.play, small && styles.playSmall, { backgroundColor: colors.indigoSoft }]}
      >
        <Volume2 color={colors.indigo} size={IconSize.lg} />
      </SquishPressable>
      <Pressable
        onPress={onSlower}
        accessibilityRole="button"
        accessibilityLabel="Play slower"
        style={({ pressed }) => [styles.slow, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <Text style={[styles.slowLabel, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
          Slower
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  play: { width: 72, height: 72, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  playSmall: { width: 44, height: 44 },
  slow: { minHeight: 44, minWidth: 44, paddingHorizontal: Spacing.sm, justifyContent: 'center' },
  slowLabel: { ...TextStyles.rowDetail, fontWeight: '600' },
});
