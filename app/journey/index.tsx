import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { PostcardTile } from '@/components/journey/PostcardTile';
import { stationRuby, withReadings } from '@/components/journey/ruby';
import { SouvenirGrid } from '@/components/journey/Souvenirs';
import { TamaWithYuki } from '@/components/journey/TamaWithYuki';
import { FadeIn } from '@/components/Motion';
import { HeaderAction } from '@/components/navigation/HeaderAction';
import { RubyNote } from '@/components/RubyNote';
import { Section } from '@/components/Section';
import { LoadingView } from '@/components/StateView';
import { openGuide } from '@/components/guide/thread';
import { startStudy } from '@/components/TodayCard';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getJourney, type JourneyData } from '@/services/db';
import { tamaNote } from '@/utils/encouragement';
import { GIFTS, giftAt, giftsFor, nextGift } from '@/utils/gifts';
import { catState, legsWalked, tamaPose, tamaStatus, type CatState } from '@/utils/journey';
import { placeAt, placesReached, roadById } from '@/utils/roads';

const MAX_WIDTH = 520;
/** How many of the newest postcards and souvenirs the page shows. */
const RECENT = 3;

/** The stations the status line names: where Tama was, where Tama is headed. */
function namedStations(state: CatState) {
  if (state.kind === 'ready' || state.kind === 'away') return [state.next.station];
  return state.kind === 'home' ? [state.place.station, placeAt(state.place.leg + 1).station] : [state.place.station];
}

/**
 * Tama's journey (docs/journey.md): Tama in the basket with Yuki beside it, what Tama is up to with the one thing to
 * do about it, the road, then the newest postcards and souvenirs with the way to all of them. Until the Japanese
 * house exists this is where Tama and Yuki live.
 */
export default function JourneyScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const [data, setData] = useState<JourneyData | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getJourney()
        .then((next) => {
          if (active) setData(next);
        })
        .catch((e: unknown) => Alert.alert('Could not load the journey', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
    }, []),
  );

  if (!data) return <LoadingView />;

  const reached = legsWalked(data.journey.studyDaysBefore);
  // The road Tama is on (or last walked), for the progress bar.
  const here = placeAt(reached);
  const roadLegs = here.road.stations.length - 1;
  const first = here.road.stations[0];
  const last = here.road.stations[roadLegs];
  const earned = giftsFor(reached);
  const state = catState(data.journey);
  const status = tamaStatus(state, data.journey.leftToday);
  const backGift = state.kind === 'back' ? giftAt(state.place.road.id, state.place.station.index) : null;
  const next = nextGift(reached);
  const nextStation = next ? roadById(next.road).stations[next.station] : null;
  const note = tamaNote(state.kind, data.today);
  const width = Math.min(windowWidth - 2 * Spacing.md, MAX_WIDTH);
  const cardWidth = Math.floor((width - (RECENT - 1) * Spacing.ms) / RECENT);
  const postcards = placesReached(reached).slice(-RECENT).reverse();
  const souvenirs = GIFTS.filter((g) => earned.includes(g.gift))
    .slice(-RECENT)
    .reverse();
  const studyLeft = data.journey.leftToday > 0;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <FadeIn style={styles.trip}>
        <View style={styles.hero}>
          <TamaWithYuki pose={tamaPose(state)} yuki={earned.includes('yuki')} width={width} />
        </View>
        <View style={styles.status}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            {status.title}
          </Text>
          <Text style={[styles.distance, { color: colors.textSecondary }]}>
            Station {Math.min(here.station.index, roadLegs - 1)} of {roadLegs - 1} · {here.road.english}
            {here.station.index === roadLegs ? ' · walked' : ''}
          </Text>
          <RubyNote
            text={withReadings(status.detail, namedStations(state), backGift)}
            style={[styles.body, { color: colors.text }]}
          />
          <Text style={[styles.distance, { color: colors.textSecondary }]}>
            {note.ja} {note.en}
          </Text>
        </View>
        {state.kind === 'back' ? (
          <FilledButton
            label="See the postcard"
            onPress={() =>
              router.push({
                pathname: '/journey/postcard/[station]',
                params: { station: String(state.place.station.index), road: state.place.road.id },
              })
            }
          />
        ) : null}
        {studyLeft ? (
          <FilledButton
            label="Study today"
            variant={state.kind === 'back' ? 'outline' : 'filled'}
            // Today's one Start: the guided session, else (no lesson, or done) today's study.
            onPress={() => void openGuide(router, data.plan).then((opened) => (opened ? undefined : startStudy(router, data.plan)))}
          />
        ) : null}
      </FadeIn>

      <Section title="The road">
        <View
          accessible
          accessibilityLabel={`${here.road.english}, from ${first.romaji} to ${last.romaji}: ${here.station.index} of ${roadLegs} legs walked`}
        >
          {/* The road walked, in the seal's red. */}
          <View style={[styles.track, { backgroundColor: colors.border }]}>
            <View style={[styles.fill, { backgroundColor: colors.vermilion, width: `${(here.station.index / roadLegs) * 100}%` }]} />
          </View>
          <View style={styles.ends}>
            <RubyNote text={stationRuby(first)} style={[styles.end, { color: colors.text }]} />
            <RubyNote text={stationRuby(last)} style={[styles.end, { color: colors.text }]} />
          </View>
        </View>
        {next && nextStation ? (
          <RubyNote
            text={`Next souvenir at ${stationRuby(nextStation)} (${nextStation.romaji}), station ${next.station}`}
            style={[styles.distance, { color: colors.textSecondary }]}
          />
        ) : null}
      </Section>

      <Section
        title="Postcards"
        action={
          <View style={styles.action}>
            <HeaderAction label="All" accessibilityLabel="All postcards" onPress={() => router.push('/journey/gifts')} />
          </View>
        }
      >
        <View style={styles.postcards}>
          {postcards.map(({ road, station }) => (
            <PostcardTile
              key={station.index}
              road={road}
              station={station}
              width={cardWidth}
              onPress={() =>
                router.push({ pathname: '/journey/postcard/[station]', params: { station: String(station.index), road: road.id } })
              }
            />
          ))}
        </View>
      </Section>

      <Section
        title="Souvenirs"
        action={
          <View style={styles.action}>
            <HeaderAction
              label="All"
              accessibilityLabel="All souvenirs"
              onPress={() => router.push({ pathname: '/journey/gifts', params: { tab: 'gifts' } })}
            />
          </View>
        }
      >
        {souvenirs.length > 0 ? (
          <SouvenirGrid gifts={souvenirs} earned={earned} legs={reached} width={width} />
        ) : (
          <Text style={[styles.distance, { color: colors.textSecondary }]}>No souvenirs yet</Text>
        )}
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
    width: '100%',
    maxWidth: MAX_WIDTH + 2 * Spacing.md,
    alignSelf: 'center',
  },
  trip: {
    gap: Spacing.md,
  },
  hero: {
    alignItems: 'center',
    paddingTop: Spacing.sm,
  },
  status: {
    gap: Spacing.xs,
  },
  title: {
    ...TextStyles.title,
  },
  distance: {
    ...TextStyles.rowDetail,
    fontVariant: ['tabular-nums'],
  },
  body: {
    ...TextStyles.body,
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: {
    height: 4,
  },
  ends: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
  },
  end: {
    ...TextStyles.rowTitle,
    fontFamily: TextStyles.jpRow.fontFamily,
  },
  // The action's 44 pt target overlaps the title row's margins instead of pushing the row apart.
  action: {
    marginVertical: -11,
  },
  postcards: {
    flexDirection: 'row',
    gap: Spacing.ms,
  },
});
