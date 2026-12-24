import { StyleSheet, Text, View } from 'react-native';

import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { WordBadge } from '@/utils/grammarNotes';

/**
 * Exception flags (ends in い · still な, looks like a ru-verb, irregular) as amber ✦ "remember this" text;
 * other notes (+ negative, also a noun) in grey. Plain text, no boxes.
 */
export function WordBadges({ badges }: { badges: readonly WordBadge[] }) {
  const { colors } = useTheme();
  if (badges.length === 0) return null;
  return (
    <View style={styles.row}>
      {badges.map((badge) => {
        const warning = badge.tone === 'warning';
        return (
          <Text key={badge.label} style={[styles.badge, { color: warning ? colors.amberText : colors.textSecondary }]}>
            {warning ? '✦ ' : ''}
            {badge.label}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.ms,
  },
  badge: {
    ...TextStyles.meta,
  },
});
