import { Check, X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconSize, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import type { Choice } from '@/utils/gapGame';
import { shortGlossMax } from '@/utils/gapGame';
import { asSung } from '@/utils/lineBreakdown';
import type { SongPiece } from '@/utils/reelsFeed';

import { CHOICE_HEIGHT, CHOICE_MIN, R } from './palette';
import { Ruby, rubyParts } from './Ruby';

/** The buttons showing right / wrong for a moment after an answer. */
export interface Reveal {
  choices: readonly Choice[];
  picked: number;
  correct: number;
  ok: boolean;
}

interface ChoicesProps {
  choices: readonly Choice[];
  reveal: Reveal | null;
  onPick: (n: number) => void;
  /** A short screen: lower buttons. */
  short?: boolean;
}

const SIZE = Type.xl;
const SIZE_LONG = Type.lg;

/** The four choices, 2 x 2 (the word, always with its furigana). After an answer the same buttons show right and wrong. */
export function Choices({ choices, reveal, onPick, short = false }: ChoicesProps) {
  return (
    <View style={styles.grid}>
      {choices.map((choice, n) => {
        const state = reveal ? (n === reveal.picked ? (reveal.ok ? 'right' : 'wrong') : n === reveal.correct && !reveal.ok ? 'lit' : 'dim') : 'rest';
        const long = Array.from(choice.surface).length >= 6;
        const label = choice.reading && choice.reading !== choice.surface ? `${choice.surface}, ${choice.reading}` : choice.surface;
        return (
          <Pressable
            key={n}
            onPress={() => onPick(n)}
            disabled={!!reveal}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: !!reveal }}
            style={({ pressed }) => [
              styles.choice,
              short && styles.short,
              (state === 'right' || state === 'lit') && styles.right,
              state === 'wrong' && styles.wrong,
              state === 'dim' && styles.dim,
              pressed && styles.pressed,
            ]}
          >
            <Ruby parts={rubyParts(choice)} size={long ? SIZE_LONG : SIZE} readings />
            {state === 'right' || state === 'lit' || state === 'wrong' ? (
              // a mark beside the colour
              <View style={styles.mark}>
                {state === 'wrong' ? <X size={IconSize.sm} color={R.text} strokeWidth={2} /> : <Check size={IconSize.sm} color={R.text} strokeWidth={2} />}
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** After a whole line was asked: what it means. */
export function LineCard({ line, ok, onDismiss }: { line: string; ok: boolean; onDismiss: () => void }) {
  return (
    <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel={line} accessibilityHint="Closes the line" style={({ pressed }) => [styles.card, ok ? styles.cardOk : styles.cardMiss, { opacity: pressed ? PRESSED_OPACITY : 1 }]}>
      <Text style={styles.lineAlone}>
        {line}
      </Text>
    </Pressable>
  );
}

interface WordCardProps {
  piece: SongPiece;
  ok: boolean;
  /** The word came back after a miss. */
  retry: boolean;
  /** The word's line in English (a human translation); null: none. */
  line?: string | null;
  onDismiss: () => void;
  onCopy: (text: string) => void;
}

/** After every answer: the word, its reading and its short meaning. Tap to put it away, hold to copy the word. */
export function WordCard({ piece, ok, retry, line = null, onDismiss, onCopy }: WordCardProps) {
  const gloss = shortGlossMax(asSung(piece), 60);
  return (
    <Pressable
      onPress={onDismiss}
      onLongPress={() => onCopy(piece.surface)}
      accessibilityRole="button"
      accessibilityLabel={`${piece.surface}${piece.reading ? `, ${piece.reading}` : ''}${gloss ? `, ${gloss}` : ''}${line ? `. ${line}` : ''}`}
      accessibilityHint="Closes the word"
      style={({ pressed }) => [styles.card, ok ? styles.cardOk : styles.cardMiss, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      {/* the word first, its English under it on the same edge; the reading stands over the kanji */}
      <Ruby parts={rubyParts(piece)} size={Type.xxl} readings />
      {gloss ? <Text style={styles.gloss}>{gloss}</Text> : null}
      {line ? <Text style={styles.line}>{line}</Text> : null}
      {retry ? <Text style={styles.tag}>Back again</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mark: {
    position: 'absolute',
    top: Spacing.xs,
    right: Spacing.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  choice: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: CHOICE_MIN,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: R.textSecondary,
    backgroundColor: R.surface,
  },
  short: {
    minHeight: CHOICE_HEIGHT,
  },
  right: {
    borderWidth: 2,
    borderColor: R.sage,
    backgroundColor: R.sageSoft,
  },
  wrong: {
    borderWidth: 2,
    borderColor: R.vermilion,
    backgroundColor: R.vermilionSoft,
  },
  dim: {
    opacity: 0.45,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  card: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    minHeight: CHOICE_MIN,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 2,
    backgroundColor: R.surface,
  },
  cardOk: {
    borderColor: R.sage,
  },
  cardMiss: {
    borderColor: R.vermilion,
  },
  gloss: {
    ...TextStyles.body,
    color: R.text,
  },
  line: {
    ...TextStyles.rowDetail,
    color: R.textSecondary,
  },
  lineAlone: {
    ...TextStyles.body,
    alignSelf: 'stretch',
    color: R.text,
  },
  tag: {
    ...TextStyles.meta,
    fontWeight: '600',
    color: R.amberText,
  },
});
