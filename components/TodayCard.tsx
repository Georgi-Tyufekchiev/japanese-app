import { useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { guideOffer } from '@/components/guide/offers';
import { ListRow } from '@/components/ListRow';
import { useReducedMotion } from '@/components/Motion';
import { Fonts, IconSize, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { TodayPlan } from '@/services/db';
import type { GuideToday } from '@/services/db/guide';
import { GUIDE_LENGTHS, nextStep, stepPosition, type GuideLength } from '@/utils/guide';
import { getPattern } from '@/utils/grammarPatterns';
import { lessonHeading } from '@/utils/lessonHeadings';
import { patternHeading } from '@/utils/patternHeadings';
import { reviewTotals, studyWords } from '@/utils/today';
import { RubyText } from '@/components/RubyText';
import { SegmentedControl } from '@/components/SegmentedControl';

const LENGTHS = GUIDE_LENGTHS.map((n) => ({ key: String(n), label: `${n} min`, accessibilityLabel: `${n} minutes` }));

export interface TodayCardProps {
  plan: TodayPlan;
  /** The guided session's part of the card; without it (or without a lesson) the card is today's study alone. */
  guide?: (GuideToday & { words?: { known: number; total: number } }) | null;
  onOpenLesson?: () => void;
  onLength?: (length: GuideLength) => void;
  /** Start or Continue the session (`openGuide`: the screen's, so the card reads nothing itself). */
  onStart?: () => void;
}

/**
 * Today's answer to "what do I do now?": the lesson, today's pattern and the one Start of the guided session
 * (docs/guided-session.md), the day's progress, and today's whole study as a quiet line. Without a lesson: how many to
 * study or review, roughly how long, and its Start. Flat on the page: no box, no rules.
 */
export function TodayCard({ plan, guide, onOpenLesson, onLength, onStart }: TodayCardProps) {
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

  const pattern = guide?.pattern ? getPattern(guide.pattern) : undefined;
  const session = guide && pattern && (guide.day || guide.lesson !== null) ? guide : null;
  const heading = pattern ? patternHeading(pattern) : null;
  const day = session?.day ?? null;
  const step = day ? nextStep(day) : null;
  const finished = day !== null && step === null;

  // Practice answers count for the streak, not in the day's bar (docs/practice.md 5). "12 done" only while something is
  // left: a finished day says its count in the headline.
  const also = [
    (left > 0 || (session !== null && !finished)) && doneTotal > 0 ? `${doneTotal} done` : null,
    plan.done.practice > 0 ? `${plan.done.practice} practised` : null,
    plan.waiting > 0 ? `${plan.waiting} more later` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const headline: ReactNode =
    doneTotal > 0 && left === 0 ? (
      <View style={styles.doneRow}>
        <Check color={colors.sageText} size={IconSize.md} />
        <Text style={[styles.count, styles.doneText, { color: colors.text }]}>{`全部できた！ ${doneTotal} ${doneTotal === 1 ? 'review' : 'reviews'}`}</Text>
      </View>
    ) : null;
  const bar =
    dayTotal > 0 ? (
      <View
        style={[styles.track, { backgroundColor: colors.border }]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Reviews done today"
        accessibilityValue={{ min: 0, max: dayTotal, now: Math.min(doneTotal, dayTotal) }}
      >
        <Animated.View style={[styles.bar, { backgroundColor: colors.sage, transform: [{ scaleX: progress }] }]} />
      </View>
    ) : null;

  const lessonRow =
    guide && onOpenLesson ? (
      <ListRow
        title={guide.lesson === null ? 'Choose your lesson' : (lessonHeading(guide.lesson) ?? `Lesson ${guide.lesson}`)}
        detail={
          guide.lesson === null
            ? undefined
            : [`Lesson ${guide.lesson}`, guide.words ? `${guide.words.known} of ${guide.words.total} words known` : null].filter(Boolean).join(' · ')
        }
        onPress={onOpenLesson}
      />
    ) : null;

  if (session && heading) {
    const at = day && step ? stepPosition(day, step) : null;
    const offer = finished ? guideOffer(plan) : null;
    return (
      <View style={styles.today}>
        {lessonRow}
        <View>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Today’s grammar</Text>
          {heading.japanese ? <RubyText text={heading.japanese} fontSize={Type.xl} /> : null}
          <Text style={[styles.time, { color: colors.textSecondary }]}>{heading.english}</Text>
        </View>
        {finished ? (
          <>
            <Text style={[styles.count, { color: colors.text }]} accessibilityRole="header">
              Session done
            </Text>
            {offer ? <FilledButton label={offer} variant="outline" onPress={() => startStudy(router, plan)} /> : null}
            {/* The day's reviews only now: under Continue the bar would read as the session's. */}
            {headline}
            {bar}
          </>
        ) : (
          <>
            {day ? null : (
              <SegmentedControl
                segments={LENGTHS}
                selected={String(session.length)}
                onSelect={(key) => onLength?.(Number(key) as GuideLength)}
                accessibilityLabel="Session length"
              />
            )}
            <FilledButton label={at ? `Continue · step ${at.position} of ${at.total}` : 'Start'} onPress={() => onStart?.()} />
            {left > 0 ? <FilledButton label={`Study all · ${left}`} variant="plain" size="small" onPress={() => startStudy(router, plan)} /> : null}
          </>
        )}
        {also ? <Text style={[styles.also, { color: colors.textSecondary }]}>{also}</Text> : null}
      </View>
    );
  }

  return (
    <View style={styles.today}>
      {lessonRow}
      {left > 0 ? (
        <View style={styles.title}>
          <Text style={[styles.count, { color: colors.text }]} accessibilityRole="header">
            {left} {verb}
          </Text>
          <Text style={[styles.time, { color: colors.textSecondary }]}>About {plan.minutes} min</Text>
          {split ? <Text style={[styles.split, { color: colors.textSecondary }]}>{split}</Text> : null}
        </View>
      ) : (
        (headline ?? <Text style={[styles.count, { color: colors.text }]}>Nothing due yet</Text>)
      )}
      {bar}
      {left > 0 ? (
        <FilledButton label="Start studying" onPress={() => startStudy(router, plan)} />
      ) : doneTotal === 0 ? (
        <FilledButton label="Open Review" variant="outline" onPress={() => router.navigate('/review')} chevron />
      ) : null}
      {also ? <Text style={[styles.also, { color: colors.textSecondary }]}>{also}</Text> : null}
    </View>
  );
}

/** Today's study (every review and new item): writing first, the harder recall, then straight on to the Kanji cards; their summary offers Words. */
export function startStudy(router: ReturnType<typeof useRouter>, plan: TodayPlan, how: 'push' | 'replace' = 'push') {
  if (plan.writing.due + plan.writing.fresh > 0) {
    router[how]({ pathname: '/session', params: { source: plan.writingSource, then: 'flashcards' } });
  } else if (plan.flashcards.due + plan.flashcards.fresh > 0) {
    router[how]('/flashcards');
  } else {
    router[how]({ pathname: '/flashcards', params: { deck: 'mine' } });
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
  label: {
    ...TextStyles.meta,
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
