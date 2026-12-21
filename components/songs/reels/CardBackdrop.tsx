import { Play } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import { posterFrame, posterUrl, songTitleOnly, titleGradient } from '@/utils/reelsView';

import { Gradient } from './Gradient';
import { R, Scrim } from './palette';

/** What a card needs to know about its song. */
export interface CardSong {
  slug: string;
  artist: string;
  title: string;
  videoId: string | null;
}

/** The video's thumbnail (or, for a song without a video, its gradient and its faint title) that the video replaces. */
function Cover({ song, width, height, revealed, reduceMotion }: { song: CardSong; width: number; height: number; revealed: boolean; reduceMotion: boolean }) {
  const [opacity] = useState(() => new Animated.Value(revealed ? 0 : 1));
  useEffect(() => {
    // It covers at once: a fade would show YouTube's button for a moment.
    const animation = Animated.timing(opacity, { toValue: revealed ? 0 : 1, duration: reduceMotion || !revealed ? 0 : 300, easing: Easing.out(Easing.quad), useNativeDriver: true });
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

interface BackdropProps {
  song: CardSong;
  width: number;
  height: number;
  revealed: boolean;
  reduceMotion: boolean;
  /** 'foot': dark at the bottom (a line); 'both': dark at the top and the bottom (a quiz: the line sits high). */
  shade: 'foot' | 'both';
  /** Show the play mark (the learner paused this card). */
  paused: boolean;
  onPress: () => void;
}

/** What every card has behind its words: the cover, one dim, the shade, the tap-to-pause surface and the play mark. */
export function Backdrop({ song, width, height, revealed, reduceMotion, shade, paused, onPress }: BackdropProps) {
  return (
    <>
      <Cover song={song} width={width} height={height} revealed={revealed} reduceMotion={reduceMotion} />
      {/* One dim over the thumbnail and the video alike, and the dark that carries the words. */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: Scrim.dim }]} pointerEvents="none" />
      <Gradient
        id={`shade-${shade}-${song.slug}`}
        stops={
          shade === 'foot'
            ? [
                { offset: 0, color: '#000000', opacity: 0 },
                // the lyric itself starts about here
                { offset: 0.42, color: '#000000', opacity: 0 },
                { offset: 0.6, color: '#000000', opacity: 0.45 },
                { offset: 0.8, color: '#000000', opacity: 0.7 },
                { offset: 1, color: '#000000', opacity: 0.86 },
              ]
            : [
                { offset: 0, color: '#000000', opacity: 0.62 },
                { offset: 0.34, color: '#000000', opacity: 0.4 },
                { offset: 0.56, color: '#000000', opacity: 0.12 },
                { offset: 0.66, color: '#000000', opacity: 0.4 },
                { offset: 1, color: '#000000', opacity: 0.88 },
              ]
        }
      />
      <Pressable style={StyleSheet.absoluteFill} onPress={onPress} accessibilityElementsHidden importantForAccessibility="no" />
      {paused ? (
        <View style={styles.pauseMark} pointerEvents="none">
          <Play size={72} color={R.text} fill={R.text} />
        </View>
      ) : null}
    </>
  );
}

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
});
