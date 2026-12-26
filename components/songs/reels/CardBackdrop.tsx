import { Play } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';

import { clipPosterUrl, isTall, type ShownClip } from '@/utils/footage';
import { coverFrame, posterFrame, posterLargeUrl, posterUrl, titleGradient, type Rect } from '@/utils/reelsView';

import { Gradient, type GradientStop } from './Gradient';
import { R, Scrim, SHADE, SHADE_AT_WORDS } from './palette';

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

/** The video's thumbnail (`pictureId`) over the player until the clip really plays: in the video's place, over the same blur as behind it. */
function Poster({ song, pictureId, width, height, band, revealed, reduceMotion }: { song: CardSong; pictureId: string | null; width: number; height: number; band: Rect; revealed: boolean; reduceMotion: boolean }) {
  const opacity = useCoverFade(revealed, reduceMotion);
  const small = posterFrame(band);
  const large = coverFrame(band);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none" testID={revealed ? 'cover-gone' : 'cover'}>
      <BlurredPicture song={song} pictureId={song.coverId ?? song.videoId} width={width} height={height} />
      {pictureId ? (
        <View style={[styles.band, { left: band.x, top: band.y, width: band.width, height: band.height }]}>
          <Image source={{ uri: posterUrl(pictureId) }} style={[styles.picture, { left: small.x, top: small.y, width: small.width, height: small.height }]} accessibilityIgnoresInvertColors />
          <Image source={{ uri: posterLargeUrl(pictureId) }} style={[styles.picture, { left: large.x, top: large.y, width: large.width, height: large.height }]} accessibilityIgnoresInvertColors />
        </View>
      ) : null}
    </Animated.View>
  );
}

/** A fancam's own first picture, where the clip plays, until it does. */
function ClipPoster({ id, frame, revealed, reduceMotion }: { id: string; frame: Rect; revealed: boolean; reduceMotion: boolean }) {
  const opacity = useCoverFade(revealed, reduceMotion);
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
  /** What plays in place of the song's own picture (a fancam, or a video the learner put on it); null: none. */
  clip?: ShownClip | null;
  width: number;
  height: number;
  /** Where the clip (`clipFrame`) or the song's video (`videoBand`) shows on this card. */
  band: Rect;
  revealed: boolean;
  reduceMotion: boolean;
  /** Where the card's words are; `head` marks a quiz, with its question at the top. */
  words?: Words;
  /** How far the words have moved up (the word panel is open): the dark under them goes with them. */
  shadeLift?: Animated.AnimatedInterpolation<number>;
  onPress: () => void;
}

/** Where a clip's printed title has ended, as a share of its own height (measured on every titled one): solid down to here. */
const TITLE_END = { true: 0.11, tall: 0.14 };

/** Where the words of a card are, as shares of its height: the shade is laid to them. */
export interface Words {
  /** The top of the line and the rail beside it, or of the choices. */
  foot: number;
  /** The end of a quiz's question at the top; absent on a line card. */
  head?: number;
}

const stop = (offset: number, opacity: number): GradientStop => ({ offset, color: SHADE, opacity });

/** Before the words are measured. */
const FOOT_GUESS = 0.6;

/** Clear over the picture, then dense enough where the words begin (`SHADE_AT_WORDS`) and nearly solid at the bottom. */
function footStops(words: Words): GradientStop[] {
  const foot = Math.min(0.78, Math.max(words.head === undefined ? 0.3 : words.head + 0.16, words.foot));
  return [stop(foot - 0.14, 0), stop(foot, SHADE_AT_WORDS), stop(foot + (1 - foot) * 0.45, 0.84), stop(1, 0.94)];
}

/**
 * Over a full-height clip: the same fade under the words, and solid by where the clip ends (`end`, a share of the height)
 * on a tall screen; a printed title is covered from the top.
 */
function clipShade(words: Words, end: number, titled: ShownClip['titled'] = undefined): GradientStop[] {
  const black = titled ? TITLE_END[titled === 'tall' ? 'tall' : 'true'] * end : 0;
  const head =
    words.head !== undefined
      ? [stop(0, titled ? 1 : 0.72), ...(titled ? [stop(black, 1)] : []), stop(words.head, SHADE_AT_WORDS), stop(words.head + 0.08, 0)]
      : titled
        ? [stop(0, 1), stop(black, 1), stop(black + 0.07, 0)]
        : [stop(0, 0.55), stop(0.14, 0)];
  const floor = head[head.length - 1].offset;
  const clipEnd = end < 1 ? [stop(end - 0.015, 0.94), stop(end, 1), stop(1, 1)] : [stop(1, 0.94)];
  const top = end < 1 ? end - 0.03 : 0.97;
  const foot = footStops(words)
    .slice(0, 3)
    .map((s) => ({ ...s, offset: Math.max(floor, Math.min(top, s.offset)) }));
  return [...head, ...foot, ...clipEnd];
}

/** Over the song's own picture: the foot under the words, and the top under Back and the gear, or under the question. */
function pictureShade(words: Words): GradientStop[] {
  const head = words.head !== undefined ? [stop(0, 0.74), stop(words.head, SHADE_AT_WORDS), stop(words.head + 0.09, 0)] : [stop(0, 0.55), stop(0.14, 0)];
  return [...head, ...footStops(words)];
}

/** What every card has behind its words: the picture, the dark that carries the words, and the tap-to-pause surface. */
export function Backdrop({ song, clip, width, height, band, revealed, reduceMotion, words = { foot: FOOT_GUESS }, shadeLift, onPress }: BackdropProps) {
  return (
    <>
      {clip && !clip.file && isTall(clip) ? (
        <ClipPoster id={clip.id} frame={band} revealed={revealed} reduceMotion={reduceMotion} />
      ) : clip ? (
        <Poster song={song} pictureId={clip.file ? null : clip.id} width={width} height={height} band={band} revealed={revealed} reduceMotion={reduceMotion} />
      ) : song.still ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="cover">
          <BlurredPicture song={song} pictureId={song.coverId} width={width} height={height} />
        </View>
      ) : (
        <Poster song={song} pictureId={song.videoId} width={width} height={height} band={band} revealed={revealed} reduceMotion={reduceMotion} />
      )}
      <Animated.View style={[StyleSheet.absoluteFill, shadeLift ? { transform: [{ translateY: shadeLift }] } : null]} pointerEvents="none">
        <Gradient
          id={`shade-${words.head === undefined ? 'foot' : 'both'}-${song.slug}${clip ? `-${clip.id}` : ''}`}
          stops={clip && isTall(clip) ? clipShade(words, band.height / height, clip.titled) : pictureShade(words)}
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
