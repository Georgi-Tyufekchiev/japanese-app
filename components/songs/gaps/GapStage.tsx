import { RotateCcw } from 'lucide-react-native';
import { Animated, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { SquishPressable } from '@/components/Motion';
import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { choicesVisible, hasOpen, modeOf, type RoundState } from '@/utils/gapRound';
import { lyricFontSize } from '@/utils/reelsView';

import { Choices, LineCard, WordCard, type Reveal } from './GapChoices';
import { GapLine, type SlotRefs } from './GapLine';
import { TaskPanel, type WrongTile } from './GapTask';
import { GAP_LABEL, TASK_LABEL } from './modes';
import { Game, R } from './palette';
import type { AnswerCard } from './useGapFx';

/** Under this height the dim lines before and after the current one are left out. */
const SHORT_SCREEN = 720;

interface StageProps {
  round: RoundState;
  hasVideo: boolean;
  fever: boolean;
  furigana: boolean;
  /** The sweep over the current line; null: none (text mode, Reduce Motion). */
  sweep: Animated.Value | null;
  /** The sage flash over a cleared line. */
  flash: Animated.Value;
  shake: { key: string; n: number } | null;
  slotRefs: SlotRefs;
  /** The choices as they were answered, marked, for a moment. */
  reveal: Reveal | null;
  card: AnswerCard | null;
  reduceMotion: boolean;
  wrongTile: WrongTile | null;
  onPick: (n: number) => void;
  onTile: (n: number) => void;
  onSense: (n: number) => void;
  onCardGone: () => void;
  /** The word card held down: its word is copied. */
  onCopy: (text: string) => void;
  onSkip: () => void;
  onNext: () => void;
  onReplay: () => void;
}

/** The gaps being played: the current line between its dim neighbours, and under it the choices, the word card or the buttons. */
export function GapStage({ round, hasVideo, fever, furigana, sweep, flash, shake, slotRefs, reveal, card, reduceMotion, wrongTile, onPick, onTile, onSense, onCardGone, onCopy, onSkip, onNext, onReplay }: StageProps) {
  const window = useWindowDimensions();
  const curChars = round.cur >= 0 ? Array.from(round.song.lines[round.cur]?.text ?? '').length : 0;
  // a long line gets smaller letters and no dim neighbours, so it still fits above the buttons
  const curSize = Math.min(curChars > 22 ? 24 : curChars > 14 ? 28 : 34, lyricFontSize(window.width - 16));
  const compact = window.height < SHORT_SCREEN || curChars > 14;
  const cur = round.cur;
  const prevLi = cur > 0 ? cur - 1 : -1;
  const nextLi = cur < 0 ? (round.song.lines.length > 0 ? 0 : -1) : cur + 1 < round.song.lines.length ? cur + 1 : -1;
  const yourTurn = round.phase === 'running' && round.waiting && !round.replaying && cur >= 0 && hasOpen(round, cur);
  const task = round.phase === 'running' && cur >= 0 && round.lines[cur]?.visited ? round.lines[cur].task : null;
  // A picked meaning stays, marked, until the song goes on; a built line gives way to its English.
  const showTask = !!task && (task.status === null || task.kind === 'sense');
  const mixType = round.mode === 'mix' && cur >= 0 && round.lines[cur] ? modeOf(round, cur) : null;
  const showChoices = round.phase === 'running' && !reveal && !!round.active && choicesVisible(round);
  // The word card shows for the last gap of a line; the next gap's buttons take its place.
  const showCard = !!card && !reveal && !showChoices && !showTask;
  const hiddenChoices = round.phase === 'running' && !reveal && !!round.active && !choicesVisible(round);

  return (
    <>
      <ScrollView style={styles.mid} contentContainerStyle={styles.midContent} bounces={false} showsVerticalScrollIndicator={false}>
        <View style={styles.tagRow}>
          {task ? (
            <View style={styles.typeTag}>
              <Text style={styles.typeLabel}>{TASK_LABEL[task.kind]}</Text>
            </View>
          ) : mixType ? (
            <View style={[styles.typeTag, mixType === 'listen' && styles.typeListen, mixType === 'meaning' && styles.typeMeaning]}>
              <Text style={[styles.typeLabel, mixType === 'listen' && styles.typeListenLabel, mixType === 'meaning' && styles.typeMeaningLabel]}>{GAP_LABEL[mixType]}</Text>
            </View>
          ) : null}
          {yourTurn ? (
            <View style={styles.turn} accessibilityLiveRegion="polite">
              <Text style={styles.turnLabel}>Your turn</Text>
            </View>
          ) : null}
        </View>
        {prevLi >= 0 && !compact ? (
          <View style={styles.dimPrev}>
            <GapLine round={round} li={prevLi} role="prev" furigana={furigana} fontSize={Type.md} sweep={null} shake={null} reduceMotion={reduceMotion} fever={fever} />
          </View>
        ) : null}
        <View style={styles.cur}>
          <Animated.View pointerEvents="none" style={[styles.flash, { opacity: flash }]} />
          {cur >= 0 ? (
            <GapLine
              round={round}
              li={cur}
              role="cur"
              furigana={furigana}
              fontSize={curSize}
              sweep={sweep}
              slotRefs={slotRefs}
              shake={shake}
              reduceMotion={reduceMotion}
              fever={fever}
            />
          ) : (
            <Text style={styles.dots} accessibilityLabel="Waiting for the first line">
              …
            </Text>
          )}
        </View>
        {nextLi >= 0 && !compact ? (
          <View style={styles.dimNext}>
            <GapLine round={round} li={nextLi} role="next" furigana={furigana} fontSize={Type.md} sweep={null} shake={null} reduceMotion={reduceMotion} fever={fever} />
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.under}>
        {reveal ? <Choices choices={reveal.choices} reveal={reveal} onPick={onPick} /> : null}
        {showChoices && round.active ? <Choices choices={round.active.choices} reveal={null} onPick={onPick} /> : null}
        {showTask && task ? <TaskPanel task={task} pieces={round.song.lines[cur].pieces} wrong={wrongTile} reduceMotion={reduceMotion} onTile={onTile} onSense={onSense} /> : null}
        {showCard && card?.piece ? <WordCard piece={card.piece} ok={card.ok} retry={card.retry} line={card.line} onDismiss={onCardGone} onCopy={onCopy} /> : null}
        {showCard && card && !card.piece && card.line ? <LineCard line={card.line} ok={card.ok} onDismiss={onCardGone} /> : null}
        {hiddenChoices && !showCard ? <Text style={styles.listenHint}>Listen</Text> : null}
        {!hasVideo && round.phase === 'running' ? (
          <View style={styles.textRow}>
            {hasOpen(round, cur) ? (
              <SquishPressable onPress={onSkip} accessibilityRole="button" style={styles.action}>
                <Text style={styles.actionLabel}>Skip line</Text>
              </SquishPressable>
            ) : (
              <SquishPressable onPress={onNext} accessibilityRole="button" style={[styles.action, styles.actionMain]}>
                <Text style={styles.actionMainLabel}>Next line</Text>
              </SquishPressable>
            )}
          </View>
        ) : null}
      </View>
      {hasVideo && round.phase === 'running' && cur >= 0 ? (
        <SquishPressable
          onPress={onReplay}
          disabled={round.replaying}
          accessibilityRole="button"
          accessibilityLabel="Replay line"
          accessibilityState={{ disabled: round.replaying }}
          style={[styles.replay, round.replaying && styles.off]}
        >
          <RotateCcw size={IconSize.md} color={R.text} strokeWidth={2} />
          <Text style={styles.replayLabel}>Replay</Text>
        </SquishPressable>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  mid: {
    flex: 1,
    minHeight: 0,
  },
  midContent: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  tagRow: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  typeTag: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    backgroundColor: Game.soft,
  },
  typeListen: {
    backgroundColor: R.indigoSoft,
  },
  typeMeaning: {
    backgroundColor: R.amberSoft,
  },
  typeLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xs,
    color: R.text,
  },
  typeListenLabel: {
    color: R.indigoText,
  },
  typeMeaningLabel: {
    color: R.amberText,
  },
  turn: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    backgroundColor: R.indigoFill,
  },
  turnLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xs,
    color: R.onSolid,
  },
  dimPrev: {
    opacity: 0.6,
    maxHeight: 64,
    overflow: 'hidden',
  },
  dimNext: {
    opacity: 0.5,
    maxHeight: 64,
    overflow: 'hidden',
  },
  cur: {
    minHeight: 96,
    justifyContent: 'center',
    paddingVertical: 2,
  },
  flash: {
    ...(StyleSheet.absoluteFill as object),
    borderRadius: Radius.md,
    backgroundColor: Game.clear,
  },
  dots: {
    textAlign: 'center',
    fontFamily: Fonts.ui,
    fontSize: Type.xxl,
    color: R.textSecondary,
  },
  under: {
    minHeight: 150,
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  listenHint: {
    textAlign: 'center',
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.indigoText,
  },
  textRow: {
    alignItems: 'center',
  },
  replay: {
    alignSelf: 'center',
    minHeight: 44,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  replayLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.sm,
    color: R.text,
  },
  action: {
    minHeight: 48,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Game.choiceBorder,
    backgroundColor: Game.choice,
  },
  actionMain: {
    backgroundColor: R.indigoFill,
    borderColor: R.indigoFill,
  },
  actionLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  actionMainLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.onSolid,
  },
  off: {
    opacity: 0.4,
  },
});
