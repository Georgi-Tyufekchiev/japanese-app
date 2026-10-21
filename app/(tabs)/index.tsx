import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { DistributionBars } from '@/components/DistributionBars';
import { Fonts, Spacing } from '@/constants/theme';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useTheme } from '@/hooks/useTheme';
import { LEITNER_RULE, leitnerName } from '@/types/kanji';

export default function DashboardScreen() {
  const { colors } = useTheme();
  const { stats, error } = useDashboardStats();

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.vermilion, fontFamily: Fonts.latin }}>{error}</Text>
      </View>
    );
  }

  if (!stats) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  const practised = stats.totalKanji - stats.newCount;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.hero, { color: colors.text }]}>漢字</Text>

      <View style={styles.tiles}>
        <Card style={styles.tile}>
          <Text style={[styles.tileValue, { color: colors.text }]}>{stats.totalKanji.toLocaleString()}</Text>
          <Text style={[styles.tileLabel, { color: colors.textSecondary }]}>Total kanji</Text>
          <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>
            {stats.joyoCount.toLocaleString()} Jōyō · {stats.jinmeiyoCount.toLocaleString()} Jinmeiyō
          </Text>
        </Card>
        <Card style={styles.tile}>
          <Text style={[styles.tileValue, { color: colors.text }]}>{practised.toLocaleString()}</Text>
          <Text style={[styles.tileLabel, { color: colors.textSecondary }]}>Practised</Text>
          <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>{stats.writingDueCount} writing · {stats.flashcardDueCount} flashcards due</Text>
        </Card>
      </View>

      <Card title="JLPT levels">
        <DistributionBars
          items={stats.byJlpt.map(({ level, count }) => ({
            key: String(level),
            label: level ? `N${level}` : 'Other',
            count,
          }))}
        />
      </Card>

      <Card title="Writing progress">
        <DistributionBars
          labelWidth={76}
          items={[
            { key: 'new', label: 'New', count: stats.newCount },
            ...stats.byLeitnerBox.map(({ box, count }) => ({ key: String(box), label: leitnerName(box), count })),
          ]}
        />
        <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>{LEITNER_RULE}</Text>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  hero: {
    fontFamily: Fonts.kanji,
    fontSize: 44,
    marginVertical: Spacing.sm,
  },
  tiles: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  tile: {
    flex: 1,
    gap: 2,
  },
  tileValue: {
    fontFamily: Fonts.latin,
    fontSize: 32,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
  },
  tileLabel: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  tileDetail: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
});
