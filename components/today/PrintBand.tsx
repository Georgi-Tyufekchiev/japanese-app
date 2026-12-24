import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { PRINTS } from '@/assets/prints';
import { PRESSED_OPACITY } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { JourneyData } from '@/services/db';
import { legsWalked } from '@/utils/journey';
import { placeAt } from '@/utils/roads';

const BAND_HEIGHT = 132;

/**
 * Today's one picture (docs/journey.md): Hiroshige's print of the station Tama last reached, edge to edge. Before the
 * first leg that is 日本橋, home. Only walked legs count, so it never shows a station not yet earned. A tap opens that
 * postcard (the journey itself before the first one). The band keeps its height while the journey loads.
 */
export function PrintBand({ journey }: { journey: JourneyData | null }) {
  const router = useRouter();
  const { colors } = useTheme();
  if (!journey) return <View style={[styles.band, { backgroundColor: colors.surface }]} />;
  const { road, station, leg } = placeAt(legsWalked(journey.journey.studyDaysBefore));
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
      accessibilityRole="imagebutton"
      accessibilityLabel={`${station.printTitleEnglish}, by Hiroshige`}
      accessibilityHint={leg === 0 ? "Opens Tama's journey" : 'Opens the postcard'}
      style={({ pressed }) => [styles.band, { backgroundColor: colors.surface, opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Image source={PRINTS[road.id][station.index]} resizeMode="cover" style={styles.image} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  band: {
    height: BAND_HEIGHT,
    overflow: 'hidden',
  },
  // A touch over size, so the paper margin of the print doesn't show at the screen's edges.
  image: {
    width: '100%',
    height: BAND_HEIGHT,
    transform: [{ scale: 1.06 }],
  },
});
