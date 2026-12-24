import { useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { useReducedMotion } from '@/components/Motion';
import { Fonts, IconSize, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { TodayPlan } from '@/services/db';
import { reviewTotals, studyWords } from '@/utils/today';

/**
 * Today's answer to "what do I do now?": how many to study or review and roughly how long, the day's progress, the one Start
 * button, then what else counted today. Once nothing is left it says so instead. The queues themselves are on the
 * Review tab. Flat on the page: no box, no rules.
 */
export function TodayCard({ plan }: { plan: TodayPlan }) {
  const router = useRouter();
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const totals = reviewTotals(plan.writing, plan.flashcards, plan.myWords);
  const { left } = totals;
  const { verb, split } = studyWords(totals);
  const doneTotal = plan.done.writing + plan.done.flashcards;
  const dayTotal = doneTotal + left;

  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: dayTotal === 0 ? 0 : doneTotal / dayTotal,
      duration: reduced ? 0 : 800,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, doneTotal, dayTotal, reduced]);

  // Practice answers count for the streak, not in the day's bar (docs/practice.md 5). "12 done" only while some are
  // left: a finished day says its count in the headline.
  const also = [
    left > 0 && doneTotal > 0 ? `${doneTotal} done` : null,
    plan.done.practice > 0 ? `${plan.done.practice} practised` : null,
    plan.waiting > 0 ? `${plan.waiting} more tomorrow` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.today}>
      {left > 0 ? (
        <View style={styles.title}>
          <Text style={[styles.count, { color: colors.text }]} accessibilityRole="header">
            {left} {verb}
          </Text>
          <Text style={[styles.time, { color: colors.textSecondary }]}>About {plan.minutes} min</Text>
          {split ? <Text style={[styles.split, { color: colors.textSecondary }]}>{split}</Text> : null}
        </View>
      ) : doneTotal > 0 ? (
        <View style={styles.doneRow}>
          <Check color={colors.sageText} size={IconSize.md} />
          <Text style={[styles.count, styles.doneText, { color: colors.text }]}>{`全部できた！ ${doneTotal} ${doneTotal === 1 ? 'review' : 'reviews'}`}</Text>
        </View>
      ) : (
        <Text style={[styles.count, { color: colors.text }]}>Nothing due yet</Text>
      )}
      {dayTotal > 0 ? (
        <View
          style={[styles.track, { backgroundColor: colors.border }]}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Reviews done today"
          accessibilityValue={{ min: 0, max: dayTotal, now: Math.min(doneTotal, dayTotal) }}
        >
          <Animated.View style={[styles.bar, { backgroundColor: colors.sage, transform: [{ scaleX: progress }] }]} />
        </View>
      ) : null}
      {left > 0 ? (
        <FilledButton label="Start studying" onPress={() => startStudy(router, plan)} />
      ) : doneTotal === 0 ? (
        <FilledButton label="Open Review" variant="outline" onPress={() => router.navigate('/review')} chevron />
      ) : null}
      {also ? <Text style={[styles.also, { color: colors.textSecondary }]}>{also}</Text> : null}
    </View>
  );
}

/** Today's Study (also what Tama's journey offers): writing first, the harder recall, then straight on to the Kanji cards; their summary offers Words. */
export function startStudy(router: ReturnType<typeof useRouter>, plan: TodayPlan) {
  if (plan.writing.due + plan.writing.fresh > 0) {
    router.push({ pathname: '/session', params: { source: plan.writingSource, then: 'flashcards' } });
  } else if (plan.flashcards.due + plan.flashcards.fresh > 0) {
    router.push('/flashcards');
  } else {
    router.push({ pathname: '/flashcards', params: { deck: 'mine' } });
  }
}

const styles = StyleSheet.create({
  today: {
    gap: Spacing.ms,
  },
  title: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: Spacing.md,
  },
  count: {
    ...TextStyles.sectionTitle,
    fontSize: Type.lg,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  // Its own line under the count and the time.
  split: {
    ...TextStyles.meta,
    width: '100%',
    fontVariant: ['tabular-nums'],
  },
  time: {
    ...TextStyles.rowDetail,
    fontVariant: ['tabular-nums'],
  },
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  doneText: {
    flexShrink: 1,
    fontFamily: Fonts.ui,
  },
  track: {
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    width: '100%',
    transformOrigin: 'left',
  },
  also: {
    ...TextStyles.meta,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
});
