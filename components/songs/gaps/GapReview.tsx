import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { Spacing, TextStyles } from '@/constants/theme';
import { playHit, playMiss } from '@/services/sfx';
import { shortGlossMax } from '@/utils/gapGame';
import { clueFor } from '@/utils/lineBreakdown';
import {
  REVIEW_HOLD_MISS_MS,
  REVIEW_HOLD_OK_MS,
  reviewAnswer,
  reviewNext,
  gapLineOf,
  reviewPiece,
  skipReview,
  type RoundState,
  type RoundStep,
} from '@/utils/gapRound';

import { Choices, type Reveal } from './GapChoices';
import { R } from './palette';

interface ReviewProps {
  round: RoundState;
  /** Applies a step of the round (the screen owns the state). */
  onStep: (step: RoundStep) => void;
  /** The song's line translations by line index; null: none. */
  translation?: Readonly<Record<number, string>> | null;
}

/**
 * The quick review (docs/songs.md 12.1): the words missed, one at a time, Meaning style. The clue is
 * the gloss, the buttons are three words; no timer, no audio. The answer shows right or wrong, then the next word
 * comes on its own after a short hold (Next does not wait). Nothing is logged: it only decides the review tick.
 */
export function GapReview({ round, onStep, translation = null }: ReviewProps) {
  const review = round.review;
  const piece = reviewPiece(round);
  const latest = useRef({ round, onStep });
  useEffect(() => {
    latest.current = { round, onStep };
  });
  const picked = review?.picked ?? null;
  const pos = review?.pos ?? -1;
  const ok = review?.ok ?? false;

  // After an answer the next question comes by itself.
  useEffect(() => {
    if (picked === null) return;
    const timer = setTimeout(() => {
      const { round: current, onStep: apply } = latest.current;
      apply(reviewNext(current));
    }, ok ? REVIEW_HOLD_OK_MS : REVIEW_HOLD_MISS_MS);
    return () => clearTimeout(timer);
  }, [picked, pos, ok]);

  if (!review || !piece) return null;

  const pick = (n: number) => {
    const step = reviewAnswer(round, n);
    if (step.state === round) return;
    if (step.state.review?.ok) playHit();
    else playMiss();
    onStep(step);
  };
  const reveal: Reveal | null = picked === null ? null : { choices: review.choices, picked, correct: review.correct, ok };
  const clue = shortGlossMax(clueFor(piece), 40);
  // The line the word was gapped in, in English, under the clue.
  const li = review.ids[review.pos] === undefined ? null : gapLineOf(round, review.ids[review.pos]);
  const lineText = li === null ? null : (translation?.[round.song.lines[li]?.i] ?? null);

  return (
    // Scrolls when large text makes the question taller than the screen.
    <ScrollView style={styles.scroll} contentContainerStyle={styles.root} showsVerticalScrollIndicator={false}>
      <View style={styles.head}>
        <Text style={styles.title}>Quick review</Text>
        <Text style={styles.count} accessibilityLabel={`${review.pos + 1} of ${review.ids.length}`}>
          {`${review.pos + 1} / ${review.ids.length}`}
        </Text>
      </View>
      <Text style={styles.clue} accessibilityLiveRegion="polite">
        {clue}
      </Text>
      {lineText ? (
        <Text style={styles.line}>
          {lineText}
        </Text>
      ) : null}
      <Choices choices={review.choices} reveal={reveal} onPick={pick} />
      <View style={styles.actions}>
        {/* Next's room is kept, so the choices do not move when it appears */}
        <View style={styles.nextSlot}>{picked !== null ? <FilledButton label="Next" onPress={() => onStep(reviewNext(round))} /> : null}</View>
        <FilledButton label="Skip review" variant="plain" size="small" onPress={() => onStep(skipReview(round))} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  root: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: Spacing.md,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  title: {
    ...TextStyles.sectionTitle,
    color: R.text,
  },
  count: {
    ...TextStyles.rowDetail,
    color: R.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  clue: {
    ...TextStyles.title,
    textAlign: 'center',
    color: R.text,
  },
  line: {
    ...TextStyles.body,
    textAlign: 'center',
    color: R.textSecondary,
  },
  actions: {
    gap: Spacing.sm,
  },
  nextSlot: {
    minHeight: 52,
  },
});
