import { memo, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';

import { Fonts, Spacing, TextStyles, Type } from '@/constants/theme';
import { clipFrame, type FootageClip } from '@/utils/footage';
import { knowledgeOf, type FeedCard, type Knowledge, type LineCard, type SongPiece } from '@/utils/reelsFeed';
import type { Cue } from '@/utils/reelsCues';
import type { CardUi } from '@/utils/reelsQuiz';
import { glossLabel, lineStatus, songTitleOnly, statusParts, videoBand } from '@/utils/reelsView';

import { Backdrop, PlayMark, type CardSong } from './CardBackdrop';
import { CuePill } from './CuePill';
import { LyricLine, type WordTap } from './LyricLine';
import { Pips } from './Pips';
import { QuestionCardView } from './QuizCards';
import { HEADER_HEIGHT, R, RAIL_HEIGHT, RAIL_ZONE, Scrim, TEXT_SHADOW, TRANSLATION_TEXT } from './palette';
import { SHARED } from './shared';
import { MIN_SLEEVE, Sleeve } from './Sleeve';

export type { CardSong };

export interface ReelCardProps {
  card: FeedCard;
  song: CardSong;
  /** The fancam behind this card ; null: the song's own picture. */
  clip?: FootageClip | null;
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  /** The card that is showing (the one the sweep and the play mark belong to). */
  current: boolean;
  /** The video is playing behind this card: its poster fades away. */
  revealed: boolean;
  /** The learner paused the video: a play mark shows. */
  paused: boolean;
  knowledge: Knowledge;
  /** Nothing can play the song here (no video, or one that fails): the line is read aloud, and the card says so. */
  voice: boolean;
  /** The piece whose word is open in the panel; null: none (or not on this card). */
  picked: number | null;
  /** The word panel's height while it is open over this card, else 0: the line moves up out of its way. */
  panelHeight: number;
  furigana: boolean;
  fontSize: number;
  /** The karaoke sweep of the current card; null: no sweep. */
  sweep: Animated.Value | null;
  reduceMotion: boolean;
  onWordPress: (tap: WordTap) => void;
  /** Held down: a word (by its place in the line) or the translation is copied. */
  onCopyWord: (index: number) => void;
  onCopy: (text: string) => void;
  onBackgroundPress: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSaveAll: () => void;
  onBreakdown: () => void;
  onReplay: () => void;
  /** The first-time cue over this line; null: none. */
  cue: Cue | null;
  /** What the learner did on this card (the picks of a quiz or Remember card). */
  ui: CardUi;
  /** The question is answered and its choices have shown which was right: the card is a line now. */
  opened: boolean;
  /** The question's word, when it is saved: its pips; null when it is not saved. */
  pips: number | null;
  /** The pips of this card's word just filled: they pulse. */
  pulse: boolean;
  onChoose: (index: number) => void;
  /** The line's translation; null: none, or switched off. A question not answered yet never gets one. */
  translation: string | null;
  /** The translation is Apple's on-device one: an amber ✦ before it, and never on a quiz or Remember card, even opened. */
  machine?: boolean;
}

/** Room a cue needs above the line. */
const CUE_ROOM = 44 + Spacing.md;

/** With no word to look up, the learner gets this long to understand the line before its English comes. */
export const LATE_MS = 3000;

/** The line's English: at once, or (`late`) faded in a moment after its card settled. Its room is kept, so nothing moves. */
function Translation({ text, machine, late, current, reduceMotion, onCopy }: { text: string; machine?: boolean; late: boolean; current: boolean; reduceMotion: boolean; onCopy: (text: string) => void }) {
  const [shown] = useState(() => new Animated.Value(late ? 0 : 1));
  useEffect(() => {
    // Once it has come it stays: swiping back does not start the wait again.
    if (!late) {
      shown.setValue(1);
      return;
    }
    if (!current) return;
    const animation = Animated.timing(shown, { toValue: 1, delay: LATE_MS, duration: reduceMotion ? 0 : LIFT_MS, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [late, current, reduceMotion, shown]);
  return (
    <Animated.View style={{ opacity: shown }}>
      <Text style={styles.translation} maxFontSizeMultiplier={1.3} onLongPress={() => onCopy(text)} suppressHighlighting>
        {machine ? <Text style={styles.machineMark}>✦ </Text> : null}
        {text}
      </Text>
    </Animated.View>
  );
}

/** The words move up and back over this long. */
const LIFT_MS = 220;

/** 0 → 1 while the word panel is open; at once under Reduce Motion. */
function useLift(up: boolean, reduceMotion: boolean): Animated.Value {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const animation = Animated.timing(value, { toValue: up ? 1 : 0, duration: reduceMotion ? 0 : LIFT_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [up, reduceMotion, value]);
  return value;
}

function LineCardView(props: ReelCardProps & { card: LineCard; answer?: SongPiece }) {
  const { card, song, clip, width, height, topInset, bottomInset, voice, picked, panelHeight, current, revealed, paused, knowledge, furigana, fontSize, sweep, reduceMotion, pips, pulse, translation, machine } = props;
  // The word a question asked, or the new word this card is for (`LineCard.meet`): it stands with its meaning under the line.
  const meet = card.meet && knowledgeOf(knowledge, card.meet.wordId as number) !== 'known' ? card.meet : undefined;
  const answer = props.answer ?? meet;
  const status = lineStatus(card.line, knowledge);
  const parts = statusParts(status);
  // Every word known, and no question behind it: the English waits a moment (docs/songs.md 13.8).
  // a doubtful word is not one the learner knows: its English shows at once
  const late = !answer && status.newWords === 0 && status.savedWords === 0 && !card.line.pieces.some((p) => p.uncertain);
  const name = `${song.artist ? `${song.artist} · ` : ''}${songTitleOnly(song.artist, song.title)}`;
  const spoken = `${card.line.text}. ${meet ? `${meet.surface}, ${glossLabel(meet.gloss)}. ` : ''}${translation ? `${machine ? 'Machine translation: ' : ''}${translation}. ` : ''}${name}. ${parts.map((p) => p.text).join(', ')}`;
  // Where things are: the room left for the cover, the top of the words, and the height of the caption under them.
  const [slot, setSlot] = useState(Math.round(height * 0.44));
  const [bodyTop, setBodyTop] = useState(0);
  const [captionHeight, setCaptionHeight] = useState(0);
  const onSlot = (event: LayoutChangeEvent) => setSlot(Math.round(event.nativeEvent.layout.height));
  const onBody = (event: LayoutChangeEvent) => setBodyTop(Math.round(event.nativeEvent.layout.y));
  const onCaption = (event: LayoutChangeEvent) => setCaptionHeight(Math.round(event.nativeEvent.layout.height));
  const overRail = height - topInset - HEADER_HEIGHT - RAIL_HEIGHT - bottomInset - 2 * Spacing.md;
  const side = Math.min(width - 2 * Spacing.lg, slot - Spacing.md, overRail);
  const cover = song.still && !clip && side >= MIN_SLEEVE;
  const band = clip ? clipFrame({ width, height }) : videoBand({ width, height }, topInset + HEADER_HEIGHT, 'line');
  const mark = current && paused && panelHeight === 0;
  const lift = useLift(panelHeight > 0, reduceMotion);
  // The words stop just over the panel, and never go up under the top row.
  const up = Math.max(0, Math.min(panelHeight - captionHeight - bottomInset, bodyTop - topInset - HEADER_HEIGHT));
  // The shade begins with the first of the words: the line's top, or the rail beside it where that stands higher.
  const railTop = height - bottomInset - Spacing.md - RAIL_HEIGHT;
  const foot = Math.min(bodyTop > 0 ? bodyTop : height, railTop) / height;
  const rise = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -up] });
  const shrink = lift.interpolate({ inputRange: [0, 1], outputRange: [1, Math.max(0.3, (side - up) / Math.max(1, side))] });
  const onAction = (event: AccessibilityActionEvent) => {
    switch (event.nativeEvent.actionName) {
      case 'next':
        return props.onNext();
      case 'previous':
        return props.onPrevious();
      case 'saveAll':
        return props.onSaveAll();
      case 'breakdown':
        return props.onBreakdown();
    }
  };
  // Clipped: the poster overhangs the card (it lines up with the oversized video), and unclipped it drew over the
  // neighbouring cards (the next card's letterbox covered the bottom third of this one). QuizCards does the same.
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <Backdrop song={song} clip={clip} width={width} height={height} band={band} revealed={revealed} reduceMotion={reduceMotion} words={{ foot }} shadeLift={rise} onPress={props.onBackgroundPress} />
      {mark && !cover ? <PlayMark at={band} /> : null}
      <View style={[styles.column, { paddingTop: topInset + HEADER_HEIGHT, paddingBottom: bottomInset + Spacing.md }]} pointerEvents="box-none">
        <View style={styles.slot} onLayout={onSlot} pointerEvents="box-none">
          {cover ? (
            <Animated.View pointerEvents="none" style={{ transformOrigin: 'top', transform: [{ scale: shrink }] }}>
              <Sleeve song={song} side={side} />
              {mark ? <PlayMark /> : null}
            </Animated.View>
          ) : null}
          {props.cue && panelHeight === 0 && slot >= CUE_ROOM ? (
            <View style={styles.cue} pointerEvents="box-none">
              <CuePill cue={props.cue} onBreakdown={props.onBreakdown} onReplay={props.onReplay} />
            </View>
          ) : null}
        </View>
        <Animated.View style={[styles.body, { transform: [{ translateY: rise }] }]} onLayout={onBody} pointerEvents="box-none">
          <LyricLine
            pieces={card.line.pieces}
            parts={card.line.parts}
            text={card.line.text}
            knowledge={knowledge}
            furigana={furigana}
            fontSize={fontSize}
            sweep={current ? sweep : null}
            picked={picked}
            lit={answer}
            onWordPress={props.onWordPress}
            onWordHold={props.onCopyWord}
          />
          {answer ? (
            <View style={styles.answer}>
              <Text style={styles.answerText} maxFontSizeMultiplier={1.3}>
                <Text style={styles.answerWord}>{answer.surface}</Text>  {glossLabel(answer.gloss)}
              </Text>
              {pips !== null ? <Pips count={pips} pulse={pulse} reduceMotion={reduceMotion} inline /> : null}
            </View>
          ) : null}
          {translation ? <Translation text={translation} machine={machine} late={late} current={current} reduceMotion={reduceMotion} onCopy={props.onCopy} /> : null}
        </Animated.View>
        <View
          style={styles.caption}
          onLayout={onCaption}
          accessible
          accessibilityLabel={spoken}
          accessibilityActions={[
            { name: 'next', label: 'Next line' },
            { name: 'previous', label: 'Previous line' },
            { name: 'saveAll', label: 'Save all new words' },
            { name: 'breakdown', label: 'Breakdown' },
          ]}
          onAccessibilityAction={onAction}
        >
          <Text style={SHARED.captionName} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {name}
          </Text>
          <Text style={SHARED.captionSub} maxFontSizeMultiplier={1.3}>
            {parts.map((part, n) => (
              <Text key={part.tone} style={part.tone === 'new' ? styles.toneNew : styles.toneSaved}>
                {n > 0 ? ' · ' : ''}
                {part.text}
              </Text>
            ))}
            {voice ? <Text style={styles.toneVoice}> · read aloud</Text> : null}
          </Text>
        </View>
      </View>
      {current && sweep && !voice ? (
        <View style={[styles.track, { bottom: Math.max(bottomInset - Spacing.sm, Spacing.sm) }]} pointerEvents="none">
          <Animated.View style={[styles.played, { transform: [{ scaleX: sweep }] }]} />
        </View>
      ) : null}
    </View>
  );
}

/** An answered quiz or Remember card opens as a full line card: every word can be tapped, Breakdown and Replay work. */
function OpenedCardView(props: ReelCardProps & { card: Exclude<FeedCard, LineCard> }) {
  const { card } = props;
  const line = useMemo<LineCard>(() => ({ type: 'line', slug: card.slug, line: card.line, key: card.key }), [card]);
  return <LineCardView {...props} card={line} answer={card.answerPiece} />;
}

/** One card of the feed: a line, a quiz ("Which word did you hear?" / "What does this mean?") or a Remember card. */
export const ReelCard = memo(function ReelCard(props: ReelCardProps) {
  const card = props.card;
  if (card.type === 'line') return <LineCardView {...props} card={card} />;
  // A machine translation is never shown on a quiz or Remember card (docs/songs.md 14), even once it is open.
  const shown = props.machine && props.translation ? { ...props, translation: null } : props;
  if (props.opened) return <OpenedCardView {...shown} card={card} />;
  return <QuestionCardView {...shown} card={card} />;
});

const styles = StyleSheet.create({
  column: {
    ...StyleSheet.absoluteFill as object,
  },
  slot: {
    flex: 1,
    alignItems: 'center',
  },
  /** Over the picture, not in the line's column: it comes and goes and no word moves under a finger. */
  cue: {
    position: 'absolute',
    left: Spacing.md,
    right: RAIL_ZONE,
    bottom: Spacing.md,
    alignItems: 'flex-start',
  },
  body: {
    paddingLeft: Spacing.md,
    paddingRight: RAIL_ZONE,
  },
  caption: {
    paddingTop: Spacing.md,
    paddingLeft: Spacing.md,
    paddingRight: RAIL_ZONE,
  },
  /** How far into the line the song is, along the bottom edge. */
  track: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    height: 2,
    borderRadius: 1,
    overflow: 'hidden',
    backgroundColor: Scrim.hairline,
  },
  played: {
    flex: 1,
    transformOrigin: 'left',
    backgroundColor: R.indigo,
  },
  toneVoice: {
    color: R.textSecondary,
  },
  toneNew: {
    color: R.amberText,
  },
  toneSaved: {
    color: R.sageText,
  },
  translation: {
    marginTop: Spacing.sm,
    ...TextStyles.body,
    color: TRANSLATION_TEXT,
    ...TEXT_SHADOW,
  },
  machineMark: {
    color: R.amberText,
  },
  /** The word a quiz asked, or the new word to meet, with its meaning: over the line's English. */
  answer: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  answerText: {
    flexShrink: 1,
    ...TextStyles.body,
    color: R.text,
    ...TEXT_SHADOW,
  },
  answerWord: {
    fontFamily: Fonts.kanjiBold,
    fontSize: Type.lg,
  },
});
