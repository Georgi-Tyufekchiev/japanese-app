import { Play } from 'lucide-react-native';
import { memo, useEffect, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View, type AccessibilityActionEvent } from 'react-native';

import { Fonts, Spacing, Type } from '@/constants/theme';
import type { FeedCard, Knowledge } from '@/utils/reelsFeed';
import { lineStatus, posterFrame, posterUrl, songTitleOnly, statusParts, titleGradient } from '@/utils/reelsView';

import { Gradient } from './Gradient';
import { LyricLine, type WordTap } from './LyricLine';
import { R, RAIL_ZONE, Scrim, TEXT_SHADOW } from './palette';

/** What a card needs to know about its song. */
export interface CardSong {
  slug: string;
  artist: string;
  title: string;
  videoId: string | null;
}

export interface ReelCardProps {
  card: FeedCard;
  song: CardSong;
  width: number;
  height: number;
  bottomInset: number;
  /** The card that is showing (the one the sweep and the play mark belong to). */
  current: boolean;
  /** The video is playing behind this card: its cover (gradient and poster) fades away. */
  revealed: boolean;
  /** The learner paused the video: a play mark shows. */
  paused: boolean;
  knowledge: Knowledge;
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
}

/** The video's thumbnail (or, for a song without a video, its gradient and its faint title) that the video replaces. */
function Cover({ song, width, height, revealed, reduceMotion }: { song: CardSong; width: number; height: number; revealed: boolean; reduceMotion: boolean }) {
  const [opacity] = useState(() => new Animated.Value(revealed ? 0 : 1));
  useEffect(() => {
    const animation = Animated.timing(opacity, { toValue: revealed ? 0 : 1, duration: reduceMotion ? 0 : 300, easing: Easing.out(Easing.quad), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [revealed, reduceMotion, opacity]);
  const [a, b, c] = titleGradient(`${song.artist} ${song.title}`);
  const poster = song.videoId ? posterFrame({ width, height }) : null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none" testID={revealed ? 'cover-gone' : 'cover'}>
      <Gradient
        id={`cover-${song.slug}`}
        from={[0, 0]}
        to={[1, 1]}
        stops={[
          { offset: 0, color: a },
          { offset: 0.5, color: b },
          { offset: 1, color: c },
        ]}
      />
      {poster && song.videoId ? (
        <Image
          source={{ uri: posterUrl(song.videoId) }}
          style={{ position: 'absolute', left: poster.x, top: poster.y, width: poster.width, height: poster.height }}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text style={[styles.backTitle, { fontSize: Math.round(height * 0.09) }]} numberOfLines={4} accessibilityElementsHidden importantForAccessibility="no">
          {songTitleOnly(song.artist, song.title)}
        </Text>
      )}
    </Animated.View>
  );
}

function LineCardView(props: ReelCardProps & { card: Extract<FeedCard, { type: 'line' }> }) {
  const { card, song, width, height, bottomInset, current, revealed, paused, knowledge, furigana, explain, fontSize, sweep, reduceMotion } = props;
  const status = lineStatus(card.line, knowledge);
  const parts = statusParts(status);
  const name = `${song.artist ? `${song.artist} · ` : ''}${songTitleOnly(song.artist, song.title)}`;
  const spoken = `${card.line.text}. ${name}. ${parts.map((p) => p.text).join(', ')}`;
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
  return (
    <View style={{ width, height }}>
      <Cover song={song} width={width} height={height} revealed={revealed} reduceMotion={reduceMotion} />
      {/* One dim over the thumbnail and the video alike, and the dark foot that carries the line. */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: Scrim.dim }]} pointerEvents="none" />
      <Gradient
        id={`shade-${song.slug}`}
        stops={[
          { offset: 0, color: '#000000', opacity: 0 },
          { offset: 0.56, color: '#000000', opacity: 0 },
          { offset: 0.8, color: '#000000', opacity: 0.62 },
          { offset: 1, color: '#000000', opacity: 0.86 },
        ]}
      />
      <Pressable style={StyleSheet.absoluteFill} onPress={props.onBackgroundPress} accessibilityElementsHidden importantForAccessibility="no" />
      {current && paused ? (
        <View style={styles.pauseMark} pointerEvents="none">
          <Play size={72} color={R.text} fill={R.text} />
        </View>
      ) : null}
      <View style={[styles.foot, { paddingBottom: bottomInset + Spacing.md + 2 }]} pointerEvents="box-none">
        <View style={styles.body} pointerEvents="box-none">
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
              <Text key={part.tone} style={part.tone === 'new' ? styles.toneNew : styles.toneSaved}>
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

/**
 * One card of the feed. The switch point for the card types: R5 renders line cards; R6 adds the quiz ("Which word did you
 * hear?" / "What does this mean?") and the Remember card here, as cases of this switch.
 */
export const ReelCard = memo(function ReelCard(props: ReelCardProps) {
  const card = props.card;
  switch (card.type) {
    case 'line':
      return <LineCardView {...props} card={card} />;
    // R6: case 'quiz': return <QuizCardView {...props} card={card} />;
    // R6: case 'remember': return <RememberCardView {...props} card={card} />;
    default:
      return null;
  }
});

const styles = StyleSheet.create({
  backTitle: {
    position: 'absolute',
    left: '8%',
    right: '8%',
    top: '12%',
    fontFamily: Fonts.uiBold,
    color: 'rgba(255,255,255,0.2)',
  },
  pauseMark: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '40%',
    alignItems: 'center',
    opacity: 0.85,
  },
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
});
