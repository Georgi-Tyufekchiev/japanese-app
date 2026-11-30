import { useRouter } from 'expo-router';
import { Check, Flame } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { GiftIcon } from '@/components/journey/Gifts';
import { TamaRow } from '@/components/journey/TamaRow';
import { useReducedMotion } from '@/components/Motion';
import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { JourneyData, TodayPlan } from '@/services/db';
import { darumaEyes, giftsFor } from '@/utils/gifts';
import { legsWalked } from '@/utils/journey';

/**
 * Today's status in one block, the answer the Today tab leads with: the streak (its flame pulses while it still needs
 * today's study) on one line with the day's progress bar, then what is left (roughly how long, a single Study button) or
 * the done line, and Tama's quiet row closing it. One rhythm inside (`Spacing.sm`), no box and no rules: it sits on the
 * page under the greeting. With the journey loaded, the daruma Tama brought sits beside the streak (docs/journey.md).
 */
export function TodayCard({ plan, journey }: { plan: TodayPlan; journey?: JourneyData | null }) {
  const router = useRouter();
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const writingLeft = plan.writing.due + plan.writing.fresh;
  const cardsLeft = plan.flashcards.due + plan.flashcards.fresh;
  const myLeft = plan.myWords.due + plan.myWords.fresh;
  const doneTotal = plan.done.writing + plan.done.flashcards;
  // Practice answers count for the streak, not in the day's bar (docs/practice.md 5).
  const practised = plan.done.practice > 0 ? ` · ${plan.done.practice} practised` : '';
  const dayTotal = doneTotal + writingLeft + cardsLeft + myLeft;
  const streakAtRisk = plan.streak.days > 0 && !plan.streak.activeToday;

  const [progress] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(1));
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
  useEffect(() => {
    if (!streakAtRisk || reduced) return;
    // Three gentle pulses to catch the eye, then still: the note under the plan keeps saying so.
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.12, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
      { iterations: 3 },
    );
    animation.start();
    return () => animation.stop();
  }, [pulse, streakAtRisk, reduced]);

  const study = () => startStudy(router, plan);
  const legs = journey ? legsWalked(journey.journey.studyDaysBefore) : 0;
  const daruma = journey ? giftsFor(legs).includes('daruma') : false;

  return (
    <View style={styles.today}>
      {/* The tab is called Today, so no title of its own: the streak leads, the daruma beside it, the day's bar after. */}
      <View style={styles.header}>
        <View
          style={[
            styles.streak,
            {
              borderColor: plan.streak.days > 0 ? colors.amber : colors.border,
              backgroundColor: plan.streak.days > 0 ? colors.amberSoft : 'transparent',
            },
          ]}
          accessible
          accessibilityLabel={`Study streak: ${plan.streak.days} days`}
        >
          <Animated.View style={{ transform: [{ scale: pulse }] }}>
            <Flame
              color={plan.streak.days > 0 ? colors.amber : colors.textSecondary}
              fill={plan.streak.activeToday ? colors.amber : 'transparent'}
              size={IconSize.sm}
            />
          </Animated.View>
          <Text style={[styles.streakText, { color: plan.streak.days > 0 ? colors.amberText : colors.textSecondary }]}>
            {plan.streak.days} {plan.streak.days === 1 ? 'day' : 'days'}
          </Text>
        </View>
        {daruma ? <GiftIcon gift="daruma" height={26} darumaEyes={darumaEyes(legs)} /> : null}
        {dayTotal > 0 ? (
          <View
            style={[styles.progressTrack, { backgroundColor: colors.border }]}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Reviews done today"
            accessibilityValue={{ min: 0, max: dayTotal, now: Math.min(doneTotal, dayTotal) }}
          >
            <Animated.View
              style={[styles.progressBar, { backgroundColor: colors.sage, transform: [{ scaleX: progress }] }]}
            />
          </View>
        ) : null}
      </View>

      {writingLeft + cardsLeft + myLeft === 0 ? (
        doneTotal > 0 ? (
          <View style={styles.doneRow}>
            <Check color={colors.sage} size={IconSize.md} />
            <Text style={[styles.body, { color: colors.text }]}>{`全部できた！ ${doneTotal} reviews${practised}`}</Text>
          </View>
        ) : (
          <>
            <Text style={[styles.body, { color: colors.text }]}>{`Nothing due yet${practised}`}</Text>
            <FilledButton label="Open Review" variant="outline" onPress={() => router.navigate('/review')} chevron />
          </>
        )
      ) : (
        <>
          <PlanLine label="Writing" due={plan.writing.due} fresh={plan.writing.fresh} />
          <PlanLine label="Kanji" due={plan.flashcards.due} fresh={plan.flashcards.fresh} />
          {myLeft > 0 ? <PlanLine label="My words" due={plan.myWords.due} fresh={plan.myWords.fresh} /> : null}
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            About {plan.minutes} min
            {doneTotal > 0 ? ` · ${doneTotal} done` : ''}
            {practised}
            {plan.waiting > 0 ? ` · ${plan.waiting} more tomorrow` : ''}
          </Text>
          <FilledButton label="Study" onPress={study} chevron />
        </>
      )}
      {journey ? <TamaRow journey={journey} /> : null}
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

function PlanLine({ label, due, fresh }: { label: string; due: number; fresh: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, { color: colors.text }]}>{label}</Text>
      <Text style={[styles.lineValue, { color: due + fresh > 0 ? colors.text : colors.textSecondary }]}>
        {due + fresh === 0 ? 'done' : [due > 0 ? `${due} due` : null, fresh > 0 ? `${fresh} new` : null].filter(Boolean).join(' · ')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  today: {
    gap: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  streakText: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  lineLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  lineValue: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontVariant: ['tabular-nums'],
  },
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  progressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    width: '100%',
    transformOrigin: 'left',
  },
  body: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontVariant: ['tabular-nums'],
  },
});
