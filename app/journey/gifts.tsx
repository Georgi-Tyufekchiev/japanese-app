import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { InfoButton } from '@/components/InfoButton';
import { PostcardTile } from '@/components/journey/PostcardTile';
import { SouvenirGrid } from '@/components/journey/Souvenirs';
import { RubyNote } from '@/components/RubyNote';
import { SegmentedControl } from '@/components/SegmentedControl';
import { LoadingView } from '@/components/StateView';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getJourney } from '@/services/db';
import { GIFTS, giftsFor } from '@/utils/gifts';
import { legsWalked } from '@/utils/journey';
import { legOf, ROADS, TOTAL_LEGS } from '@/utils/roads';

type Tab = 'postcards' | 'gifts';

/** A postcard's narrowest, so an iPad gets more than three across. */
const CARD_MIN = 160;
const MAX_GIFTS_WIDTH = 520;

/** The roads' names with their readings. */
const ROAD_RUBY = { tokaido: '|東海道[とうかいどう]' } as const;

/**
 * Postcards & souvenirs (docs/journey.md): every station's postcard, the reached ones with Hiroshige's print and
 * the rest as an outline with the station's name; and the souvenirs as a gallery, the ones not yet brought home as
 * an outline with only the station. `tab=gifts` opens on the souvenirs.
 */
export default function PostcardsAndGiftsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { tab: param } = useLocalSearchParams<{ tab?: string }>();
  const [reached, setReached] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>(param === 'gifts' ? 'gifts' : 'postcards');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getJourney()
        .then((data) => {
          if (active) setReached(legsWalked(data.journey.studyDaysBefore));
        })
        .catch((e: unknown) => Alert.alert('Could not load', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
    }, []),
  );

  if (reached === null) return <LoadingView />;

  const contentWidth = width - 2 * Spacing.md;
  const columns = Math.max(3, Math.floor(contentWidth / CARD_MIN));
  const cardWidth = Math.floor((contentWidth - (columns - 1) * Spacing.ms) / columns);
  const earned = giftsFor(reached);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <SegmentedControl
        segments={[
          { key: 'postcards', label: `Postcards · ${reached + 1} of ${TOTAL_LEGS + 1}` },
          { key: 'gifts', label: `Souvenirs · ${earned.length} of ${GIFTS.length}` },
        ]}
        selected={tab}
        onSelect={setTab}
        accessibilityLabel="Collection"
      />

      {tab === 'postcards' ? (
        ROADS.filter((road, i) => i === 0 || legOf(road.id, 1) <= reached + 1).map((road, i) => (
          <View key={road.id} style={styles.road}>
            <View style={styles.roadHead}>
              <RubyNote text={`${ROAD_RUBY[road.id]} · ${road.english}`} style={[styles.roadTitle, { color: colors.text }]} />
              {i === 0 ? (
                <InfoButton title="Postcards" text="Every study day Tama walks to the next station and sends home its print." />
              ) : null}
            </View>
            <View style={styles.grid}>
              {/* A road after the first starts where the last one ended: its station 0 is that postcard. */}
              {road.stations.slice(i === 0 ? 0 : 1).map((station) => (
                <PostcardTile
                  key={station.index}
                  road={road}
                  station={station}
                  width={cardWidth}
                  locked={legOf(road.id, station.index) > reached}
                  onPress={() =>
                    router.push({ pathname: '/journey/postcard/[station]', params: { station: String(station.index), road: road.id } })
                  }
                />
              ))}
            </View>
          </View>
        ))
      ) : (
        <View style={styles.road}>
          <View style={styles.help}>
            <InfoButton
              title="Souvenirs"
              text="Some stations send Tama home with their local speciality. Each one waits for the Japanese house, or sits on the Today tab."
            />
          </View>
          <View style={styles.gifts}>
            <SouvenirGrid gifts={GIFTS} earned={earned} legs={reached} width={Math.min(contentWidth, MAX_GIFTS_WIDTH)} />
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  road: {
    gap: Spacing.ms,
  },
  roadHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  roadTitle: {
    ...TextStyles.sectionTitle,
  },
  help: {
    alignItems: 'flex-end',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.ms,
    rowGap: Spacing.md,
  },
  gifts: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MAX_GIFTS_WIDTH,
  },
});
