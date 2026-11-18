import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { PRINT_SOURCES, PRINTS } from '@/assets/prints';
import { FilledButton } from '@/components/FilledButton';
import { GiftIcon } from '@/components/journey/Gifts';
import { Hanko } from '@/components/journey/Hanko';
import { FadeIn } from '@/components/Motion';
import { Section } from '@/components/Section';
import { Fonts, imageOutline, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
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
 * A postcard Tama brought home (docs/journey.md): Hiroshige's print of the station with its hanko, what the
 * print shows, a kanji from the trip with the learner's writing box for it, and the gift if the station sent one.
 */
export default function PostcardScreen() {
  const {
    station: param,
    road: roadParam,
    from,
  } = useLocalSearchParams<{ station: string; road?: string; from?: string }>();
  const { road, index, station } = postcardStation(roadParam, param);
  const router = useRouter();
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
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: '' }} />
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  if (legOf(road.id, index) > legsWalked(journey.journey.studyDaysBefore)) {
    return (
      <View style={[styles.center, styles.content, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: '' }} />
        <Text style={[styles.detail, { color: colors.textSecondary, textAlign: 'center' }]}>
          Tama hasn’t been to {station.name} ({station.romaji}) yet. Keep studying and the postcard will come.
        </Text>
      </View>
    );
  }

  const state = catState(journey.journey);
  const fresh = state.kind === 'back' && state.place.road.id === road.id && state.place.station.index === index;
  const gift = giftAt(road.id, index);
  const cardWidth = Math.min(width - 2 * Spacing.md, MAX_CARD_WIDTH);
  const image = Image.resolveAssetSource(PRINTS[road.id][index]);
  const imageWidth = cardWidth - 2 * Spacing.sm;
  const imageHeight = image?.width && image.height ? (imageWidth * image.height) / image.width : imageWidth / 1.5;
  const source = PRINT_SOURCES[road.id][index];

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: '' }} />
      {fresh ? (
        <FadeIn>
          <Text style={[styles.kaomoji, { color: colors.textSecondary }]}>(=^･ω･^=)ノ</Text>
          <Text style={[styles.hero, { color: colors.text }]}>ただいま！</Text>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>
            Tama is back from {station.name} with a postcard{gift ? ' and a gift' : ''} for you.
          </Text>
        </FadeIn>
      ) : null}

      <FadeIn delay={fresh ? 120 : 0} style={styles.postcardWrap}>
        <View style={[styles.postcard, { width: cardWidth, backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Image
            source={PRINTS[road.id][index]}
            style={[{ width: imageWidth, height: imageHeight, borderRadius: 2 }, imageOutline(isDark)]}
            accessibilityLabel={`Hiroshige’s print of ${station.romaji}: ${station.note}`}
          />
        </View>
        <View style={styles.hanko}>
          <Hanko name={station.name} size={64} />
        </View>
      </FadeIn>

      <View style={styles.caption}>
        <Text style={[styles.station, { color: colors.text }]}>
          {station.name} · {station.romaji}
        </Text>
        <Text style={[styles.detail, { color: colors.textSecondary }]}>{stationPlace(road, index)}</Text>
        <Text style={[styles.body, { color: colors.text }]}>
          <Text style={styles.printTitle}>{station.printTitle}</Text> · {station.printTitleEnglish}. {station.note}
        </Text>
      </View>

      <Pressable
        onPress={() => router.push({ pathname: '/kanji/[literal]', params: { literal: station.kanji } }, { withAnchor: true })}
        style={({ pressed }) => [
          styles.kanjiCard,
          { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Kanji from the trip: ${station.kanji}. Open it`}
      >
        <View style={[styles.kanjiBox, { backgroundColor: colors.background }]}>
          <Text style={[styles.kanji, { color: colors.text }]}>{station.kanji}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Kanji from the trip</Text>
          {kanji ? (
            <Text style={[styles.body, { color: colors.text }]} numberOfLines={2}>
              {kanji.meanings.slice(0, 3).join(', ')}
            </Text>
          ) : null}
          <Text style={[styles.detail, { color: colors.textSecondary }]}>
            Writing: {leitnerName(box)}
          </Text>
        </View>
      </Pressable>

      {gift ? (
        <Section>
          <View style={styles.giftRow}>
            <GiftIcon gift={gift.gift} height={52} />
            <View style={styles.flex}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>A gift from {station.romaji}</Text>
              <Text style={[styles.body, { color: colors.text }]}>
                <Text style={styles.printTitle}>{gift.name}</Text> · {gift.english}
              </Text>
              <Text style={[styles.detail, { color: colors.textSecondary }]}>
                {gift.story} Now {gift.where}.
              </Text>
            </View>
          </View>
        </Section>
      ) : null}

      {/* Opened from the Today card, the postcard is the way into the journey; from the journey or the collection,
          Back already leads there. */}
      {from === 'today' ? (
        <FilledButton label="See Tama’s journey" onPress={() => router.replace('/journey')} chevron />
      ) : null}

      <Text style={[styles.credit, { color: colors.textSecondary }]}>
        {road.series}. {source?.source}, {source?.licence}.
      </Text>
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
  kaomoji: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  hero: {
    fontFamily: Fonts.kanjiBold,
    fontSize: Type.xxl,
  },
  postcardWrap: {
    alignSelf: 'center',
    marginBottom: Spacing.md,
  },
  postcard: {
    padding: Spacing.sm,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    transform: [{ rotate: '-1.2deg' }],
  },
  hanko: {
    position: 'absolute',
    right: -8,
    bottom: -24,
  },
  caption: {
    gap: Spacing.xs,
  },
  station: {
    fontFamily: Fonts.kanjiBold,
    fontSize: Type.xl,
  },
  printTitle: {
    fontFamily: Fonts.kanjiBold,
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 19,
  },
  kanjiCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.md,
  },
  kanjiBox: {
    width: 64,
    height: 64,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kanji: {
    fontFamily: Fonts.kanji,
    fontSize: Type.display,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  giftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  credit: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 17,
  },
});
