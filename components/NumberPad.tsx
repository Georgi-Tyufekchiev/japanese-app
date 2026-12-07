import { Delete } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

const ROWS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']] as const;

/**
 * The on-screen keypad of number listening (docs/number-listening.md 4.2): 0 to 9 and ⌫ in a 3 × 4 grid. It replaces
 * the system number pad, which has no Done key, covers the screen and can't move between fields.
 */
export function NumberPad({ onDigit, onDelete }: { onDigit: (digit: string) => void; onDelete: () => void }) {
  const { colors } = useTheme();
  const key = (digit: string) => (
    <Pressable
      key={digit}
      onPress={() => onDigit(digit)}
      accessibilityRole="button"
      accessibilityLabel={digit}
      style={({ pressed }) => [
        styles.key,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <Text style={[styles.digit, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.label}>
        {digit}
      </Text>
    </Pressable>
  );
  return (
    <View style={styles.pad}>
      {ROWS.map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map(key)}
        </View>
      ))}
      <View style={styles.row}>
        <View style={styles.blank} />
        {key('0')}
        <Pressable
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel="Delete"
          style={({ pressed }) => [styles.key, styles.delete, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Delete color={colors.textSecondary} size={IconSize.lg} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: {
    gap: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  key: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  delete: {
    borderWidth: 0,
  },
  blank: {
    flex: 1,
  },
  digit: {
    fontFamily: Fonts.latin,
    fontSize: Type.xl,
    lineHeight: 30,
    fontVariant: ['tabular-nums'],
  },
});
