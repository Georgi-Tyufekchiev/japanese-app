import { Check } from 'lucide-react-native';
import { memo, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Linking, Pressable, StyleSheet, Text, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';

import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { clipFrame, type FootageClip } from '@/utils/footage';
import type { FeedCard, Knowledge, LineCard } from '@/utils/reelsFeed';
import { resultTag, type CardUi } from '@/utils/reelsQuiz';
import { cardGrammar, lineGrammar } from '@/utils/reelsGrammar';
import { lineStatus, songTitleOnly, statusParts, videoBand } from '@/utils/reelsView';

import { Backdrop, PlayMark, type CardSong } from './CardBackdrop';
import { GrammarChips } from './GrammarChips';
import { LyricLine, type WordTap } from './LyricLine';
import { Pips } from './Pips';
import { QuestionCardView } from './QuizCards';
import { HEADER_HEIGHT, R, RAIL_HEIGHT, RAIL_ZONE, Scrim, TEXT_SHADOW, TRANSLATION_TEXT, Tint } from './palette';
import { SHARED } from './shared';
import { MIN_SLEEVE, Sleeve } from './Sleeve';

export type { CardSong };

/** Where a line's translation came from: the credit under it in Explain, a link when the page is known. */
export interface TranslationCredit {
  label: string;
  url: string | null;
}

export interface ReelCardProps {
  card: FeedCard;
  song: CardSong;
  /** The fancam behind this card (Fancam reels); null: the song's own picture. */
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
  /** The learner's lesson: grammar past it in a word's ending is "new". */
  lesson: number | null;
  furigana: boolean;
  explain: boolean;
  fontSize: number;
  /** The karaoke sweep of the current card; null: no sweep. */
  sweep: Animated.Value | null;
  reduceMotion: boolean;
  onWordPress: (tap: WordTap) => void;
  onBackgroundPress: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSaveAll: () => void;
  onExplain: () => void;
  onBreakdown: () => void;
  /** Opens a grammar pattern's sheet. */
  onGrammar: (id: string) => void;
  /** What the learner did on this card (the picks of a quiz or Remember card). */
  ui: CardUi;
  /** The question's word, when it is saved: its pips; null when it is not saved. */
  pips: number | null;
  /** The pips of this card's word just filled: they pulse. */
  pulse: boolean;
  onChoose: (index: number) => void;
  /** The line's translation; null: none, or switched off. A question not answered yet never gets one. */
  translation: string | null;
  /** The translation is Apple's on-device one: an amber ✦ before it, and never on a quiz or Remember card, even opened. */
  machine?: boolean;
  /** The credit shown with the translation (in Explain); null: not shown. */
  credit: TranslationCredit | null;
}

/** What an opened quiz or Remember card says about the answer: a sage tick (right first time) or amber "Again soon". */
function ResultTag({ tag }: { tag: 'right' | 'again' }) {
  const right = tag === 'right';
  return (
    <View style={[styles.tag, right ? styles.tagRight : styles.tagAgain]} accessible accessibilityLabel={right ? 'Right' : 'Again soon'}>
      {right ? (
        <Check size={IconSize.sm} color={R.sageText} strokeWidth={2} />
      ) : (
        <Text style={[styles.tagText, { color: R.amberText }]} maxFontSizeMultiplier={1.3}>
          Again soon
        </Text>
      )}
    </View>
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

function LineCardView(props: ReelCardProps & { card: LineCard; tag?: 'right' | 'again' | null }) {
  const { card, song, clip, width, height, topInset, bottomInset, voice, picked, panelHeight, current, revealed, paused, knowledge, furigana, explain, fontSize, sweep, reduceMotion, tag, pips, pulse, translation, credit, machine, lesson } = props;
  const status = lineStatus(card.line, knowledge, lesson);
  const parts = statusParts(status);
  const name = `${song.artist ? `${song.artist} · ` : ''}${songTitleOnly(song.artist, song.title)}`;
  const spoken = `${card.line.text}. ${translation ? `${machine ? 'Machine translation: ' : ''}${translation}. ` : ''}${name}. ${parts.map((p) => p.text).join(', ')}`;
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
  const points = useMemo(() => cardGrammar(lineGrammar(card.line.pieces, lesson)), [card.line.pieces, lesson]);
  const lift = useLift(panelHeight > 0, reduceMotion);
  // The words stop just over the panel, and never go up under the top row.
  const up = Math.max(0, Math.min(panelHeight - captionHeight - bottomInset, bodyTop - topInset - HEADER_HEIGHT));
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
      case 'explain':
        return props.onExplain();
      case 'breakdown':
        return props.onBreakdown();
    }
  };
  // In Explain the translation sits above the word glosses; otherwise under the line.
  const translationView = translation ? (
    <View style={[styles.translation, explain && styles.translationAbove]} pointerEvents="box-none">
      <Text style={styles.translationText} maxFontSizeMultiplier={1.3}>
        {machine ? <Text style={styles.machineMark}>✦ </Text> : null}
        {translation}
      </Text>
      {credit ? (
        <Pressable
          onPress={() => {
            if (credit.url) void Linking.openURL(credit.url).catch(() => undefined);
          }}
          disabled={!credit.url}
          hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
          accessibilityRole={credit.url ? 'link' : 'text'}
        >
          <Text style={styles.credit} maxFontSizeMultiplier={1.3}>
            {credit.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  ) : null;
  // Clipped: the poster overhangs the card (it lines up with the oversized video), and unclipped it drew over the
  // neighbouring cards (the next card's letterbox covered the bottom third of this one). QuizCards does the same.
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <Backdrop song={song} clip={clip} width={width} height={height} band={band} revealed={revealed} reduceMotion={reduceMotion} shade="foot" shadeLift={rise} onPress={props.onBackgroundPress} />
      {mark && !cover ? <PlayMark at={band} /> : null}
      <View style={[styles.column, { paddingTop: topInset + HEADER_HEIGHT, paddingBottom: bottomInset + Spacing.md }]} pointerEvents="box-none">
        <View style={styles.slot} onLayout={onSlot} pointerEvents="none">
          {cover ? (
            <Animated.View style={{ transformOrigin: 'top', transform: [{ scale: shrink }] }}>
              <Sleeve song={song} side={side} />
              {mark ? <PlayMark /> : null}
            </Animated.View>
          ) : null}
        </View>
        <Animated.View style={[styles.body, { transform: [{ translateY: rise }] }]} onLayout={onBody} pointerEvents="box-none">
          {explain ? translationView : null}
          <LyricLine
            pieces={card.line.pieces}
            parts={card.line.parts}
            text={card.line.text}
            knowledge={knowledge}
            furigana={furigana}
            explain={explain}
            fontSize={fontSize}
            sweep={current ? sweep : null}
            picked={picked}
            onWordPress={props.onWordPress}
          />
          {explain ? null : translationView}
          {tag ? (
            <View style={styles.result}>
              <ResultTag tag={tag} />
              {pips !== null ? <Pips count={pips} pulse={pulse} reduceMotion={reduceMotion} inline /> : null}
            </View>
          ) : null}
          {card.line.pieces.length > 0 ? <GrammarChips points={points} onBreakdown={props.onBreakdown} onGrammar={props.onGrammar} /> : null}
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
            { name: 'explain', label: 'Explain word by word' },
            { name: 'breakdown', label: 'Breakdown' },
          ]}
          onAccessibilityAction={onAction}
        >
          <Text style={SHARED.captionName} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {name}
          </Text>
          <Text style={SHARED.captionSub} maxFontSizeMultiplier={1.3}>
            {parts.map((part, n) => (
              <Text key={part.tone} style={part.tone === 'new' || part.tone === 'ending' ? styles.toneNew : styles.toneSaved}>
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

/** An answered quiz or Remember card opens as a full line card: every word can be tapped, Explain and Replay work. */
function OpenedCardView(props: ReelCardProps & { card: Exclude<FeedCard, LineCard> }) {
  const { card } = props;
  const line = useMemo<LineCard>(() => ({ type: 'line', slug: card.slug, line: card.line, key: card.key }), [card]);
  return <LineCardView {...props} card={line} tag={resultTag(props.ui)} />;
}

/** One card of the feed: a line, a quiz ("Which word did you hear?" / "What does this mean?") or a Remember card. */
export const ReelCard = memo(function ReelCard(props: ReelCardProps) {
  const card = props.card;
  if (card.type === 'line') return <LineCardView {...props} card={card} />;
  // A machine translation is never shown on a quiz or Remember card (docs/songs.md 14), even once it is open.
  const shown = props.machine && props.translation ? { ...props, translation: null, credit: null } : props;
  if (props.ui.open) return <OpenedCardView {...shown} card={card} />;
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
    backgroundColor: R.text,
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
    alignItems: 'flex-start',
    gap: 2,
  },
  translationAbove: {
    marginTop: 0,
    marginBottom: Spacing.sm,
  },
  translationText: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
    color: TRANSLATION_TEXT,
    ...TEXT_SHADOW,
  },
  machineMark: {
    color: R.amberText,
  },
  credit: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
    ...TEXT_SHADOW,
  },
  result: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  tag: {
    minHeight: 28,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  tagRight: {
    borderColor: R.sageText,
    backgroundColor: Tint.sage,
  },
  tagAgain: {
    borderColor: R.amberText,
    backgroundColor: Tint.amber,
  },
  tagText: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.sm,
  },
});
