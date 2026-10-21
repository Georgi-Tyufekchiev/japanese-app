import { useRouter } from 'expo-router';
import { Check, Flame } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { TodayPlan } from '@/services/db';

/** Today's work in one place: what is left, roughly how long, the streak, and a single Study button. */
export function TodayCard({ plan }: { plan: TodayPlan }) {
  const router = useRouter();
  const { colors } = useTheme();
  const writingLeft = plan.writing.due + plan.writing.fresh;
  const cardsLeft = plan.flashcards.due + plan.flashcards.fresh;
  const doneTotal = plan.done.writing + plan.done.flashcards;

  const study = () => {
    // Writing first (the harder recall), then straight on to flashcards.
    if (writingLeft > 0) {
      router.push({ pathname: '/session', params: { source: plan.writingSource, then: 'flashcards' } });
    } else {
      router.push('/flashcards');
    }
  };

  return (
    <Card>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Today</Text>
        <View
          style={[styles.streak, { borderColor: plan.streak.days > 0 ? colors.vermilion : colors.border }]}
          accessibilityLabel={`Study streak: ${plan.streak.days} days`}
        >
          <Flame color={plan.streak.days > 0 ? colors.vermilion : colors.textSecondary} size={14} />
          <Text style={[styles.streakText, { color: plan.streak.days > 0 ? colors.vermilion : colors.textSecondary }]}>
            {plan.streak.days} {plan.streak.days === 1 ? 'day' : 'days'}
          </Text>
        </View>
      </View>

      {writingLeft + cardsLeft === 0 ? (
        <View style={styles.doneRow}>
          <Check color={colors.sage} size={20} />
          <Text style={[styles.body, { color: colors.text }]}>
            {doneTotal > 0 ? `All done for today: ${doneTotal} reviews.` : 'Nothing due yet. Start some kanji from the Review tab.'}
          </Text>
        </View>
      ) : (
        <>
          <PlanLine label="Writing" due={plan.writing.due} fresh={plan.writing.fresh} />
          <PlanLine label="Flashcards" due={plan.flashcards.due} fresh={plan.flashcards.fresh} />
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
    borderRadius: 12,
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
  },
  body: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: 15,
  },
});
