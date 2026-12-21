import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { retryPlan, type RoundState } from '@/utils/gapRound';

import { Game, R } from './palette';

interface EndProps {
  round: RoundState;
  onAgain: () => void;
  onRetry: () => void;
  onBack: () => void;
}

/**
 * The end of a round, for now only the score, the rank and the ways on. G4 replaces this component with the review
 * (round.phase 'review': `reviewAnswer`, `reviewNext`, `skipReview`) and the full end screen (seal, New best, Readable
 * before and after, the counts, Words from this song with Keep): it gets the whole round state, so it can read
 * `round.end` and run the reducer's review functions.
 */
export function GapEnd({ round, onAgain, onRetry, onBack }: EndProps) {
  const end = round.end;
  if (!end) return null;
  const retry = retryPlan(round) !== null;
  return (
    <View style={styles.root}>
      <Text style={styles.rank} accessibilityLabel={`Rank ${end.rank}`}>
        {end.rank}
      </Text>
      <Text style={styles.score} accessibilityLabel={`Score ${end.score}`}>
        {end.score.toLocaleString('en-US')}
      </Text>
      <View style={styles.actions}>
        <Pressable onPress={onAgain} accessibilityRole="button" style={({ pressed }) => [styles.button, styles.primary, pressed && styles.pressed]}>
          <Text style={styles.primaryLabel}>Play again</Text>
        </Pressable>
        {retry ? (
          <Pressable onPress={onRetry} accessibilityRole="button" style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
            <Text style={styles.label}>Retry my misses</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={onBack} accessibilityRole="button" style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <Text style={styles.label}>Back</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  rank: {
    fontFamily: Fonts.uiBold,
    fontSize: 96,
    lineHeight: 110,
    color: R.amberText,
  },
  score: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.display,
    color: R.text,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    alignSelf: 'stretch',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  button: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Game.choiceBorder,
    backgroundColor: Game.choice,
  },
  primary: {
    backgroundColor: R.indigoFill,
    borderColor: R.indigoFill,
  },
  label: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    color: R.text,
  },
  primaryLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    color: R.onSolid,
  },
  pressed: {
    opacity: 0.7,
  },
});
