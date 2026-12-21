import { Pressable, StyleSheet, Text, View, type AccessibilityActionEvent } from 'react-native';

import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import type { QuizCard, RememberCard, SongPiece } from '@/utils/reelsFeed';
import { choiceState, quizTitle, spokenQuizLine, type ChoiceState } from '@/utils/reelsQuiz';
import { glossLabel, songTitleOnly } from '@/utils/reelsView';

import { AnswerLine } from './AnswerLine';
import { Backdrop } from './CardBackdrop';
import { CHOICE_HEIGHT, R, RAIL_ZONE, TEXT_SHADOW, Tint } from './palette';
import { Pips } from './Pips';
import type { ReelCardProps } from './ReelCard';

const SIDE = { paddingLeft: Spacing.md, paddingRight: RAIL_ZONE - 4 } as const;

function Caption({ song, sub }: { song: ReelCardProps['song']; sub: string }) {
  return (
    <View accessible accessibilityLabel={`${song.artist ? `${song.artist}, ` : ''}${songTitleOnly(song.artist, song.title)}, ${sub}`}>
      <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {song.artist ? `${song.artist} · ` : ''}
        {songTitleOnly(song.artist, song.title)}
      </Text>
      <Text style={styles.sub} maxFontSizeMultiplier={1.3}>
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
  picked: boolean;
  answered: boolean;
  onPress: () => void;
}

/** One solid dark pill, at least 56 tall. Right: sage. The wrong one picked: vermilion (the only vermilion of the feature). */
function Choice({ piece, gloss, state, picked, answered, onPress }: ChoiceProps) {
  const onSolid = state === 'right' || state === 'wrong';
  const color = onSolid ? R.onSolid : R.text;
  const label = gloss ? glossLabel(piece.gloss) : `${piece.surface}${piece.reading && piece.reading !== piece.surface ? `, ${piece.reading}` : ''}`;
  return (
    <Pressable
      onPress={onPress}
      disabled={answered}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: answered, selected: picked }}
      style={({ pressed }) => [
        styles.choice,
        state === 'right' && styles.choiceRight,
        state === 'wrong' && styles.choiceWrong,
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
    </Pressable>
  );
}

function BigButton({ label, onPress, tone }: { label: string; onPress: () => void; tone: 'plain' | 'sage' | 'amber' }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.big, tone === 'sage' && styles.bigSage, tone === 'amber' && styles.bigAmber, pressed && styles.pressed]}
    >
      <Text style={[styles.bigLabel, tone === 'sage' && styles.bigLabelOnSage, tone === 'amber' && styles.bigLabelOnAmber]} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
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
 * "Which word did you hear?" (a blank in the line, three words) or "What does this mean?" (the word highlighted, three
 * glosses). One answer, no timer; a miss shows the right one and a Next button.
 */
export function QuizCardView(props: ReelCardProps & { card: QuizCard }) {
  const { card, song, width, height, topInset, bottomInset, current, revealed, paused, knowledge, furigana, fontSize, reduceMotion, ui, pips, pulse } = props;
  const meaning = card.kind === 'meaning';
  const answered = ui.result !== null;
  const gloss = glossLabel(card.answerPiece.gloss);
  return (
    <View style={{ width, height }}>
      <Backdrop song={song} width={width} height={height} revealed={revealed} reduceMotion={reduceMotion} shade="both" paused={current && paused} onPress={props.onBackgroundPress} />
      <View style={[SIDE, { paddingTop: Math.max(topInset + 64, Math.round(height * 0.14)) }]} pointerEvents="box-none">
        <View
          accessible
          accessibilityLabel={`${quizTitle(card)} ${spokenQuizLine(card, answered)}`}
          {...cardActions(props)}
        >
          <Text style={styles.title} maxFontSizeMultiplier={1.3}>
            {quizTitle(card)}
          </Text>
          <AnswerLine
            pieces={card.line.pieces}
            answer={card.answerPiece}
            mode={meaning ? 'highlight' : 'blank'}
            settled={answered}
            knowledge={knowledge}
            furigana={furigana}
            fontSize={fontSize}
            reduceMotion={reduceMotion}
          />
        </View>
        {answered && !meaning && gloss ? (
          <Text style={styles.answerGloss} maxFontSizeMultiplier={1.3}>
            {gloss}
          </Text>
        ) : null}
        {ui.result === 'right' && pips !== null ? (
          <Pips count={pips} pulse={pulse} reduceMotion={reduceMotion} center />
        ) : null}
      </View>
      <View style={[styles.under, SIDE, { paddingBottom: bottomInset + Spacing.md + 2 }]} pointerEvents="box-none">
        <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel="Choices">
          {card.choices.map((choice, i) => (
            <Choice
              key={i}
              piece={choice}
              gloss={meaning}
              state={choiceState(card, ui, i)}
              picked={ui.picked === i}
              answered={answered}
              onPress={() => props.onChoose(i)}
            />
          ))}
        </View>
        {answered ? <BigButton label="Next" tone="plain" onPress={props.onNext} /> : null}
        <View style={styles.caption}>
          <Caption song={song} sub="Quiz" />
        </View>
      </View>
    </View>
  );
}

/** A saved word comes back: "Remember this word?" with its line. Show the meaning, then "Got it" or "Not yet". */
export function RememberCardView(props: ReelCardProps & { card: RememberCard }) {
  const { card, song, width, height, bottomInset, current, revealed, paused, knowledge, furigana, fontSize, reduceMotion, ui } = props;
  const word = card.answerPiece;
  const reading = word.reading && word.reading !== word.surface ? word.reading : null;
  return (
    <View style={{ width, height }}>
      <Backdrop song={song} width={width} height={height} revealed={revealed} reduceMotion={reduceMotion} shade="foot" paused={current && paused} onPress={props.onBackgroundPress} />
      <View style={[styles.foot, SIDE, { paddingBottom: bottomInset + Spacing.md + 2 }]} pointerEvents="box-none">
        <View style={styles.body} accessible accessibilityLabel={`Remember this word? ${card.line.text}`} {...cardActions(props)}>
          <Text style={styles.title} maxFontSizeMultiplier={1.3}>
            Remember this word?
          </Text>
          <AnswerLine
            pieces={card.line.pieces}
            answer={word}
            mode="target"
            settled={ui.revealed}
            knowledge={knowledge}
            furigana={furigana}
            fontSize={Math.round(fontSize * 1.1)}
            reduceMotion={reduceMotion}
          />
        </View>
        {ui.revealed ? (
          <>
            <View style={styles.reveal} accessible accessibilityLabel={`${reading ?? word.surface}, ${glossLabel(word.gloss)}`}>
              {reading ? (
                <Text style={styles.revealReading} maxFontSizeMultiplier={1.3}>
                  {reading}
                </Text>
              ) : null}
              <Text style={styles.revealGloss} maxFontSizeMultiplier={1.3}>
                {glossLabel(word.gloss)}
              </Text>
            </View>
            {ui.result === null ? (
              <View style={styles.pair}>
                <View style={styles.half}>
                  <BigButton label="Not yet" tone="amber" onPress={() => props.onRemembered(false)} />
                </View>
                <View style={styles.half}>
                  <BigButton label="Got it" tone="sage" onPress={() => props.onRemembered(true)} />
                </View>
              </View>
            ) : (
              <BigButton label="Next" tone="plain" onPress={props.onNext} />
            )}
          </>
        ) : (
          <BigButton label="Show meaning" tone="plain" onPress={props.onReveal} />
        )}
        <View style={styles.caption}>
          <Caption song={song} sub="Remember" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    marginBottom: 6,
    textAlign: 'center',
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    color: R.text,
    ...TEXT_SHADOW,
  },
  answerGloss: {
    marginTop: 6,
    textAlign: 'center',
    fontFamily: Fonts.uiBold,
    fontSize: Type.xl,
    color: R.amberText,
    ...TEXT_SHADOW,
  },
  under: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  choices: {
    gap: 10,
  },
  choice: {
    minHeight: CHOICE_HEIGHT,
    paddingVertical: 6,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Tint.pillBorder,
    backgroundColor: Tint.pill,
  },
  choiceRight: {
    backgroundColor: R.sageFill,
    borderColor: R.sageText,
  },
  choiceWrong: {
    backgroundColor: R.vermilionFill,
    borderColor: R.vermilionText,
  },
  choiceDim: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.7,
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
    fontFamily: Fonts.uiBold,
    fontSize: Type.xl,
  },
  choiceGloss: {
    textAlign: 'center',
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
  },
  big: {
    minHeight: CHOICE_HEIGHT,
    marginTop: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: R.text,
  },
  bigSage: {
    backgroundColor: R.sageFill,
  },
  bigAmber: {
    backgroundColor: R.amberFill,
  },
  bigLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    color: R.background,
  },
  bigLabelOnSage: {
    color: R.onSolid,
  },
  bigLabelOnAmber: {
    color: R.onAmberFill,
  },
  caption: {
    marginTop: Spacing.md,
  },
  foot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  body: {
    marginBottom: Spacing.md,
  },
  reveal: {
    alignItems: 'center',
    marginBottom: 2,
  },
  revealReading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
    color: R.indigoText,
    ...TEXT_SHADOW,
  },
  revealGloss: {
    textAlign: 'center',
    fontFamily: Fonts.uiBold,
    fontSize: Type.xl,
    color: R.text,
    ...TEXT_SHADOW,
  },
  pair: {
    flexDirection: 'row',
    gap: 10,
  },
  half: {
    flex: 1,
  },
  name: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    color: R.text,
    ...TEXT_SHADOW,
  },
  sub: {
    marginTop: 2,
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
    ...TEXT_SHADOW,
  },
});
