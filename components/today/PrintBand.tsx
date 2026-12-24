import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { PRINTS } from '@/assets/prints';
import { PRESSED_OPACITY } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { JourneyData } from '@/services/db';
import { legsWalked } from '@/utils/journey';
import { placeAt, type RoadId } from '@/utils/roads';

const BAND_HEIGHT = 132;
/** A touch over the band's width, so the paper margin of the print doesn't show at the screen's sides. */
const OVERSIZE = 1.06;
/** The prints' height over width, where the platform can't say. */
const PRINT_RATIO = 540 / 800;

/**
 * The height in each print (0 = top, 1 = bottom) that the band is centred on: a little above the middle, where the
 * subject mostly is. Listed are the prints whose mountain stands higher than that, or whose people stand lower.
 */
const FOCUS = 0.5;
const PRINT_FOCUS: Record<RoadId, Partial<Record<number, number>>> = {
  // Higher: 藤沢, 小田原, 箱根, 原 (Fuji breaks out of the frame), 府中, 金谷, 舞阪, 京都. Lower: 日本橋, 蒲原.
  tokaido: { 0: 0.57, 6: 0.42, 9: 0.42, 10: 0.32, 13: 0.1, 15: 0.62, 19: 0.42, 24: 0.4, 30: 0.4, 54: 0.42 },
};
/** Under this focus the print is shown from its very top edge; otherwise the margin above the picture stays out. */
const FROM_TOP = 0.15;
const TOP_MARGIN = 0.03;

/** Where the whole print sits in a band `width` wide: its size, and how far it is moved left and up. */
export function bandCrop(width: number, ratio: number, focus: number) {
  const printWidth = width * OVERSIZE;
  const height = Math.max(BAND_HEIGHT, printWidth * ratio);
  const lowest = height - BAND_HEIGHT;
  const highest = focus < FROM_TOP ? 0 : Math.min(lowest, height * TOP_MARGIN);
  const up = Math.min(lowest, Math.max(highest, focus * height - BAND_HEIGHT / 2));
  return { width: Math.max(printWidth, height / ratio), height, left: -(Math.max(printWidth, height / ratio) - width) / 2, top: -up };
}

/**
 * Today's one picture (docs/journey.md): Hiroshige's print of the station Tama last reached, edge to edge. Before the
 * first leg that is 日本橋, home. Only walked legs count, so it never shows a station not yet earned. A tap opens that
 * postcard (the journey itself before the first one). The band keeps its height while the journey loads. The print
 * keeps its shape and the band looks at its upper middle (`bandCrop`), so a peak is not cut off.
 */
export function PrintBand({ journey }: { journey: JourneyData | null }) {
  const router = useRouter();
  const { colors } = useTheme();
  const window = useWindowDimensions();
  // The band's own width (an iPad's sidebar takes some of the window's); the window's until it is measured.
  const [measured, setMeasured] = useState(0);
  if (!journey) return <View style={[styles.band, { backgroundColor: colors.surface }]} />;
  const { road, station, leg } = placeAt(legsWalked(journey.journey.studyDaysBefore));
  const source = PRINTS[road.id][station.index];
  const asset = Image.resolveAssetSource?.(source);
  const ratio = asset?.width && asset.height ? asset.height / asset.width : PRINT_RATIO;
  const crop = bandCrop(measured || window.width, ratio, PRINT_FOCUS[road.id][station.index] ?? FOCUS);
  return (
    <Pressable
      onPress={() =>
        leg === 0
          ? router.push('/journey')
          : router.push({
              pathname: '/journey/postcard/[station]',
              // `from: today` gives the postcard a way on into the journey.
              params: { station: String(station.index), road: road.id, from: 'today' },
            })
      }
      onLayout={(event) => setMeasured(event.nativeEvent.layout.width)}
      accessibilityRole="imagebutton"
      accessibilityLabel={`${station.printTitleEnglish}, by Hiroshige`}
      accessibilityHint={leg === 0 ? "Opens Tama's journey" : 'Opens the postcard'}
      style={({ pressed }) => [styles.band, { backgroundColor: colors.surface, opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Image source={source} resizeMode="cover" style={[styles.image, crop]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  band: {
    height: BAND_HEIGHT,
    overflow: 'hidden',
  },
  image: {
    position: 'absolute',
  },
});
