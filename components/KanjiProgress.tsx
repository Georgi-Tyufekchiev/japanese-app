import { Target } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AnimatedCount } from '@/components/AnimatedCount';
import { BoxLadder } from '@/components/BoxLadder';
import { JlptRings } from '@/components/JlptRings';
import { Section } from '@/components/Section';
import { Fonts, IconSize, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { LEITNER_RULE, type DashboardStats, type JlptLevel, type LeitnerBox } from '@/types/kanji';

interface KanjiProgressProps {
  stats: DashboardStats;
  onPressLevel: (level: JlptLevel) => void;
  onPressBox: (box: LeitnerBox) => void;
  /** Kanji missed often and still in the first boxes; the row shows only when there are any. */
  troubleCount?: number;
  onPressTrouble?: () => void;
}

/**
 * The top of the Kanji tab: how many kanji are started, the JLPT rings (started per level) and the writing box
 * ladder. Tapping a ring or a step filters the grid below.
 */
export function KanjiProgress({ stats, onPressLevel, onPressBox, troubleCount = 0, onPressTrouble }: KanjiProgressProps) {
  const { colors } = useTheme();
  const started = stats.totalKanji - stats.newCount;
  return (
    <Section title="Your progress" style={styles.section}>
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
      <Text style={[styles.detail, { color: colors.textSecondary }]}>Kanji started per level. Tap a level to see it.</Text>
      <View style={styles.ladder}>
        <BoxLadder byBox={stats.byLeitnerBox} newCount={stats.newCount} onPressBox={onPressBox} />
        <Text style={[styles.detail, { color: colors.textSecondary }]}>{LEITNER_RULE} Tap a step to see its kanji.</Text>
      </View>
      {troubleCount > 0 && onPressTrouble ? (
        <Pressable
          onPress={onPressTrouble}
          style={styles.trouble}
          accessibilityRole="button"
          accessibilityLabel={`Tricky kanji: ${troubleCount} to revisit`}
        >
          <Target color={colors.amberText} size={IconSize.md} />
          <Text style={[styles.troubleLabel, { color: colors.amberText }]}>Tricky kanji</Text>
          <Text style={[styles.troubleCount, { color: colors.textSecondary }]}>{troubleCount} to revisit</Text>
        </Pressable>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingHorizontal: Spacing.xs,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.lg,
  },
  started: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: Spacing.sm,
  },
  startedValue: {
    fontFamily: Fonts.latin,
    fontSize: Type.xxl,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
  },
  startedLabel: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  ladder: {
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  trouble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    marginTop: Spacing.sm,
  },
  troubleLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
  },
  troubleCount: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
});
