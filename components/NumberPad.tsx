import { Delete } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

const ROWS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']] as const;
/** Three rows on a short screen: 0 and ⌫ move into a fourth column. */
const SHORT_ROWS = [['1', '2', '3', '⌫'], ['4', '5', '6', '0'], ['7', '8', '9', '']] as const;

/**
 * The on-screen keypad of number listening (docs/number-listening.md 4.2): 0 to 9 and ⌫ in a 3 × 4 grid (4 × 3 on a
 * short screen). It replaces
 * the system number pad, which has no Done key, covers the screen and can't move between fields.
 */
export function NumberPad({ onDigit, onDelete, short = false }: {
  onDigit: (digit: string) => void;
  onDelete: () => void;
  /** A short screen: three rows of 44 pt keys, so the answer above stays in view. */
  short?: boolean;
}) {
  const { colors } = useTheme();
  const key = (digit: string) => (
    <Pressable
      key={digit}
      onPress={() => onDigit(digit)}
      accessibilityRole="button"
      accessibilityLabel={digit}
      style={({ pressed }) => [
        styles.key,
        short && styles.short,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <Text style={[styles.digit, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.label}>
        {digit}
      </Text>
    </Pressable>
  );
  const remove = (
    <Pressable
      key="delete"
      onPress={onDelete}
      accessibilityRole="button"
      accessibilityLabel="Delete"
      style={({ pressed }) => [styles.key, short && styles.short, styles.delete, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Delete color={colors.textSecondary} size={IconSize.lg} />
    </Pressable>
  );
  const blank = <View key="blank" style={styles.blank} />;
  return (
    <View style={styles.pad}>
      {(short ? SHORT_ROWS : ROWS).map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map((k) => (k === '⌫' ? remove : k === '' ? blank : key(k)))}
        </View>
      ))}
      {short ? null : (
        <View style={styles.row}>
          {blank}
          {key('0')}
          {remove}
        </View>
      )}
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
  short: {
    minHeight: 44,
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
