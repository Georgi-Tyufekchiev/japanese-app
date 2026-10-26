import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { potLayout, PotRow, toPotRows } from '@/components/garden/PotRow';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getGarden } from '@/services/db';
import {
  bedLabel,
  bedsFrom,
  GROWN_STAGES,
  isGraduated,
  seasonFor,
  STAGE_KANJI,
  stageGroups,
  type Bed,
  type BedKey,
  type Plant,
  type Season,
  type StageGroupKey,
} from '@/utils/garden';

/** Rows shown per group before "Show all". */
const COLLAPSED_ROWS = 2;

const GROUP_TITLE: Record<StageGroupKey, string> = {
  thirsty: 'Thirsty',
  sprout: '芽 Sprouts',
  young: '苗 Young plants',
  bud: '蕾 Buds',
  flower: '花 Flowers',
  tree: '樹 Bonsai',
};

type Block =
  | { kind: 'header'; key: StageGroupKey; count: number }
  | { kind: 'row'; key: string; plants: Plant[] }
  | { kind: 'more'; key: StageGroupKey; hidden: number }
  | { kind: 'grove'; count: number };

function parseBed(level: string | undefined): BedKey {
  return level === '1' || level === '2' || level === '3' || level === '4' || level === '5' ? (Number(level) as BedKey) : 'other';
}

/**
 * One bed's page (docs/garden.md 3.2): its plants grouped, thirsty first, then sprout to flower, each group showing
 * its first rows; mastered kanji are counted in the grove. Stays readable at hundreds of kanji.
 */
export default function BedScreen() {
  const { level } = useLocalSearchParams<{ level: string }>();
  const key = parseBed(level);
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [bed, setBed] = useState<Bed | null | undefined>(undefined);
  const [season, setSeason] = useState<Season>('spring');
  const [expanded, setExpanded] = useState<Set<StageGroupKey>>(new Set());

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getGarden()
        .then((garden) => {
          if (!active) return;
          setBed(bedsFrom(garden.plants).find((b) => b.key === key) ?? null);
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
  if (bed === undefined) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title }} />
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  const plants = bed?.plants ?? [];
  const graduated = plants.filter(isGraduated).length;
  const layout = potLayout(width - 2 * Spacing.md);
  const blocks: Block[] = [];
  for (const group of stageGroups(plants)) {
    const rows = toPotRows(group.plants, layout.columns);
    const shown = expanded.has(group.key) ? rows : rows.slice(0, COLLAPSED_ROWS);
    blocks.push({ kind: 'header', key: group.key, count: group.plants.length });
    shown.forEach((row) => blocks.push({ kind: 'row', key: `${group.key}-${row[0].kanjiId}`, plants: row }));
    const hidden = group.plants.length - shown.reduce((n, row) => n + row.length, 0);
    if (hidden > 0) blocks.push({ kind: 'more', key: group.key, hidden });
  }
  if (graduated > 0) blocks.push({ kind: 'grove', count: graduated });

  const showAll = (group: StageGroupKey) => setExpanded((prev) => new Set(prev).add(group));

  return (
    <>
      <Stack.Screen options={{ title }} />
      <FlatList
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
        data={blocks}
        keyExtractor={(block) => (block.kind === 'row' ? block.key : `${block.kind}-${'key' in block ? block.key : ''}`)}
        ListHeaderComponent={
          bed ? (
            <View style={styles.header}>
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                {plants.length} {plants.length === 1 ? 'plant' : 'plants'}, each growing with its writing box. Tap a pot to open
                its kanji.
              </Text>
              <Text style={[styles.counts, { color: colors.text }]}>
                {GROWN_STAGES.map((stage) => `${STAGE_KANJI[stage]} ${bed.counts[stage]}`).join('   ')}
              </Text>
            </View>
          ) : (
            <Text style={[styles.hint, { color: colors.textSecondary }]}>No plants in this bed yet.</Text>
          )
        }
        renderItem={({ item: block }) => {
          if (block.kind === 'header') {
            return (
              <Text style={[styles.groupTitle, { color: block.key === 'thirsty' ? colors.indigo : colors.text }]}>
                {GROUP_TITLE[block.key]} · {block.count}
              </Text>
            );
          }
          if (block.kind === 'row') {
            return <PotRow plants={block.plants} season={season} slot={layout.slot} potWidth={layout.potWidth} onPress={openKanji} />;
          }
          if (block.kind === 'more') {
            return (
              <Pressable onPress={() => showAll(block.key)} style={styles.more} accessibilityRole="button">
                <Text style={[styles.link, { color: colors.indigo }]}>Show {block.hidden} more</Text>
              </Pressable>
            );
          }
          return (
            <Pressable onPress={() => router.push('/garden/grove')} style={styles.more} accessibilityRole="button">
              <Text style={[styles.link, { color: colors.indigo }]}>
                {block.count} mastered {block.count === 1 ? 'kanji grows' : 'kanji grow'} in the grove ›
              </Text>
            </Pressable>
          );
        }}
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
    gap: Spacing.sm,
  },
  header: {
    gap: Spacing.sm,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
  counts: {
    fontFamily: Fonts.kanji,
    fontSize: 16,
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
