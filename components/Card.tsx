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

/** A surface for something you tap or a real material (a sheet of work); reading and lists use `Section` and `ListRow`. */
export function Card({ title, action, children, style }: CardProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }, style]}>
      {title && action ? (
        <View style={styles.header}>
          <Text style={[styles.title, styles.headerTitle, { color: colors.text }]}>{title}</Text>
          {action}
        </View>
      ) : title ? (
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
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
