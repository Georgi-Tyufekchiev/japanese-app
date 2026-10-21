import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DistributionBars } from '@/components/DistributionBars';
import { FilledButton } from '@/components/FilledButton';
import { FlashcardBack, FlashcardFront } from '@/components/FlashcardContent';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  getFlashcardForecast,
  getFlashcardQueue,
  getFlashcardSettings,
  recordFlashcardReview,
} from '@/services/db';
import { formatInterval, previewIntervals, RATINGS, type Rating } from '@/services/srs/sm2';
import type { Flashcard, ForecastDay } from '@/types/review';

type Phase = 'loading' | 'error' | 'reviewing' | 'done';

const RATING_LABELS: Record<Rating, string> = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' };

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function msSince(start: number): number {
  return Date.now() - start;
}

/** "Tue 22" from a local YYYY-MM-DD date. */
function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${d}`;
}

/**
 * SM-2 flashcard session: recall the readings and meaning of a kanji or word, reveal the answer and
 * rate it. Each rating is saved immediately.
 */
export default function FlashcardSessionScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [index, setIndex] = useState(0);
  const [showBack, setShowBack] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [forecast, setForecast] = useState<ForecastDay[]>([]);
  // When the current card appeared, for the review's duration.
  const shownAt = useRef(0);

  useEffect(() => {
    let active = true;
    (async () => {
      const settings = await getFlashcardSettings();
      const queue = await getFlashcardQueue(settings);
      if (!active) return;
      setCards([...queue.due, ...queue.fresh]);
      setPhase(queue.due.length + queue.fresh.length > 0 ? 'reviewing' : 'done');
    })().catch((e: unknown) => {
      if (!active) return;
      setError(e instanceof Error ? e.message : String(e));
      setPhase('error');
    });
    return () => {
      active = false;
    };
  }, []);

  const card = cards[index];

  useEffect(() => {
    if (card) shownAt.current = Date.now();
  }, [card]);

  useEffect(() => {
    if (phase !== 'done') return;
    getFlashcardForecast(7)
      .then(setForecast)
      .catch(() => undefined);
  }, [phase]);

  const close = () => router.back();

  const rate = async (rating: Rating) => {
    if (!card || saving) return;
    setSaving(true);
    try {
      await recordFlashcardReview(card.kind, card.refId, rating, { durationMs: msSince(shownAt.current) });
      void Haptics.impactAsync(
        rating === 'again' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light,
      );
      setRatings((r) => [...r, rating]);
      setShowBack(false);
      if (index + 1 >= cards.length) setPhase('done');
      else setIndex(index + 1);
    } catch (e) {
      Alert.alert('Could not save this review', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  if (phase === 'loading' || phase === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        {phase === 'error' ? (
          <>
            <Text style={[styles.body, { color: colors.vermilion }]}>{error}</Text>
            <FilledButton label="Close" onPress={close} />
          </>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </View>
    );
  }

  if (phase === 'done' || !card) {
    const remembered = ratings.filter((r) => r !== 'again').length;
    return (
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.summary, { paddingTop: insets.top + Spacing.xl }]}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <Text style={[styles.summaryTitle, { color: colors.text }]}>
          {ratings.length === 0 ? 'No flashcards due' : 'Session complete'}
        </Text>
        {ratings.length === 0 ? (
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Flashcards are made from kanji you have started writing (and words made of them). Nothing is due and
            today&apos;s new cards are done.
          </Text>
        ) : (
          <View style={styles.summaryCounts}>
            <View style={styles.summaryCount}>
              <Text style={[styles.summaryValue, { color: colors.text }]}>{ratings.length}</Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>reviewed</Text>
            </View>
            <View style={styles.summaryCount}>
              <Text style={[styles.summaryValue, { color: colors.sage }]}>
                {Math.round((remembered / ratings.length) * 100)}%
              </Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>remembered</Text>
            </View>
          </View>
        )}
        {forecast.length > 0 ? (
          <View style={[styles.forecast, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.forecastTitle, { color: colors.textSecondary }]}>Due in the next 7 days</Text>
            <DistributionBars
              labelWidth={64}
              items={forecast.map((day) => ({ key: day.date, label: dayLabel(day.date), count: day.count }))}
            />
          </View>
        ) : null}
        <FilledButton label="Done" onPress={close} />
      </ScrollView>
    );
  }

  const intervals = previewIntervals(card);
  const ratingColors: Record<Rating, string> = {
    again: colors.vermilion,
    hard: colors.amber,
    good: colors.sage,
    easy: colors.indigo,
  };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="End session">
          <X color={colors.textSecondary} size={26} />
        </Pressable>
        <Text style={[styles.progress, { color: colors.textSecondary }]}>
          {index + 1} / {cards.length}
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.card} showsVerticalScrollIndicator={false}>
        <FlashcardFront card={card} />
        {showBack ? (
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
        ) : (
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Recall the {card.kind === 'kanji' ? 'readings and meaning' : 'reading and meaning'}, then show the answer.
          </Text>
        )}
        {showBack ? <FlashcardBack key={`${card.kind}:${card.refId}`} card={card} /> : null}
      </ScrollView>

      <View style={styles.footer}>
        {showBack ? (
          <View style={styles.ratings}>
            {RATINGS.map((rating) => (
              <Pressable
                key={rating}
                onPress={() => void rate(rating)}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel={`${RATING_LABELS[rating]}, next review in ${intervals[rating]} days`}
                style={({ pressed }) => [
                  styles.rating,
                  { backgroundColor: ratingColors[rating], opacity: saving ? 0.5 : pressed ? 0.8 : 1 },
                ]}
              >
                <Text style={styles.ratingLabel}>{RATING_LABELS[rating]}</Text>
                <Text style={styles.ratingInterval}>{formatInterval(intervals[rating])}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <FilledButton
            label="Show answer"
            onPress={() => {
              void Haptics.selectionAsync();
              setShowBack(true);
            }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.md,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
  },
  headerSpacer: {
    width: 26,
  },
  progress: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  card: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: Spacing.lg,
    paddingVertical: Spacing.lg,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    textAlign: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  footer: {
    paddingTop: Spacing.sm,
  },
  ratings: {
    flexDirection: 'row',
    gap: Spacing.xs + 2,
  },
  rating: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    gap: 2,
  },
  ratingLabel: {
    color: '#FFFFFF',
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '600',
  },
  ratingInterval: {
    color: '#FFFFFF',
    fontFamily: Fonts.latin,
    fontSize: 12,
    opacity: 0.9,
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  summary: {
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  summaryTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: 24,
    textAlign: 'center',
  },
  summaryCounts: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.xl,
  },
  summaryCount: {
    alignItems: 'center',
  },
  summaryValue: {
    fontFamily: Fonts.latin,
    fontSize: 44,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
  },
  forecast: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  forecastTitle: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
});
