import { ScrollView, StyleSheet, Text } from 'react-native';

import { Card } from '@/components/Card';
import { DistributionBars } from '@/components/DistributionBars';
import { Fonts, Spacing } from '@/constants/theme';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useTheme } from '@/hooks/useTheme';
import { leitnerName } from '@/types/kanji';

/** Stage 1 shell: shows what is queued. The writing canvas and flashcard sessions land in Stage 2. */
export default function ReviewScreen() {
  const { colors } = useTheme();
  const { stats } = useDashboardStats();

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Card title="Flashcards (SM-2)">
        <Text style={[styles.value, { color: colors.text }]}>{stats?.srsDueCount ?? '–'}</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>cards due now</Text>
      </Card>
      <Card title="Writing progress">
        {stats ? (
          <DistributionBars
            labelWidth={76}
            items={[
              { key: 'new', label: 'New', count: stats.newCount },
              ...stats.byLeitnerBox.map(({ box, count }) => ({ key: String(box), label: leitnerName(box), count })),
            ]}
          />
        ) : null}
      </Card>
      <Text style={[styles.body, { color: colors.textSecondary }]}>
        Review sessions with the writing canvas and stroke validation arrive in the next stage.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  value: {
    fontFamily: Fonts.latin,
    fontSize: 32,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
});
