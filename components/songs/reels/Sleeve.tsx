import { Image, StyleSheet, Text, View } from 'react-native';

import { Fonts, imageOutline, Radius, Spacing } from '@/constants/theme';
import { coverSquare, posterLargeUrl, posterUrl, songTitleOnly, type Rect } from '@/utils/reelsView';

import { SongGradient, type CardSong } from './CardBackdrop';
import { R } from './palette';

/** Under this a cover is not worth its place: a long line with every gloss takes the room. */
export const MIN_SLEEVE = 96;

const at = (r: Rect) => ({ position: 'absolute' as const, left: r.x, top: r.y, width: r.width, height: r.height });

/** The album cover as a square picture; a song whose cover is not known gets one made of its title and its colours. */
export function Sleeve({ song, side }: { song: CardSong; side: number }) {
  const frames = coverSquare(side);
  return (
    <View style={[styles.sleeve, { width: side, height: side }]} testID="sleeve" pointerEvents="none">
      <SongGradient song={song} id="sleeve" />
      {song.coverId ? (
        <>
          <Image source={{ uri: posterUrl(song.coverId) }} style={at(frames.small)} accessibilityIgnoresInvertColors />
          <Image source={{ uri: posterLargeUrl(song.coverId) }} style={at(frames.large)} accessibilityIgnoresInvertColors />
        </>
      ) : (
        <Text
          style={[styles.title, { fontSize: Math.round(side * 0.13), lineHeight: Math.round(side * 0.17) }]}
          numberOfLines={4}
          maxFontSizeMultiplier={1}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          {songTitleOnly(song.artist, song.title)}
        </Text>
      )}
      <View style={[StyleSheet.absoluteFill, styles.outline]} />
    </View>
  );
}

const styles = StyleSheet.create({
  sleeve: {
    overflow: 'hidden',
    borderRadius: Radius.lg,
    justifyContent: 'flex-end',
  },
  outline: {
    borderRadius: Radius.lg,
    ...imageOutline(true),
  },
  title: {
    padding: Spacing.md,
    fontFamily: Fonts.kanjiBold,
    // Over the artwork: stays light.
    color: R.text,
  },
});
