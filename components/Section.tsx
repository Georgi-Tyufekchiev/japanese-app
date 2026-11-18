import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { SectionTitle } from '@/components/SectionTitle';
import { Spacing } from '@/constants/theme';

interface SectionProps {
  title?: string;
  /** Shown at the right end of the title row, e.g. a small picker (as on `Card`). */
  action?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * A section of a reading page (the kanji page, a word, a grammar pattern, a saved line) without a box: the small
 * uppercase title, then the content. No border, background or padding, so it sits on the page's own margins; the
 * screen puts `gap: Spacing.xl` between Sections. Same props as `Card`, so a swap is drop-in; keep `Card` for things
 * you tap.
 */
export function Section({ title, action, children, style }: SectionProps) {
  return (
    <View style={[styles.section, style]}>
      {title && action ? (
        <View style={styles.header}>
          <SectionTitle style={styles.headerTitle}>{title}</SectionTitle>
          {action}
        </View>
      ) : title ? (
        <SectionTitle>{title}</SectionTitle>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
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
});
