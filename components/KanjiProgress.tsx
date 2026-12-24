import { StyleSheet, Text, View } from 'react-native';

import { AnimatedCount } from '@/components/AnimatedCount';
import { BoxLadder } from '@/components/BoxLadder';
import { JlptRings } from '@/components/JlptRings';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { DashboardStats, JlptLevel, LeitnerBox } from '@/types/kanji';

interface KanjiProgressProps {
  stats: DashboardStats;
  onPressLevel: (level: JlptLevel) => void;
  onPressBox: (box: LeitnerBox) => void;
}

/**
 * The whole distribution of writing progress (the Kanji tab's "Progress" sheet): how many kanji are started, the JLPT
 * rings (started per level) and the writing boxes as bars with how long each is remembered. Tapping a ring or a bar
 * filters the grid.
 */
export function KanjiProgress({ stats, onPressLevel, onPressBox }: KanjiProgressProps) {
  const { colors } = useTheme();
  const started = stats.totalKanji - stats.newCount;
  return (
    <View style={styles.progress}>
      <View
        style={styles.started}
        accessible
        accessibilityLabel={`${started} kanji started of ${stats.totalKanji} in the dictionary`}
      >
        <AnimatedCount value={started} style={[styles.startedValue, { color: colors.text }]} />
        <Text style={[styles.startedLabel, { color: colors.textSecondary }]}>
          kanji started · of {stats.totalKanji.toLocaleString()} in the dictionary
        </Text>
      </View>
      <JlptRings
        levels={stats.byJlpt.flatMap(({ level, count, started: n }) => (level ? [{ level, count, started: n }] : []))}
        onPress={onPressLevel}
      />
      <BoxLadder byBox={stats.byLeitnerBox} onPressBox={onPressBox} />
    </View>
  );
}

const styles = StyleSheet.create({
  progress: {
    gap: Spacing.lg,
  },
  started: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: Spacing.sm,
  },
  startedValue: {
    ...TextStyles.numeral,
  },
  startedLabel: {
    flexShrink: 1,
    ...TextStyles.rowDetail,
  },
});
