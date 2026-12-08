import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { InfoButton } from '@/components/InfoButton';
import { Section } from '@/components/Section';
import { SectionTitle } from '@/components/SectionTitle';
import { Spacing } from '@/constants/theme';

/** A Stats section: its title with the `?` beside it (how the numbers are worked out lives there), then the content. */
export function StatsSection({ title, info, children }: { title: string; info: string | string[]; children: ReactNode }) {
  return (
    <Section>
      <View style={styles.header}>
        <SectionTitle>{title}</SectionTitle>
        <InfoButton title={title} text={info} />
      </View>
      {children}
    </Section>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
});
