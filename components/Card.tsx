import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Radius, SECTION_TITLE_STYLE, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

interface CardProps {
  title?: string;
  /** Shown at the right end of the title row, e.g. a small picker. */
  action?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Card({ title, action, children, style }: CardProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
      {title && action ? (
        <View style={styles.header}>
          <Text style={[styles.title, styles.headerTitle, { color: colors.textSecondary }]}>{title}</Text>
          {action}
        </View>
      ) : title ? (
        <Text style={[styles.title, { color: colors.textSecondary }]}>{title}</Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  headerTitle: {
    flex: 1,
  },
  title: {
    ...SECTION_TITLE_STYLE,
  },
});
