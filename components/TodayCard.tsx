import { useRouter } from 'expo-router';
import { Check, Flame } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { useReducedMotion } from '@/components/Motion';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { TodayPlan } from '@/services/db';

/**
 * Today's work in one place: what is left, roughly how long, how far along the day is, the streak
 * (its flame pulses while it still needs today's study), and a single Study button.
 */
export function TodayCard({ plan }: { plan: TodayPlan }) {
  const router = useRouter();
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const writingLeft = plan.writing.due + plan.writing.fresh;
  const cardsLeft = plan.flashcards.due + plan.flashcards.fresh;
  const myLeft = plan.myWords.due + plan.myWords.fresh;
  const doneTotal = plan.done.writing + plan.done.flashcards;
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
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.25, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [pulse, streakAtRisk, reduced]);

  const study = () => {
    // Writing first (the harder recall), then straight on to flashcards; their summary offers My words.
    if (writingLeft > 0) {
      router.push({ pathname: '/session', params: { source: plan.writingSource, then: 'flashcards' } });
    } else if (cardsLeft > 0) {
      router.push('/flashcards');
    } else {
      router.push({ pathname: '/flashcards', params: { deck: 'mine' } });
    }
  };

  return (
    <Card>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Today</Text>
        <View
          style={[
            styles.streak,
            {
              borderColor: plan.streak.days > 0 ? colors.vermilion : colors.border,
              backgroundColor: plan.streak.days > 0 ? colors.vermilionSoft : 'transparent',
            },
          ]}
          accessibilityLabel={`Study streak: ${plan.streak.days} days`}
        >
          <Animated.View style={{ transform: [{ scale: pulse }] }}>
            <Flame
              color={plan.streak.days > 0 ? colors.vermilion : colors.textSecondary}
              fill={plan.streak.activeToday ? colors.vermilion : 'transparent'}
              size={14}
            />
          </Animated.View>
          <Text style={[styles.streakText, { color: plan.streak.days > 0 ? colors.vermilion : colors.textSecondary }]}>
            {plan.streak.days} {plan.streak.days === 1 ? 'day' : 'days'}
          </Text>
        </View>
      </View>

      {dayTotal > 0 ? (
        <View
          style={[styles.progressTrack, { backgroundColor: colors.border }]}
          accessibilityLabel={`${doneTotal} of ${dayTotal} reviews done today`}
        >
          <Animated.View
            style={[styles.progressBar, { backgroundColor: colors.sage, transform: [{ scaleX: progress }] }]}
          />
        </View>
      ) : null}

      {writingLeft + cardsLeft + myLeft === 0 ? (
        <View style={[styles.doneRow, doneTotal > 0 && { backgroundColor: colors.sageSoft }]}>
          <Check color={colors.sage} size={20} />
          <Text style={[styles.body, { color: colors.text }]}>
            {doneTotal > 0
              ? `全部できた！ All done for today: ${doneTotal} reviews.`
              : 'Nothing due yet. Start some kanji from the Review tab.'}
          </Text>
        </View>
      ) : (
        <>
          <PlanLine label="Writing" due={plan.writing.due} fresh={plan.writing.fresh} />
          <PlanLine label="Flashcards" due={plan.flashcards.due} fresh={plan.flashcards.fresh} />
          {myLeft > 0 ? <PlanLine label="My words" due={plan.myWords.due} fresh={plan.myWords.fresh} /> : null}
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            About {plan.minutes} min
            {doneTotal > 0 ? ` · ${doneTotal} reviews done today` : ''}
            {!plan.streak.activeToday && plan.streak.days > 0 ? ' · study today to keep your streak' : ''}
          </Text>
          <FilledButton label="Study" onPress={study} chevron />
        </>
      )}
    </Card>
  );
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: Fonts.uiBold,
    fontSize: 20,
  },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  streakText: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  lineLabel: {
    fontFamily: Fonts.latin,
    fontSize: 16,
  },
  lineValue: {
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: 13,
  },
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: Radius.md,
    padding: Spacing.sm,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    width: '100%',
    borderRadius: 3,
    transformOrigin: 'left',
  },
  body: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: 15,
  },
});
