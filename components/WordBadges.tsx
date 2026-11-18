import { StyleSheet, Text, View } from 'react-native';

import { Fonts, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { WordBadge } from '@/utils/grammarNotes';

/**
 * Exception flags (ends in い · still な, looks like a ru-verb, irregular) as friendly amber "remember
 * this" tags; other notes (+ negative, also a noun) in grey.
 */
export function WordBadges({ badges }: { badges: readonly WordBadge[] }) {
  const { colors } = useTheme();
  if (badges.length === 0) return null;
  return (
    <View style={styles.row}>
      {badges.map((badge) => {
        const warning = badge.tone === 'warning';
        return (
          <Text
            key={badge.label}
            style={[
              styles.badge,
              {
                color: warning ? colors.amberText : colors.textSecondary,
                backgroundColor: warning ? colors.amberSoft : colors.border,
              },
            ]}
          >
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
    gap: Spacing.xs,
  },
  badge: {
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
});
