import { Check, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { clipFrame } from '@/utils/footage';
import type { SongPiece } from '@/utils/reelsFeed';
import { choiceState, quizTitle, showsAnswer, spokenQuizLine, type ChoiceState, type QuestionCard } from '@/utils/reelsQuiz';
import { glossLabel, songTitleOnly, videoBand } from '@/utils/reelsView';

import { AnswerLine } from './AnswerLine';
import { Backdrop, PlayMark } from './CardBackdrop';
import { CHOICE_HEIGHT, HEADER_HEIGHT, R, RAIL_ZONE, TEXT_SHADOW, Tint } from './palette';
import { Pips } from './Pips';
import type { ReelCardProps } from './ReelCard';
import { SHARED } from './shared';
import { MIN_SLEEVE, Sleeve } from './Sleeve';

function Caption({ song, sub }: { song: ReelCardProps['song']; sub: string }) {
  return (
    <View accessible accessibilityLabel={`${song.artist ? `${song.artist}, ` : ''}${songTitleOnly(song.artist, song.title)}, ${sub}`}>
      <Text style={SHARED.captionName} numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {song.artist ? `${song.artist} · ` : ''}
        {songTitleOnly(song.artist, song.title)}
      </Text>
      <Text style={SHARED.captionSub} maxFontSizeMultiplier={1.3}>
        {sub}
      </Text>
    </View>
  );
}

/** A word with its reading over it, for a choice. */
function ChoiceWord({ piece, color }: { piece: SongPiece; color: string }) {
  const parts = piece.furigana.length > 0 ? piece.furigana : [{ text: piece.surface, reading: null }];
  const anyReading = parts.some((p) => p.reading);
  return (
    <View style={styles.word}>
      {parts.map((part, n) => (
        <View key={n} style={styles.unit}>
          {anyReading ? (
            <Text style={[styles.reading, { color }]} maxFontSizeMultiplier={1.2}>
              {part.reading ?? ' '}
            </Text>
          ) : null}
          <Text style={[styles.choiceWord, { color }]} maxFontSizeMultiplier={1.2}>
            {part.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

interface ChoiceProps {
  piece: SongPiece;
  gloss: boolean;
  state: ChoiceState;
  onPress: () => void;
}

/** One solid dark pill, at least 56 tall. A wrong pick: vermilion and dimmed, and it cannot be picked again (the only vermilion of the feature). */
function Choice({ piece, gloss, state, onPress }: ChoiceProps) {
  const wrong = state === 'wrong';
  const color = wrong || state === 'right' ? R.onAccent : R.text;
  const label = gloss ? glossLabel(piece.gloss) : `${piece.surface}${piece.reading && piece.reading !== piece.surface ? `, ${piece.reading}` : ''}`;
  return (
    <Pressable
      onPress={onPress}
      disabled={state !== 'idle'}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: state !== 'idle', selected: wrong }}
      style={({ pressed }) => [
        styles.choice,
        state === 'right' && styles.choiceRight,
        wrong && styles.choiceWrong,
        state === 'dim' && styles.choiceDim,
        pressed && styles.pressed,
      ]}
    >
      {gloss ? (
        <Text style={[styles.choiceGloss, { color }]} maxFontSizeMultiplier={1.3} numberOfLines={2}>
          {glossLabel(piece.gloss)}
        </Text>
      ) : (
        <ChoiceWord piece={piece} color={color} />
      )}
      {/* a mark beside the colour */}
      {state === 'right' || wrong ? (
        <View style={styles.mark}>{wrong ? <X size={IconSize.md} color={color} strokeWidth={2} /> : <Check size={IconSize.md} color={color} strokeWidth={2} />}</View>
      ) : null}
    </Pressable>
  );
}

function cardActions(props: ReelCardProps) {
  const onAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'next') props.onNext();
    else if (event.nativeEvent.actionName === 'previous') props.onPrevious();
  };
  return {
    accessibilityActions: [
      { name: 'next', label: 'Next card' },
      { name: 'previous', label: 'Previous card' },
    ],
    onAccessibilityAction: onAction,
  };
}

/**
 * A quiz ("Which word did you hear?" with a blank in the line, "What does this mean?" with the word highlighted) or a
 * saved word's Remember card (the same question, with the word's pips). A wrong pick is dimmed and shows the answer (the
 * word lit in the line, or its meaning), and the learner tries again; the right pick opens the card as a line card
 * (ReelCard does that). No timer, no Next button: a swipe moves on.
 */
export function QuestionCardView(props: ReelCardProps & { card: QuestionCard }) {
  const { card, song, clip, width, height, topInset, bottomInset, current, revealed, paused, knowledge, furigana, fontSize, sweep, reduceMotion, ui, pips } = props;
  const meaning = card.kind === 'meaning';
  const hint = showsAnswer(ui);
  const gloss = glossLabel(card.answerPiece.gloss);
  // The album cover stands between the question and the choices, when there is room for it.
  const [question, setQuestion] = useState(0);
  const [under, setUnder] = useState(0);
  const room = height - question - under - 2 * Spacing.md;
  const side = Math.min(Math.round(width * 0.62), room);
  const cover = song.still && !clip && question > 0 && under > 0 && side >= MIN_SLEEVE;
  const band = clip ? clipFrame({ width, height }) : videoBand({ width, height }, topInset + HEADER_HEIGHT, 'question');
  const measure = (set: (h: number) => void) => (event: LayoutChangeEvent) => set(Math.round(event.nativeEvent.layout.height));
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <Backdrop song={song} clip={clip} width={width} height={height} band={band} revealed={revealed} reduceMotion={reduceMotion} words={{ head: question > 0 ? question / height : 0.28, foot: under > 0 ? (height - under) / height : 0.66 }} onPress={props.onBackgroundPress} />
      {cover ? (
        <View style={[styles.cover, { top: question + Spacing.md + Math.round((room - side) / 2) }]} pointerEvents="none">
          <Sleeve song={song} side={side} />
        </View>
      ) : null}
      {current && paused ? <PlayMark at={song.still && !clip ? undefined : band} /> : null}
      <View style={[styles.question, { paddingTop: Math.max(topInset + 64, Math.round(height * 0.14)) }]} onLayout={measure(setQuestion)} pointerEvents="box-none">
        <View accessible accessibilityLabel={`${quizTitle(card)} ${spokenQuizLine(card, false)}`} {...cardActions(props)}>
          <Text style={styles.title} maxFontSizeMultiplier={1.3}>
            {quizTitle(card)}
          </Text>
          <AnswerLine
            pieces={card.line.pieces}
            parts={card.line.parts}
            answer={card.answerPiece}
            mode={meaning ? 'highlight' : 'blank'}
            hint={hint}
            sweep={current ? sweep : null}
            knowledge={knowledge}
            furigana={furigana}
            fontSize={fontSize}
            picked={props.picked}
            onWordPress={meaning ? props.onWordPress : undefined}
          />
        </View>
        {hint && meaning && gloss ? (
          <Text style={styles.answerGloss} maxFontSizeMultiplier={1.3}>
            {gloss}
          </Text>
        ) : null}
        {card.type === 'remember' && pips !== null ? <Pips count={pips} reduceMotion={reduceMotion} center /> : null}
      </View>
      <View style={[styles.under, { paddingBottom: bottomInset + Spacing.md }]} onLayout={measure(setUnder)} pointerEvents="box-none">
        <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel="Choices">
          {card.choices.map((choice, i) => (
            <Choice key={i} piece={choice} gloss={meaning} state={choiceState(card, ui, i)} onPress={() => props.onChoose(i)} />
          ))}
        </View>
        <View style={styles.caption}>
          <Caption song={song} sub={card.type === 'remember' ? 'Remember' : 'Quiz'} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    marginBottom: Spacing.sm,
    textAlign: 'center',
    ...TextStyles.sectionTitle,
    color: R.text,
    ...TEXT_SHADOW,
  },
  answerGloss: {
    marginTop: Spacing.sm,
    textAlign: 'center',
    fontFamily: Fonts.latin,
    fontWeight: '600',
    fontSize: Type.xl,
    color: R.amberText,
    ...TEXT_SHADOW,
  },
  question: {
    paddingHorizontal: Spacing.md,
  },
  cover: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  under: {
    paddingHorizontal: Spacing.md,
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  choices: {
    gap: Spacing.sm,
  },
  choice: {
    minHeight: CHOICE_HEIGHT,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Tint.pillBorder,
    backgroundColor: Tint.pill,
  },
  mark: {
    position: 'absolute',
    right: Spacing.md,
  },
  choiceRight: {
    backgroundColor: R.sageFill,
    borderColor: R.sageText,
  },
  choiceWrong: {
    backgroundColor: R.vermilionFill,
    borderColor: R.vermilionText,
    opacity: 0.6,
  },
  choiceDim: {
    opacity: 0.5,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  word: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  unit: {
    alignItems: 'center',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  choiceWord: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
  },
  choiceGloss: {
    textAlign: 'center',
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
  },
  /** Beside it stands Replay. */
  caption: {
    marginTop: Spacing.md,
    paddingRight: RAIL_ZONE - Spacing.md,
  },
});
