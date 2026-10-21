import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

export interface KeepGoingOption {
  label: string;
  /** One line on what it does, e.g. "Doesn't move kanji up". */
  detail: string;
  onPress: () => void;
}

/** "Keep going" choices on a session summary: more practice, or more new items than the daily limit. */
export function KeepGoing({ options }: { options: KeepGoingOption[] }) {
  const { colors } = useTheme();
  if (options.length === 0) return null;
  return (
    <View style={styles.list}>
      <Text style={[styles.title, { color: colors.textSecondary }]}>Keep going</Text>
      {options.map((option) => (
        <Pressable
          key={option.label}
          onPress={option.onPress}
          accessibilityRole="button"
          accessibilityHint={option.detail}
          style={({ pressed }) => [styles.option, { borderColor: colors.indigo, opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={[styles.label, { color: colors.indigo }]}>{option.label}</Text>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>{option.detail}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.sm,
  },
  title: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  option: {
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    gap: 2,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '600',
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    textAlign: 'center',
  },
});
