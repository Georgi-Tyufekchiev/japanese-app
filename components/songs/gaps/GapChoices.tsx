import { Check, X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import type { Choice } from '@/utils/gapGame';
import { shortGlossMax } from '@/utils/gapGame';
import { asSung } from '@/utils/lineBreakdown';
import type { SongPiece } from '@/utils/reelsFeed';

import { CHOICE_HEIGHT, Game, R } from './palette';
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
}

const SIZE = Type.lg + 4;
const SIZE_LONG = Type.lg;

/** The four choices, 2 x 2 (the word, always with its furigana). After an answer the same buttons show right and wrong. */
export function Choices({ choices, reveal, onPick }: ChoicesProps) {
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
              state === 'right' && styles.right,
              state === 'wrong' && styles.wrong,
              state === 'lit' && styles.lit,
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
    <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel={line} accessibilityHint="Closes the line" style={[styles.card, ok ? styles.cardOk : styles.cardMiss]}>
      <Text style={styles.lineAlone} maxFontSizeMultiplier={1.3}>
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
      style={[styles.card, ok ? styles.cardOk : styles.cardMiss]}
    >
      <Ruby parts={rubyParts(piece)} size={Type.xxl} readings />
      <View style={styles.meta}>
        {piece.reading ? <Text style={styles.reading}>{piece.reading}</Text> : null}
        {gloss ? (
          <Text style={styles.gloss} numberOfLines={2}>
            {gloss}
          </Text>
        ) : null}
        {line ? (
          <Text style={styles.line} numberOfLines={2} maxFontSizeMultiplier={1.3}>
            {line}
          </Text>
        ) : null}
        {retry ? <Text style={styles.tag}>Back again</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mark: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  choice: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: CHOICE_HEIGHT + 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Game.choiceBorder,
    backgroundColor: Game.choice,
  },
  right: {
    backgroundColor: Game.right,
    borderColor: R.sage,
  },
  wrong: {
    backgroundColor: Game.wrong,
    borderColor: R.vermilion,
  },
  lit: {
    backgroundColor: Game.lit,
    borderColor: R.sage,
  },
  dim: {
    opacity: 0.35,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    minHeight: CHOICE_HEIGHT + 8,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    backgroundColor: Game.choice,
  },
  cardOk: {
    borderColor: R.sage,
  },
  cardMiss: {
    borderColor: R.vermilion,
  },
  meta: {
    flexShrink: 1,
    gap: 2,
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.textSecondary,
  },
  gloss: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  line: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    color: R.textSecondary,
  },
  lineAlone: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
    color: R.text,
  },
  tag: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xs,
    color: R.amberText,
  },
});
