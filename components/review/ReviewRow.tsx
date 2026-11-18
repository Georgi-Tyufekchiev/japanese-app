import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface ReviewRowProps {
  icon: LucideIcon;
  title: string;
  /** One line under the title, e.g. "3 to revisit: 日 月 火" or "4 lists". */
  detail?: string;
  /** Amber on its soft tint for guidance (Tricky kanji, keeps slipping); plain for a practice kind or a destination. */
  tone?: 'amber' | 'plain';
  disabled?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}

/** One row of the Review tab's Practice list: a line icon, a title, one line and a chevron. The whole row is the button. */
export function ReviewRow({
  icon: Icon,
  title,
  detail,
  tone = 'plain',
  disabled = false,
  accessibilityLabel,
  onPress,
}: ReviewRowProps) {
  const { colors } = useTheme();
  const amber = tone === 'amber';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.row,
        amber ? { backgroundColor: colors.amberSoft } : styles.plain,
        { opacity: disabled ? 0.45 : pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <Icon color={amber ? colors.amber : colors.textSecondary} size={IconSize.md} />
      <View style={styles.text}>
        <Text style={[styles.title, { color: amber ? colors.amberText : colors.text }]}>{title}</Text>
        {detail ? (
          <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      <ChevronRight color={amber ? colors.amber : colors.textSecondary} size={IconSize.sm} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
  },
  plain: {
    paddingHorizontal: Spacing.xs,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
});
