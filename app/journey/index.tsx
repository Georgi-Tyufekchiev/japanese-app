import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { TamaWithYuki } from '@/components/journey/TamaWithYuki';
import { FadeIn } from '@/components/Motion';
import { Section } from '@/components/Section';
import { startStudy } from '@/components/TodayCard';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getJourney, type JourneyData } from '@/services/db';
import { tamaNote } from '@/utils/encouragement';
import { giftsFor, nextGift } from '@/utils/gifts';
import { catState, legsWalked, tamaPose, tamaStatus } from '@/utils/journey';
import { placeAt, roadById } from '@/utils/roads';

const MAX_WIDTH = 520;

/**
 * Tama's journey (docs/journey.md): Tama in the basket with Yuki beside it, where the road has got to, the next
 * souvenir, and the way to the postcards. Until the Japanese house exists this is where Tama and Yuki live.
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

  if (!data) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  const reached = legsWalked(data.journey.studyDaysBefore);
  // The road Tama is on (or last walked), for the progress bar.
  const here = placeAt(reached);
  const roadLegs = here.road.stations.length - 1;
  const gifts = giftsFor(reached);
  const state = catState(data.journey);
  const status = tamaStatus(state, data.journey.leftToday);
  const next = nextGift(reached);
  const note = tamaNote(state.kind, data.today);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <FadeIn>
        <View style={styles.hero}>
          <TamaWithYuki pose={tamaPose(state)} yuki={gifts.includes('yuki')} width={Math.min(windowWidth - 2 * Spacing.md, MAX_WIDTH)} />
        </View>
      </FadeIn>

      <FadeIn delay={80}>
        <Section>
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
              Next souvenir: at {roadById(next.road).stations[next.station].name} ({roadById(next.road).stations[next.station].romaji}),
              station {next.station}
            </Text>
          ) : null}
          <View style={styles.links}>
            {state.kind === 'back' ? (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/journey/postcard/[station]',
                    params: { station: String(state.place.station.index), road: state.place.road.id },
                  })
                }
                style={({ pressed }) => [styles.linkButton, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                accessibilityRole="button"
              >
                <Text style={[styles.link, { color: colors.indigoText }]}>See the postcard</Text>
                <ChevronRight color={colors.indigoText} size={IconSize.sm} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => router.push('/journey/gifts')}
              style={({ pressed }) => [styles.linkButton, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              accessibilityRole="button"
            >
              <Text style={[styles.link, { color: colors.indigoText }]}>Postcards &amp; souvenirs</Text>
              <ChevronRight color={colors.indigoText} size={IconSize.sm} />
            </Pressable>
          </View>
        </Section>
      </FadeIn>

      {data.journey.leftToday > 0 ? (
        <FilledButton label="Study today" onPress={() => startStudy(router, data.plan)} />
      ) : null}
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
    width: '100%',
    maxWidth: MAX_WIDTH + 2 * Spacing.md,
    alignSelf: 'center',
  },
  hero: {
    alignItems: 'center',
    paddingTop: Spacing.md,
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: Spacing.md,
  },
  linkButton: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  bold: {
    fontWeight: '700',
  },
  small: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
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
    fontSize: Type.sm,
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
