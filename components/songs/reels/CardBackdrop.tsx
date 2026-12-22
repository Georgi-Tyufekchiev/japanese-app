import { Play } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';

import { coverFrame, posterFrame, posterLargeUrl, posterUrl, titleGradient } from '@/utils/reelsView';

import { Gradient } from './Gradient';
import { R, Scrim } from './palette';

/** What a card needs to know about its song. */
export interface CardSong {
  slug: string;
  artist: string;
  title: string;
  videoId: string | null;
  /** The video whose thumbnail is the album cover (`songArt`); null: none is known. */
  coverId: string | null;
  /** No moving picture: the card shows the album cover as a picture, over a blur of it. */
  still: boolean;
}

/** The song's own colours (a hue pair from its name), under every picture and in place of a missing one. */
export function SongGradient({ song, id }: { song: CardSong; id: string }) {
  const [a, b, c] = titleGradient(`${song.artist} ${song.title}`);
  return (
    <Gradient
      id={`${id}-${song.slug}`}
      from={[0, 0]}
      to={[1, 1]}
      stops={[
        { offset: 0, color: a },
        { offset: 0.5, color: b },
        { offset: 1, color: c },
      ]}
    />
  );
}

/** The video's thumbnail over the player until the clip really plays. */
function Poster({ song, width, height, revealed, reduceMotion }: { song: CardSong; width: number; height: number; revealed: boolean; reduceMotion: boolean }) {
  const [opacity] = useState(() => new Animated.Value(revealed ? 0 : 1));
  useEffect(() => {
    // It covers at once: a fade would show YouTube's button for a moment.
    const animation = Animated.timing(opacity, { toValue: revealed ? 0 : 1, duration: reduceMotion || !revealed ? 0 : 300, easing: Easing.out(Easing.quad), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [revealed, reduceMotion, opacity]);
  const small = posterFrame({ width, height });
  const large = coverFrame({ width, height });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none" testID={revealed ? 'cover-gone' : 'cover'}>
      <SongGradient song={song} id="poster" />
      {song.videoId ? (
        <>
          <Image source={{ uri: posterUrl(song.videoId) }} style={[styles.picture, { left: small.x, top: small.y, width: small.width, height: small.height }]} accessibilityIgnoresInvertColors />
          <Image source={{ uri: posterLargeUrl(song.videoId) }} style={[styles.picture, { left: large.x, top: large.y, width: large.width, height: large.height }]} accessibilityIgnoresInvertColors />
        </>
      ) : null}
    </Animated.View>
  );
}

/** Behind an album cover: the same picture, blurred and darkened, so the cover stands out and white text reads. */
function StillBackground({ song, width, height }: { song: CardSong; width: number; height: number }) {
  const frame = posterFrame({ width, height });
  return (
    <View style={[StyleSheet.absoluteFill, styles.still]} pointerEvents="none" testID="cover">
      <SongGradient song={song} id="still" />
      {song.coverId ? (
        <Image
          source={{ uri: posterUrl(song.coverId) }}
          blurRadius={28}
          style={[styles.picture, { left: frame.x, top: frame.y, width: frame.width, height: frame.height }]}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: Scrim.still }]} />
    </View>
  );
}

/** The learner paused this card. */
export function PlayMark() {
  return (
    <View style={styles.mark} pointerEvents="none">
      <Play size={72} color={R.text} fill={R.text} />
    </View>
  );
}

interface BackdropProps {
  song: CardSong;
  width: number;
  height: number;
  revealed: boolean;
  reduceMotion: boolean;
  /** 'foot': dark only under the words at the bottom (a line); 'both': under the question at the top and the choices at the bottom (a quiz). */
  shade: 'foot' | 'both';
  /** How far the words have moved up (the word panel is open): the dark under them goes with them. */
  shadeLift?: Animated.AnimatedInterpolation<number>;
  onPress: () => void;
}

/** What every card has behind its words: the picture, the dark that carries the words, and the tap-to-pause surface. */
export function Backdrop({ song, width, height, revealed, reduceMotion, shade, shadeLift, onPress }: BackdropProps) {
  return (
    <>
      {song.still ? (
        <StillBackground song={song} width={width} height={height} />
      ) : (
        <Poster song={song} width={width} height={height} revealed={revealed} reduceMotion={reduceMotion} />
      )}
      <Animated.View style={[StyleSheet.absoluteFill, shadeLift ? { transform: [{ translateY: shadeLift }] } : null]} pointerEvents="none">
        <Gradient
          id={`shade-${shade}-${song.slug}`}
          stops={
            shade === 'foot'
              ? [
                  { offset: 0, color: '#000000', opacity: 0 },
                  // the picture is left alone down to here; the lyric starts a little lower
                  { offset: 0.46, color: '#000000', opacity: 0 },
                  { offset: 0.62, color: '#000000', opacity: 0.48 },
                  { offset: 0.8, color: '#000000', opacity: 0.72 },
                  { offset: 1, color: '#000000', opacity: 0.86 },
                ]
              : [
                  { offset: 0, color: '#000000', opacity: 0.62 },
                  { offset: 0.24, color: '#000000', opacity: 0.5 },
                  // the picture is left alone between the question and the choices
                  { offset: 0.38, color: '#000000', opacity: 0 },
                  { offset: 0.56, color: '#000000', opacity: 0 },
                  { offset: 0.7, color: '#000000', opacity: 0.4 },
                  { offset: 1, color: '#000000', opacity: 0.86 },
                ]
          }
        />
      </Animated.View>
      <Pressable style={StyleSheet.absoluteFill} onPress={onPress} accessibilityElementsHidden importantForAccessibility="no" />
    </>
  );
}

const styles = StyleSheet.create({
  still: {
    overflow: 'hidden',
    backgroundColor: R.background,
  },
  picture: {
    position: 'absolute',
  },
  mark: {
    ...StyleSheet.absoluteFill as object,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.85,
  },
});
