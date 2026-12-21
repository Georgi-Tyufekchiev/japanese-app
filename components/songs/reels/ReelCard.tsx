import { Check } from 'lucide-react-native';
import { memo, useMemo } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, View, type AccessibilityActionEvent } from 'react-native';

import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import type { FeedCard, Knowledge, LineCard } from '@/utils/reelsFeed';
import { resultTag, type CardUi } from '@/utils/reelsQuiz';
import { lineStatus, songTitleOnly, statusParts } from '@/utils/reelsView';

import { Backdrop, type CardSong } from './CardBackdrop';
import { LyricLine, type WordTap } from './LyricLine';
import { Pips } from './Pips';
import { QuestionCardView } from './QuizCards';
import { R, RAIL_ZONE, TEXT_SHADOW, TRANSLATION_TEXT, Tint } from './palette';

export type { CardSong };

/** Where a line's translation came from: the credit under it in Explain, a link when the page is known. */
export interface TranslationCredit {
  label: string;
  url: string | null;
}

export interface ReelCardProps {
  card: FeedCard;
  song: CardSong;
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  /** The card that is showing (the one the sweep and the play mark belong to). */
  current: boolean;
  /** The video is playing behind this card: its cover (gradient and poster) fades away. */
  revealed: boolean;
  /** The learner paused the video: a play mark shows. */
  paused: boolean;
  knowledge: Knowledge;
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

function LineCardView(props: ReelCardProps & { card: LineCard; tag?: 'right' | 'again' | null }) {
  const { card, song, width, height, bottomInset, current, revealed, paused, knowledge, furigana, explain, fontSize, sweep, reduceMotion, tag, pips, pulse, translation, credit, machine, lesson } = props;
  const status = lineStatus(card.line, knowledge, lesson);
  const parts = statusParts(status);
  const name = `${song.artist ? `${song.artist} · ` : ''}${songTitleOnly(song.artist, song.title)}`;
  const spoken = `${card.line.text}. ${translation ? `${machine ? 'Machine translation: ' : ''}${translation}. ` : ''}${name}. ${parts.map((p) => p.text).join(', ')}`;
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
      <Backdrop song={song} width={width} height={height} revealed={revealed} reduceMotion={reduceMotion} shade="foot" paused={current && paused} onPress={props.onBackgroundPress} />
      <View style={[styles.foot, { paddingBottom: bottomInset + Spacing.md + 2 }]} pointerEvents="box-none">
        <View style={styles.body} pointerEvents="box-none">
          {explain ? translationView : null}
          <LyricLine
            pieces={card.line.pieces}
            text={card.line.text}
            knowledge={knowledge}
            furigana={furigana}
            explain={explain}
            fontSize={fontSize}
            sweep={current ? sweep : null}
            onWordPress={props.onWordPress}
          />
          {explain ? null : translationView}
          {tag ? (
            <View style={styles.result}>
              <ResultTag tag={tag} />
              {pips !== null ? <Pips count={pips} pulse={pulse} reduceMotion={reduceMotion} inline /> : null}
            </View>
          ) : null}
        </View>
        <View
          accessible
          accessibilityLabel={spoken}
          accessibilityActions={[
            { name: 'next', label: 'Next line' },
            { name: 'previous', label: 'Previous line' },
            { name: 'saveAll', label: 'Save all new words' },
            { name: 'explain', label: 'Explain word by word' },
          ]}
          onAccessibilityAction={onAction}
        >
          <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {name}
          </Text>
          <Text style={styles.sub} maxFontSizeMultiplier={1.3}>
            {parts.map((part, n) => (
              <Text key={part.tone} style={part.tone === 'new' || part.tone === 'ending' ? styles.toneNew : styles.toneSaved}>
                {n > 0 ? ' · ' : ''}
                {part.text}
              </Text>
            ))}
          </Text>
        </View>
      </View>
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
  foot: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingLeft: Spacing.md,
    paddingRight: RAIL_ZONE - 4,
  },
  body: {
    marginBottom: Spacing.sm + 6,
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
  toneNew: {
    color: R.amberText,
  },
  toneSaved: {
    color: R.sageText,
  },
  translation: {
    marginTop: Spacing.sm,
    alignItems: 'center',
    gap: 2,
  },
  translationAbove: {
    marginTop: 0,
    marginBottom: Spacing.sm,
  },
  translationText: {
    textAlign: 'center',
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
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  tag: {
    minHeight: 28,
    paddingHorizontal: Spacing.sm + 2,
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
