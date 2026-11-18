import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface ReviewRowProps {
  icon: LucideIcon;
  title: string;
  /** Short text after the title, e.g. "3 to revisit: 日 月 火" or "4 lists". */
  detail?: string;
  /** Amber on its soft tint for guidance (Tricky kanji, keeps slipping); plain for a destination (Lists). */
  tone?: 'amber' | 'plain';
  accessibilityLabel: string;
  onPress: () => void;
}

/** One line on the Review tab under the practice tiles: an icon, a title, a detail and a chevron. */
export function ReviewRow({ icon: Icon, title, detail, tone = 'plain', accessibilityLabel, onPress }: ReviewRowProps) {
  const { colors } = useTheme();
  const amber = tone === 'amber';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.row,
        amber ? { backgroundColor: colors.amberSoft } : styles.plain,
        { opacity: pressed ? 0.7 : 1 },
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
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: Spacing.sm,
  },
  title: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  detail: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
});
