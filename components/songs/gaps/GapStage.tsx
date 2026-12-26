import { Heart, Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { hasOpen, type RoundState } from '@/utils/gapRound';
import { lyricFontSize } from '@/utils/reelsView';

import { Choices, LineCard, WordCard, type Reveal } from './GapChoices';
import { GapLine } from './GapLine';
import { TaskPanel, type WrongTile } from './GapTask';
import { TASK_LABEL } from './modes';
import { CHOICE_HEIGHT, CHOICE_MIN, Game, R } from './palette';
import type { AnswerCard } from './useGapFx';

/** Under this height the dim lines before and after the current one are left out, and the buttons are lower. */
const SHORT_SCREEN = 720;

interface StageProps {
  round: RoundState;
  hasVideo: boolean;
  furigana: boolean;
  /** The sweep over the current line; null: none (text mode, Reduce Motion). */
  sweep: Animated.Value | null;
  /** The sage flash over a cleared line. */
  flash: Animated.Value;
  shake: { key: string; n: number } | null;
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
  /** Whether the current line is in Saved lines; null: no line, or still being read. */
  liked: boolean | null;
  onLike: () => void;
  /** The learner paused (or the app was away): the line stands still, and can still be answered. */
  stopped: boolean;
  onPause: () => void;
  onPlay: () => void;
  /** To the line before or after; null: there is none. */
  onPrev: (() => void) | null;
  onForward: (() => void) | null;
  /** What the answered line on screen says; null: not to be shown (still asked, or no Japanese). */
  onBreakdown: (() => void) | null;
}

/**
 * The gaps being played: the current line between its dim neighbours, under it the choices or the word card, and at the
 * foot the player's buttons: Like, line before, Pause / Play, line after, Replay (without a video Like, line before, Skip / Next line). The choices stand on the foot and the line before has its own room, so neither
 * moves from one turn to the next, or while the video loads.
 */
export function GapStage({ round, hasVideo, furigana, sweep, flash, shake, reveal, card, reduceMotion, wrongTile, onPick, onTile, onSense, onCardGone, onCopy, onSkip, onNext, onReplay, liked, onLike, stopped, onPause, onPlay, onPrev, onForward, onBreakdown }: StageProps) {
  const window = useWindowDimensions();
  const curChars = round.cur >= 0 ? Array.from(round.song.lines[round.cur]?.text ?? '').length : 0;
  // a long line gets smaller letters and no dim neighbours, so it still fits above the buttons
  const curSize = Math.min(curChars > 22 ? 24 : curChars > 14 ? 28 : 34, lyricFontSize(window.width - 16));
  const short = window.height < SHORT_SCREEN;
  const compact = short || curChars > 14;
  const cur = round.cur;
  const prevLi = cur > 0 ? cur - 1 : -1;
  const nextLi = cur < 0 ? (round.song.lines.length > 0 ? 0 : -1) : cur + 1 < round.song.lines.length ? cur + 1 : -1;
  const yourTurn = round.phase === 'running' && round.waiting && !round.replaying && cur >= 0 && hasOpen(round, cur);
  const task = round.phase === 'running' && cur >= 0 && round.lines[cur]?.visited ? round.lines[cur].task : null;
  // A picked meaning stays, marked, until the song goes on; a built line gives way to its English.
  const showTask = !!task && (task.status === null || task.kind === 'sense');
  const showChoices = round.phase === 'running' && !reveal && !!round.active;
  // The word card shows for the last gap of a line; the next gap's buttons take its place.
  const showCard = !!card && !reveal && !showChoices && !showTask;
  const showBreakdown = !!onBreakdown && !card && !reveal && !showChoices && !showTask;
  // The song waits for the answer: Play sings the line once more.
  const still = stopped || yourTurn;

  return (
    <>
      <ScrollView style={styles.mid} contentContainerStyle={styles.midContent} bounces={false} showsVerticalScrollIndicator={false}>
        <View style={[styles.tagRow, short && styles.tagShort]}>
          {task ? <Text style={styles.typeLabel}>{TASK_LABEL[task.kind]}</Text> : null}
          {yourTurn ? (
            <Text style={styles.turnLabel} accessibilityLiveRegion="polite">
              Your turn
            </Text>
          ) : null}
        </View>
        {!short ? (
          <View style={styles.dim}>
            {prevLi >= 0 && !compact ? <GapLine round={round} li={prevLi} role="prev" furigana={furigana} fontSize={Type.md} sweep={null} shake={null} reduceMotion={reduceMotion} /> : null}
          </View>
        ) : null}
        <View style={[styles.cur, short && styles.curShort]}>
          <Animated.View pointerEvents="none" style={[styles.flash, { opacity: flash }]} />
          {cur >= 0 ? (
            <GapLine
              round={round}
              li={cur}
              role="cur"
              furigana={furigana}
              fontSize={curSize}
              sweep={sweep}
              shake={shake}
              reduceMotion={reduceMotion}
            />
          ) : (
            <Text style={styles.dots} accessibilityLabel="Waiting for the first line">
              …
            </Text>
          )}
        </View>
        {nextLi >= 0 && !compact ? (
          <View style={styles.dim}>
            <GapLine round={round} li={nextLi} role="next" furigana={furigana} fontSize={Type.md} sweep={null} shake={null} reduceMotion={reduceMotion} />
          </View>
        ) : null}
      </ScrollView>

      {/* Scrolls when large text or three long meanings are taller than the screen. */}
      <ScrollView style={styles.under} contentContainerStyle={[styles.underContent, short && styles.underShort]} bounces={false} showsVerticalScrollIndicator={false}>
        {reveal ? <Choices choices={reveal.choices} reveal={reveal} onPick={onPick} short={short} /> : null}
        {showChoices && round.active ? <Choices choices={round.active.choices} reveal={null} onPick={onPick} short={short} /> : null}
        {showTask && task ? <TaskPanel task={task} pieces={round.song.lines[cur].pieces} wrong={wrongTile} reduceMotion={reduceMotion} onTile={onTile} onSense={onSense} /> : null}
        {showCard && card?.piece ? <WordCard piece={card.piece} ok={card.ok} retry={card.retry} line={card.line} onDismiss={onCardGone} onCopy={onCopy} /> : null}
        {showCard && card && !card.piece && card.line ? <LineCard line={card.line} ok={card.ok} onDismiss={onCardGone} /> : null}
        {showBreakdown && onBreakdown ? <FilledButton label="Breakdown" variant="outline" size={short ? 'small' : 'regular'} onPress={onBreakdown} style={styles.breakdown} /> : null}
      </ScrollView>
      {round.phase === 'running' || round.phase === 'ready' ? (
        <View style={[styles.foot, short && styles.footShort]}>
          {round.phase !== 'running' ? null : (
            <>
              <IconButton label={liked ? 'Liked, tap to take back' : 'Like line'} onPress={cur < 0 ? null : onLike}>
                <Heart size={IconSize.lg} color={liked ? R.indigo : R.text} fill={liked ? R.indigo : 'none'} />
              </IconButton>
              <IconButton label="Previous line" onPress={onPrev}>
                <SkipBack size={IconSize.lg} color={R.text} />
              </IconButton>
              {!hasVideo ? (
                hasOpen(round, cur) ? (
                  <FilledButton label="Skip line" variant="outline" size={short ? 'small' : 'regular'} onPress={onSkip} style={styles.action} />
                ) : (
                  <FilledButton label="Next line" size={short ? 'small' : 'regular'} onPress={onNext} style={styles.action} />
                )
              ) : (
                <>
                  <IconButton label={still ? 'Play' : 'Pause'} onPress={still ? onPlay : onPause} main>
                    {still ? <Play size={IconSize.lg} color={R.onAccent} fill={R.onAccent} /> : <Pause size={IconSize.lg} color={R.onAccent} fill={R.onAccent} />}
                  </IconButton>
                  <IconButton label="Next line" onPress={onForward}>
                    <SkipForward size={IconSize.lg} color={R.text} />
                  </IconButton>
                  <IconButton label="Replay line" onPress={cur < 0 || round.replaying ? null : onReplay}>
                    <RotateCcw size={IconSize.lg} color={R.text} />
                  </IconButton>
                </>
              )}
            </>
          )}
        </View>
      ) : null}
    </>
  );
}

/** `main`: the filled one in the middle. Null: nothing to do now. */
function IconButton({ label, onPress, main, children }: { label: string; onPress: (() => void) | null; main?: boolean; children: ReactNode }) {
  return (
    <Pressable
      onPress={onPress ?? undefined}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      style={({ pressed }) => [styles.iconButton, main && styles.main, pressed && styles.pressed, !onPress && styles.off]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mid: {
    flex: 1,
    minHeight: 0,
  },
  // From the top, so the current line starts at one height whatever stands around it.
  midContent: {
    flexGrow: 1,
    gap: Spacing.xs,
  },
  tagRow: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.ms,
  },
  tagShort: {
    minHeight: 18,
  },
  typeLabel: {
    ...TextStyles.meta,
    color: R.textSecondary,
  },
  turnLabel: {
    ...TextStyles.meta,
    fontWeight: '600',
    color: R.indigoText,
  },
  dim: {
    opacity: 0.7,
    minHeight: 48,
    maxHeight: 64,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cur: {
    minHeight: 96,
    justifyContent: 'center',
    paddingVertical: 2,
  },
  curShort: {
    minHeight: 0,
  },
  flash: {
    ...(StyleSheet.absoluteFill as object),
    borderRadius: Radius.md,
    backgroundColor: Game.clear,
  },
  dots: {
    textAlign: 'center',
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
    color: R.textSecondary,
  },
  under: {
    flexGrow: 0,
    flexShrink: 1,
  },
  underContent: {
    minHeight: CHOICE_MIN * 2 + Spacing.sm,
    justifyContent: 'flex-end',
    gap: Spacing.sm,
  },
  underShort: {
    minHeight: CHOICE_HEIGHT * 2 + Spacing.sm,
  },
  foot: {
    minHeight: 52,
    marginTop: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.ms,
  },
  footShort: {
    minHeight: 44,
  },
  action: {
    minWidth: 160,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  main: {
    width: 52,
    height: 52,
    borderRadius: Radius.pill,
    backgroundColor: R.indigoFill,
  },
  breakdown: {
    alignSelf: 'center',
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  off: {
    opacity: 0.4,
  },
});
