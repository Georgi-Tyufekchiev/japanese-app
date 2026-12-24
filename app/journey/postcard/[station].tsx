import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { PRINT_SOURCES, PRINTS } from '@/assets/prints';
import { ActionBar } from '@/components/ActionBar';
import { FilledButton } from '@/components/FilledButton';
import { GiftIcon, giftHeight } from '@/components/journey/Gifts';
import { Hanko } from '@/components/journey/Hanko';
import { GIFT_RUBY, giftStory, stationRuby } from '@/components/journey/ruby';
import { ListRow } from '@/components/ListRow';
import { FadeIn } from '@/components/Motion';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { LoadingView } from '@/components/StateView';
import { Fonts, imageOutline, MaxScale, Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getJourney, getKanjiSummaries, getWritingBox, markPostcardSeen, type JourneyData } from '@/services/db';
import { refreshWidgets } from '@/services/widget';
import { leitnerName, type KanjiSummary, type LeitnerStatus } from '@/types/kanji';
import { giftAt } from '@/utils/gifts';
import { catState, legsWalked } from '@/utils/journey';
import { legOf, ROADS, roadById, type Road } from '@/utils/roads';

const MAX_CARD_WIDTH = 640;

/** Where a station sits on its road, in words. */
function stationPlace(road: Road, index: number): string {
  const last = road.stations.length - 1;
  if (index === 0) return `Where the ${road.english} starts`;
  if (index === last) return `The end of the ${road.english}`;
  return `Station ${index} of the ${last - 1} on the ${road.english}`;
}

/** The road and station a postcard's route names (the Tōkaidō when the road is missing or unknown). */
function postcardStation(roadParam: string | undefined, stationParam: string | undefined) {
  const road = ROADS.find((r) => r.id === roadParam) ?? roadById('tokaido');
  const index = Math.max(0, Math.min(road.stations.length - 1, Number(stationParam) || 0));
  return { road, index, station: road.stations[index] };
}

/**
 * A postcard Tama brought home (docs/journey.md): Hiroshige's print of the station, whole and edge to edge; the
 * station's name with its reading and its hanko; what the print shows; a kanji from the trip with the learner's
 * writing box for it; the souvenir if the station sent one; and the print's credit.
 */
export default function PostcardScreen() {
  const {
    station: param,
    road: roadParam,
    from,
  } = useLocalSearchParams<{ station: string; road?: string; from?: string }>();
  const { road, index, station } = postcardStation(roadParam, param);
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const [journey, setJourney] = useState<JourneyData | null>(null);
  const [kanji, setKanji] = useState<KanjiSummary | null>(null);
  const [box, setBox] = useState<LeitnerStatus>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getJourney(), getKanjiSummaries([postcardStation(roadParam, param).station.kanji])])
        .then(async ([data, [summary]]) => {
          const writingBox = summary ? await getWritingBox(summary.id) : null;
          if (!active) return;
          setJourney(data);
          setKanji(summary ?? null);
          setBox(writingBox);
          // Opening the newest postcard is Tama's welcome done: Tama naps again, here and on the widgets.
          const { road, index } = postcardStation(roadParam, param);
          const leg = legOf(road.id, index);
          if (leg === legsWalked(data.journey.studyDaysBefore)) {
            void markPostcardSeen(leg).then((changed) => (changed ? refreshWidgets() : undefined));
          }
        })
        .catch((e: unknown) => Alert.alert('Could not load the postcard', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
    }, [roadParam, param]),
  );

  if (!journey) {
    return (
      <>
        <Stack.Screen options={{ title: '' }} />
        <LoadingView />
      </>
    );
  }

  if (legOf(road.id, index) > legsWalked(journey.journey.studyDaysBefore)) {
    return (
      <View style={[styles.locked, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: '' }} />
        <RubyNote
          text={`Tama hasn’t been to ${stationRuby(station)} (${station.romaji}) yet.`}
          style={[styles.lockedText, { color: colors.textSecondary }]}
        />
      </View>
    );
  }

  const state = catState(journey.journey);
  const fresh = state.kind === 'back' && state.place.road.id === road.id && state.place.station.index === index;
  const gift = giftAt(road.id, index);
  const printWidth = Math.min(width, MAX_CARD_WIDTH);
  const image = Image.resolveAssetSource(PRINTS[road.id][index]);
  const printHeight = image?.width && image.height ? (printWidth * image.height) / image.width : printWidth / 1.5;
  const source = PRINT_SOURCES[road.id][index];

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView contentContainerStyle={styles.content}>
        {fresh ? (
          <FadeIn style={styles.text}>
            <Text style={[styles.detail, { color: colors.textSecondary }]}>(=^･ω･^=)ノ</Text>
            <Text style={[styles.hero, { color: colors.text }]}>ただいま！</Text>
            <RubyNote
              text={`Tama is back from ${stationRuby(station)} with a postcard${gift ? ' and a gift' : ''} for you.`}
              style={[styles.detail, { color: colors.textSecondary }]}
            />
          </FadeIn>
        ) : null}

        <FadeIn delay={fresh ? 120 : 0} style={styles.print}>
          <Image
            source={PRINTS[road.id][index]}
            style={[{ width: printWidth, height: printHeight }, imageOutline(isDark)]}
            accessibilityLabel={`Hiroshige’s print of ${station.romaji}: ${station.note}`}
          />
        </FadeIn>

        <View style={styles.text}>
          <View style={styles.stationRow}>
            <View style={styles.flex}>
              <RubyText
                segments={[{ text: station.name, reading: station.reading }]}
                fontSize={Type.display}
                maxFontSizeMultiplier={MaxScale.display}
                style={styles.station}
              />
              <Text style={[styles.detail, { color: colors.textSecondary }]}>
                {station.romaji} · {stationPlace(road, index)}
              </Text>
            </View>
            <Hanko name={station.name} size={64} />
          </View>
          <Text style={[styles.body, { color: colors.text }]}>{station.note}</Text>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>
            <Text style={styles.printTitle}>{station.printTitle}</Text> · {station.printTitleEnglish}
          </Text>

          <View>
            <ListRow
              title={`Kanji from the trip: ${station.kanji}`}
              leading={<Text style={[styles.kanji, { color: colors.text }]}>{station.kanji}</Text>}
              titleNode={
                <>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    {kanji ? kanji.meanings.slice(0, 3).join(', ') : 'Kanji from the trip'}
                  </Text>
                  <Text style={[styles.detail, { color: colors.textSecondary }]}>
                    Kanji from the trip · Writing: {leitnerName(box)}
                  </Text>
                </>
              }
              accessibilityLabel={`Kanji from the trip: ${station.kanji}. Writing: ${leitnerName(box)}. Open it`}
              onPress={() => router.push(routes.kanji.page(station.kanji))}
              last={!gift}
            />
            {gift ? (
              <View style={styles.giftRow}>
                <GiftIcon gift={gift.gift} height={giftHeight(gift.gift, 64, 56)} />
                <View style={styles.flex}>
                  <Text style={[styles.detail, { color: colors.textSecondary }]}>A gift from {station.romaji}</Text>
                  <RubyNote text={GIFT_RUBY[gift.gift]} style={[styles.giftName, { color: colors.text }]} />
                  <RubyNote
                    text={`${gift.english}. ${giftStory(gift)} Now ${gift.where}.`}
                    style={[styles.detail, { color: colors.textSecondary }]}
                  />
                </View>
              </View>
            ) : null}
          </View>

          <Text style={[styles.credit, { color: colors.textSecondary }]}>
            {road.series}. {source?.source}, {source?.licence}.
          </Text>
        </View>
      </ScrollView>
      {/* Opened from Today, the postcard is the way into the journey; from the journey or the collection, Back already
          leads there. */}
      {from === 'today' ? (
        <ActionBar>
          <FilledButton label="See Tama’s journey" onPress={() => router.replace('/journey')} chevron />
        </ActionBar>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  locked: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  lockedText: {
    ...TextStyles.body,
    justifyContent: 'center',
    textAlign: 'center',
  },
  content: {
    paddingTop: Spacing.sm,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  text: {
    width: '100%',
    maxWidth: MAX_CARD_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
  },
  print: {
    alignSelf: 'center',
  },
  hero: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
    lineHeight: 40,
  },
  stationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    // Room for the seal's tilt at the page's edge.
    paddingRight: Spacing.xs,
  },
  station: {
    justifyContent: 'flex-start',
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  body: {
    ...TextStyles.body,
  },
  detail: {
    ...TextStyles.rowDetail,
  },
  printTitle: {
    fontFamily: Fonts.kanji,
  },
  rowTitle: {
    ...TextStyles.rowTitle,
  },
  kanji: {
    fontFamily: Fonts.kanji,
    fontSize: Type.display,
    lineHeight: 52,
    width: 64,
    textAlign: 'center',
  },
  giftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.ms,
    paddingVertical: Spacing.ms,
  },
  giftName: {
    ...TextStyles.jpRow,
  },
  credit: {
    ...TextStyles.meta,
    paddingTop: Spacing.sm,
  },
});
