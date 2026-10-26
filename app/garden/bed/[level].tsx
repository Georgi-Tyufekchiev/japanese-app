import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { shelfColumns } from '@/components/garden/GardenShelf';
import { Pot } from '@/components/garden/Plant';
import { Fonts, gardenColors, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getGarden } from '@/services/db';
import { bedLabel, bedsFrom, seasonFor, type BedKey, type Plant, type Season } from '@/utils/garden';

const MAX_POT_WIDTH = 84;

function parseBed(level: string | undefined): BedKey {
  return level === '1' || level === '2' || level === '3' || level === '4' || level === '5' ? (Number(level) as BedKey) : 'other';
}

/** Every pot in one bed, on shelf planks: thirsty ones first, then the most grown; tap one for its kanji. */
export default function BedScreen() {
  const { level } = useLocalSearchParams<{ level: string }>();
  const key = parseBed(level);
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const palette = gardenColors(isDark);
  const { width } = useWindowDimensions();
  const [plants, setPlants] = useState<Plant[] | null>(null);
  const [season, setSeason] = useState<Season>('spring');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getGarden()
        .then((garden) => {
          if (!active) return;
          const bed = bedsFrom(garden.plants).find((b) => b.key === key);
          const order = (p: Plant) => (p.thirsty ? 0 : 1);
          setPlants([...(bed?.plants ?? [])].sort((a, b) => order(a) - order(b) || b.box - a.box || a.kanjiId - b.kanjiId));
          setSeason(seasonFor(garden.today));
        })
        .catch((e: unknown) => Alert.alert('Could not load the bed', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
    }, [key]),
  );

  const openKanji = useCallback(
    (plant: Plant) => router.push({ pathname: '/kanji/[literal]', params: { literal: plant.literal } }, { withAnchor: true }),
    [router],
  );

  const title = `${bedLabel(key)} bed`;
  if (!plants) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title }} />
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  const shelfWidth = width - 2 * Spacing.md;
  const columns = shelfColumns(shelfWidth);
  const slot = shelfWidth / columns;
  const potWidth = Math.min(slot - 4, MAX_POT_WIDTH);
  const rows: Plant[][] = [];
  for (let i = 0; i < plants.length; i += columns) rows.push(plants.slice(i, i + columns));

  return (
    <>
      <Stack.Screen options={{ title }} />
      <FlatList
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
        data={rows}
        keyExtractor={(row) => String(row[0].kanjiId)}
        ListHeaderComponent={
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            {plants.length} {plants.length === 1 ? 'plant' : 'plants'}. Each grows with its writing box: 芽 → 苗 → 蕾 → 花 → 樹.
            Tap a pot to open its kanji.
          </Text>
        }
        renderItem={({ item: row }) => (
          <View>
            <View style={styles.row}>
              {row.map((plant) => (
                <View key={plant.kanjiId} style={[styles.slot, { width: slot }]}>
                  <Pot plant={plant} season={season} width={potWidth} onPress={openKanji} />
                </View>
              ))}
            </View>
            <View style={[styles.plank, { backgroundColor: palette.shelf, borderBottomColor: palette.shelfEdge }]} />
          </View>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.md,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  slot: {
    alignItems: 'center',
  },
  plank: {
    height: 10,
    borderBottomWidth: 3,
    borderRadius: Radius.sm / 4,
    marginTop: -3,
  },
});
