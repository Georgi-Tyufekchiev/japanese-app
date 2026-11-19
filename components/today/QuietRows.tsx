import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/**
 * The quiet rows at the foot of Today (Tricky kanji, Saved lines, the backup reminder, the sentence breakdown): no
 * boxes, one hairline between neighbours. Each child is a row; a row that has nothing to say is left out by the caller.
 */
export function QuietRows({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const rows = Children.toArray(children);
  return (
    <View>
      {rows.map((row, i) => (
        <View key={i}>
          {i > 0 ? <View style={[styles.separator, { backgroundColor: colors.border }]} /> : null}
          {row}
        </View>
      ))}
    </View>
  );
}

interface QuietRowProps {
  icon: LucideIcon;
  title: string;
  /** One line under the title. */
  detail: string;
  /** Amber for guidance (Tricky kanji); plain grey otherwise. Never vermilion: a row here is not a miss. */
  tone?: 'amber' | 'plain';
  accessibilityLabel: string;
  onPress: () => void;
}

/** One quiet row: a line icon, a title, one line and a chevron; the whole row is the button. */
export function QuietRow({ icon: Icon, title, detail, tone = 'plain', accessibilityLabel, onPress }: QuietRowProps) {
  const { colors } = useTheme();
  const amber = tone === 'amber';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Icon color={amber ? colors.amber : colors.textSecondary} size={IconSize.md} />
      <View style={styles.text}>
        <Text style={[styles.title, { color: amber ? colors.amberText : colors.text }]}>{title}</Text>
        <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={2}>
          {detail}
        </Text>
      </View>
      <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    minHeight: 44,
    paddingVertical: Spacing.sm,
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
    fontSize: Type.xs,
  },
});
