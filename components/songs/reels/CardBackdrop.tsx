import { Play } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';

import { clipFrame, clipPosterUrl, type FootageClip } from '@/utils/footage';
import { coverFrame, posterFrame, posterLargeUrl, posterUrl, titleGradient, type Rect } from '@/utils/reelsView';

import { Gradient, type GradientStop } from './Gradient';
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

/** 1 while the picture covers the player, fading to 0 once the video plays. */
function useCoverFade(revealed: boolean, reduceMotion: boolean): Animated.Value {
  const [opacity] = useState(() => new Animated.Value(revealed ? 0 : 1));
  useEffect(() => {
    // It covers at once: a fade would show YouTube's button for a moment.
    const animation = Animated.timing(opacity, { toValue: revealed ? 0 : 1, duration: reduceMotion || !revealed ? 0 : 300, easing: Easing.out(Easing.quad), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [revealed, reduceMotion, opacity]);
  return opacity;
}

/** The video's thumbnail over the player until the clip really plays: in the video's place, over the same blur as behind it. */
function Poster({ song, width, height, band, revealed, reduceMotion }: { song: CardSong; width: number; height: number; band: Rect; revealed: boolean; reduceMotion: boolean }) {
  const opacity = useCoverFade(revealed, reduceMotion);
  const small = posterFrame(band);
  const large = coverFrame(band);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none" testID={revealed ? 'cover-gone' : 'cover'}>
      <BlurredPicture song={song} pictureId={song.videoId} width={width} height={height} />
      {song.videoId ? (
        <View style={[styles.band, { left: band.x, top: band.y, width: band.width, height: band.height }]}>
          <Image source={{ uri: posterUrl(song.videoId) }} style={[styles.picture, { left: small.x, top: small.y, width: small.width, height: small.height }]} accessibilityIgnoresInvertColors />
          <Image source={{ uri: posterLargeUrl(song.videoId) }} style={[styles.picture, { left: large.x, top: large.y, width: large.width, height: large.height }]} accessibilityIgnoresInvertColors />
        </View>
      ) : null}
    </Animated.View>
  );
}

/** A fancam's own first picture, where the clip plays, until it does. */
function ClipPoster({ id, width, height, revealed, reduceMotion }: { id: string; width: number; height: number; revealed: boolean; reduceMotion: boolean }) {
  const opacity = useCoverFade(revealed, reduceMotion);
  const frame = clipFrame({ width, height });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity, backgroundColor: R.background }]} pointerEvents="none" testID={revealed ? 'cover-gone' : 'cover'}>
      <Image source={{ uri: clipPosterUrl(id) }} style={[styles.picture, { left: frame.x, top: frame.y, width: frame.width, height: frame.height }]} accessibilityIgnoresInvertColors />
    </Animated.View>
  );
}

/** Behind an album cover or a video: the same picture, blurred and darkened, so it stands out and white text reads. */
export function BlurredPicture({ song, pictureId, width, height }: { song: CardSong; pictureId: string | null; width: number; height: number }) {
  const frame = posterFrame({ width, height });
  return (
    <View style={[StyleSheet.absoluteFill, styles.still]} pointerEvents="none">
      <SongGradient song={song} id="still" />
      {pictureId ? (
        <Image
          source={{ uri: posterUrl(pictureId) }}
          blurRadius={28}
          style={[styles.picture, { left: frame.x, top: frame.y, width: frame.width, height: frame.height }]}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: Scrim.still }]} />
    </View>
  );
}

/** The learner paused this card: in the middle of its picture (`at`), or of what it is drawn in. */
export function PlayMark({ at }: { at?: Rect }) {
  return (
    <View style={at ? [styles.markAt, { left: at.x, top: at.y, width: at.width, height: at.height }] : styles.mark} pointerEvents="none">
      <Play size={56} color={R.text} fill={R.text} />
    </View>
  );
}

interface BackdropProps {
  song: CardSong;
  /** The fancam that plays in place of the song's own picture ; null: none. */
  clip?: FootageClip | null;
  width: number;
  height: number;
  /** Where the song's video shows on this card (`videoBand`). */
  band: Rect;
  revealed: boolean;
  reduceMotion: boolean;
  /** 'foot': dark only under the words at the bottom (a line); 'both': under the question at the top and the choices at the bottom (a quiz). */
  shade: 'foot' | 'both';
  /** How far the words have moved up (the word panel is open): the dark under them goes with them. */
  shadeLift?: Animated.AnimatedInterpolation<number>;
  onPress: () => void;
}

/** Where a clip's printed title has ended, as a share of its own height (measured on every titled one): black down to here. */
const TITLE_END = { true: 0.11, tall: 0.14 };

/** Over a full-height clip: dark under the status bar (black there over a printed title), and black by where the clip ends (`end`, a share of the height) on a tall screen. */
function clipShade(shade: 'foot' | 'both', end: number, titled: FootageClip['titled'] = undefined): GradientStop[] {
  const at = (offset: number, opacity: number): GradientStop => ({ offset, color: '#000000', opacity });
  const quiz = shade === 'both';
  const black = titled ? TITLE_END[titled === 'tall' ? 'tall' : 'true'] * end : 0;
  const head = titled ? [at(0, 1), at(black, 1), ...(quiz ? [at(0.24, 0.5), at(0.38, 0)] : [at(black + 0.07, 0)])] : quiz ? [at(0, 0.66), at(0.24, 0.5), at(0.38, 0)] : [at(0, 0.45), at(0.13, 0)];
  const foot = quiz ? [at(0.56, 0), at(0.68, 0.5)] : [at(0.5, 0), at(0.66, 0.55)];
  return [...head, ...foot, ...(end < 1 ? [at(end - 0.015, 0.94), at(end, 1), at(1, 1)] : [at(1, 0.9)])];
}

/** What every card has behind its words: the picture, the dark that carries the words, and the tap-to-pause surface. */
export function Backdrop({ song, clip, width, height, band, revealed, reduceMotion, shade, shadeLift, onPress }: BackdropProps) {
  return (
    <>
      {clip ? (
        <ClipPoster id={clip.id} width={width} height={height} revealed={revealed} reduceMotion={reduceMotion} />
      ) : song.still ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="cover">
          <BlurredPicture song={song} pictureId={song.coverId} width={width} height={height} />
        </View>
      ) : (
        <Poster song={song} width={width} height={height} band={band} revealed={revealed} reduceMotion={reduceMotion} />
      )}
      <Animated.View style={[StyleSheet.absoluteFill, shadeLift ? { transform: [{ translateY: shadeLift }] } : null]} pointerEvents="none">
        <Gradient
          id={`shade-${shade}-${song.slug}${clip ? `-${clip.id}` : ''}`}
          stops={
            clip
              ? clipShade(shade, band.height / height, clip.titled)
              : shade === 'foot'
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
  band: {
    position: 'absolute',
    overflow: 'hidden',
  },
  markAt: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.85,
  },
  mark: {
    ...StyleSheet.absoluteFill as object,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.85,
  },
});
