import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { potLayout, PotRow, toPotRows } from '@/components/garden/PotRow';
import { Yard } from '@/components/garden/Yard';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getGarden } from '@/services/db';
import {
  bedLabel,
  bedsFrom,
  giftsFor,
  GROVE_FOREST,
  GROVE_WOOD,
  groveKanji,
  grovePlants,
  seasonFor,
  type BedKey,
  type Gift,
  type Plant,
  type Season,
} from '@/utils/garden';
import { legsWalked } from '@/utils/journey';

const COLLAPSED_ROWS = 2;

type Block =
  | { kind: 'header'; bed: BedKey; count: number }
  | { kind: 'row'; key: string; plants: Plant[] }
  | { kind: 'more'; bed: BedKey; hidden: number };

/** The grove (docs/garden.md 3.6): the kanji tree, one leaf per mastered kanji, and those kanji by JLPT level. */
export default function GroveScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [trees, setTrees] = useState<Plant[] | null>(null);
  const [season, setSeason] = useState<Season>('spring');
  const [gifts, setGifts] = useState<Gift[]>([]);
  const [expanded, setExpanded] = useState<Set<BedKey>>(new Set());

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getGarden()
        .then((garden) => {
          if (!active) return;
          setTrees(grovePlants(garden.plants));
          setSeason(seasonFor(garden.today));
          setGifts(giftsFor(legsWalked(garden.journey.studyDaysBefore)));
        })
        .catch((e: unknown) => Alert.alert('Could not load the grove', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
    }, []),
  );

  const openKanji = useCallback(
    (plant: Plant) => router.push({ pathname: '/kanji/[literal]', params: { literal: plant.literal } }, { withAnchor: true }),
    [router],
  );

  if (!trees) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  const layout = potLayout(width - 2 * Spacing.md);
  const blocks: Block[] = [];
  for (const bed of bedsFrom(trees)) {
    const rows = toPotRows(bed.plants, layout.columns);
    const shown = expanded.has(bed.key) ? rows : rows.slice(0, COLLAPSED_ROWS);
    blocks.push({ kind: 'header', bed: bed.key, count: bed.plants.length });
    shown.forEach((row) => blocks.push({ kind: 'row', key: `${bed.key}-${row[0].kanjiId}`, plants: row }));
    const hidden = bed.plants.length - shown.reduce((n, row) => n + row.length, 0);
    if (hidden > 0) blocks.push({ kind: 'more', bed: bed.key, hidden });
  }
  const kanji = groveKanji(trees.length) ?? '木';
  const next =
    trees.length < GROVE_WOOD
      ? `It becomes a wood, 林, at ${GROVE_WOOD}.`
      : trees.length < GROVE_FOREST
        ? `It becomes a forest, 森, at ${GROVE_FOREST}.`
        : 'A whole forest.';

  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      data={blocks}
      keyExtractor={(block) => (block.kind === 'row' ? block.key : `${block.kind}-${block.bed}`)}
      ListHeaderComponent={
        <View style={styles.top}>
          <View style={styles.tree}>
            <Yard kanjiIds={trees.map((t) => t.kanjiId)} season={season} gifts={gifts} width={Math.min(width - 2 * Spacing.md, 720)} />
          </View>
          <View style={styles.header}>
            <Text style={[styles.kanji, { color: colors.text }]}>{kanji}</Text>
            <View style={styles.flex}>
              <Text style={[styles.title, { color: colors.text }]}>{trees.length} mastered kanji</Text>
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                Every kanji you master leaves the shelf and becomes a leaf on your tree, always in the same place. {next} When
                one comes due it goes back to the shelf for its water.
              </Text>
            </View>
          </View>
        </View>
      }
      renderItem={({ item: block }) => {
        if (block.kind === 'header') {
          return (
            <Text style={[styles.groupTitle, { color: colors.text }]}>
              {bedLabel(block.bed)} · {block.count}
            </Text>
          );
        }
        if (block.kind === 'row') {
          return <PotRow plants={block.plants} season={season} slot={layout.slot} potWidth={layout.potWidth} onPress={openKanji} />;
        }
        return (
          <Pressable onPress={() => setExpanded((prev) => new Set(prev).add(block.bed))} style={styles.more} accessibilityRole="button">
            <Text style={[styles.link, { color: colors.indigo }]}>Show {block.hidden} more</Text>
          </Pressable>
        );
      }}
    />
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
    gap: Spacing.sm,
  },
  top: {
    gap: Spacing.sm,
  },
  tree: {
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  kanji: {
    fontFamily: Fonts.kanji,
    fontSize: 56,
  },
  flex: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontFamily: Fonts.latin,
    fontSize: 17,
    fontWeight: '700',
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
  groupTitle: {
    fontFamily: Fonts.ui,
    fontSize: 15,
    marginTop: Spacing.sm,
  },
  more: {
    alignSelf: 'center',
    minHeight: 36,
    justifyContent: 'center',
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: 15,
  },
});
