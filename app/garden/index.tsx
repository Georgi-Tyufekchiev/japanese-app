import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { GardenShelf, shelfColumns, shelfPotCount } from '@/components/garden/GardenShelf';
import { TreeCard } from '@/components/garden/Grove';
import { tamaPose } from '@/components/garden/Tama';
import { FadeIn } from '@/components/Motion';
import { startStudy } from '@/components/TodayCard';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getGarden, type GardenData } from '@/services/db';
import {
  bedLabel,
  bedsFrom,
  defaultBed,
  giftsFor,
  nextGift,
  SEASON_LABEL,
  seasonFor,
  grovePlants,
  shelfSample,
  type BedKey,
  type Plant,
} from '@/utils/garden';
import { tamaNote } from '@/utils/encouragement';
import { catState, legsWalked, tamaStatus } from '@/utils/journey';
import { placeAt, roadById } from '@/utils/roads';

/** From this window width (an iPad in landscape) the tree stands beside the shelf. */
const SIDE_BY_SIDE_WIDTH = 900;

/** The garden (docs/garden.md): a shelf of kanji pots, Tama's basket, the gifts from the road, the road to Kyoto. */
export default function GardenScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [garden, setGarden] = useState<GardenData | null>(null);
  const [picked, setPicked] = useState<BedKey | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getGarden()
        .then((data) => {
          if (active) setGarden(data);
        })
        .catch((e: unknown) => Alert.alert('Could not load the garden', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
    }, []),
  );

  const openKanji = useCallback(
    (plant: Plant) => router.push({ pathname: '/kanji/[literal]', params: { literal: plant.literal } }, { withAnchor: true }),
    [router],
  );

  if (!garden) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  const beds = bedsFrom(garden.plants);
  const bedKey = picked !== null && beds.some((b) => b.key === picked) ? picked : defaultBed(beds);
  const bed = beds.find((b) => b.key === bedKey);
  const season = seasonFor(garden.today);
  const reached = legsWalked(garden.journey.studyDaysBefore);
  // The road Tama is on (or last walked), for the progress bar.
  const here = placeAt(reached);
  const roadLegs = here.road.stations.length - 1;
  const gifts = giftsFor(reached);
  const state = catState(garden.journey);
  const status = tamaStatus(state, garden.journey.leftToday);
  const next = nextGift(reached);
  const contentWidth = width - 2 * Spacing.md;
  // A wide screen (an iPad in landscape) puts the tree beside the shelf.
  const sideBySide = width >= SIDE_BY_SIDE_WIDTH;
  const shelfWidth = sideBySide ? Math.round((contentWidth - Spacing.md) * 0.6) : contentWidth;
  const potCount = shelfPotCount(gifts, shelfColumns(shelfWidth));
  const shelf = bed ? shelfSample(bed.plants, potCount) : [];
  const note = tamaNote(state.kind, garden.today);
  const water = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    startStudy(router, garden.plan);
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={styles.topRow}>
        <View style={styles.chips}>
          {beds.length > 1
            ? beds.map((b) => {
                const active = b.key === bedKey;
                return (
                  <Pressable
                    key={b.key}
                    onPress={() => setPicked(b.key)}
                    style={[
                      styles.chip,
                      { borderColor: active ? colors.indigo : colors.border, backgroundColor: active ? colors.indigoSoft : 'transparent' },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${bedLabel(b.key)} bed, ${b.plants.length} plants`}
                  >
                    <Text style={[styles.chipText, { color: active ? colors.indigo : colors.textSecondary }]}>{bedLabel(b.key)}</Text>
                  </Pressable>
                );
              })
            : null}
        </View>
        <Text style={[styles.season, { color: colors.amber, backgroundColor: colors.amberSoft }]}>{SEASON_LABEL[season]}</Text>
      </View>

      <View style={styles.summary}>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: colors.text }]}>
            {bed ? `${bedLabel(bed.key)} bed · ${bed.plants.length} ${bed.plants.length === 1 ? 'plant' : 'plants'}` : 'Your garden'}
          </Text>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>
            {!bed
              ? 'Start a kanji and it sprouts here, in its own pot.'
              : bed.thirsty > 0
                ? `${bed.thirsty} thirsty · your writing reviews water them`
                : 'All watered (=^･ω･^=)'}
          </Text>
        </View>
        {garden.journey.leftToday > 0 ? <FilledButton label="Water" size="small" onPress={water} /> : null}
      </View>

      <View style={sideBySide ? styles.sideBySide : styles.stacked}>
        <View style={[styles.stacked, { width: shelfWidth }]}>
          <FadeIn>
            <GardenShelf
              plants={shelf}
              season={season}
              gifts={gifts}
              pose={tamaPose(state)}
              width={shelfWidth}
              onPressPlant={openKanji}
            />
          </FadeIn>

          {bed && bed.plants.length > shelf.length ? (
            <Pressable
              onPress={() => router.push({ pathname: '/garden/bed/[level]', params: { level: String(bed.key) } })}
              style={({ pressed }) => [styles.allLink, { opacity: pressed ? 0.6 : 1 }]}
              accessibilityRole="button"
            >
              <Text style={[styles.link, { color: colors.indigo }]}>All {bed.plants.length} plants ›</Text>
            </Pressable>
          ) : null}
        </View>

        <FadeIn delay={60} style={sideBySide ? styles.flex : undefined}>
          <TreeCard kanjiIds={grovePlants(garden.plants).map((p) => p.kanjiId)} season={season} gifts={gifts} />
        </FadeIn>
      </View>

      <FadeIn delay={80}>
        <Card>
          <Text style={[styles.body, { color: colors.text }]}>
            <Text style={styles.bold}>{status.title}. </Text>
            <Text style={{ color: colors.textSecondary }}>{status.detail}</Text>
          </Text>
          <Text style={[styles.small, { color: colors.textSecondary }]}>
            {note.ja} {note.en}
          </Text>
          <View style={styles.road}>
            <View style={styles.roadLabels}>
              <Text style={[styles.roadEnd, { color: colors.textSecondary }]}>{here.road.stations[0].name}</Text>
              <Text style={[styles.small, { color: colors.textSecondary }]}>
                {here.road.english} · {Math.min(here.station.index, roadLegs - 1)} / {roadLegs - 1}
                {here.station.index === roadLegs ? ` · ${here.station.name}` : ''}
              </Text>
              <Text style={[styles.roadEnd, { color: colors.textSecondary }]}>{here.road.stations[roadLegs].name}</Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.border }]}>
              <View style={[styles.fill, { backgroundColor: colors.vermilion, width: `${(here.station.index / roadLegs) * 100}%` }]} />
            </View>
          </View>
          {next ? (
            <Text style={[styles.small, { color: colors.textSecondary }]}>
              Next gift: at {roadById(next.road).stations[next.station].name} ({roadById(next.road).stations[next.station].romaji}), station{' '}
              {next.station}
            </Text>
          ) : null}
          <View style={styles.links}>
            {state.kind === 'back' ? (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/garden/postcard/[station]',
                    params: { station: String(state.place.station.index), road: state.place.road.id },
                  })
                }
                style={({ pressed }) => [styles.linkButton, { opacity: pressed ? 0.6 : 1 }]}
                accessibilityRole="button"
              >
                <Text style={[styles.link, { color: colors.indigo }]}>See the postcard ›</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => router.push('/garden/gifts')}
              style={({ pressed }) => [styles.linkButton, { opacity: pressed ? 0.6 : 1 }]}
              accessibilityRole="button"
            >
              <Text style={[styles.link, { color: colors.indigo }]}>Postcards &amp; gifts ›</Text>
            </Pressable>
          </View>
        </Card>
      </FadeIn>
    </ScrollView>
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
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  chips: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
  },
  chipText: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  season: {
    fontFamily: Fonts.ui,
    fontSize: 13,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    overflow: 'hidden',
  },
  stacked: {
    gap: Spacing.md,
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: Spacing.md,
  },
  linkButton: {
    minHeight: 36,
    justifyContent: 'center',
  },
  sideBySide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.latin,
    fontSize: 17,
    fontWeight: '700',
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
  allLink: {
    alignSelf: 'center',
    minHeight: 32,
    justifyContent: 'center',
    marginTop: -Spacing.sm,
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: 15,
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    lineHeight: 21,
  },
  bold: {
    fontWeight: '700',
  },
  small: {
    fontFamily: Fonts.latin,
    fontSize: 13,
  },
  road: {
    gap: Spacing.xs,
  },
  roadLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  roadEnd: {
    fontFamily: Fonts.kanji,
    fontSize: 13,
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: {
    height: 4,
  },
});
