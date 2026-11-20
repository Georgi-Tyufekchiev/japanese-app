import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { PRINTS } from '@/assets/prints';
import { InfoButton } from '@/components/InfoButton';
import { GiftIcon } from '@/components/journey/Gifts';
import { Fonts, imageOutline, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getJourney } from '@/services/db';
import { GIFTS, giftsFor } from '@/utils/gifts';
import { legsWalked } from '@/utils/journey';
import { legOf, ROADS, roadById, TOTAL_LEGS } from '@/utils/roads';

type Tab = 'postcards' | 'gifts';

/**
 * Postcards & souvenirs (docs/journey.md): every station's postcard, the reached ones with Hiroshige's print and
 * the rest as an outline with the station's name; and the gifts, earned ones with their story, the rest as an outline
 * with the station that brings them.
 */
export default function PostcardsAndGiftsScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const [reached, setReached] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>('postcards');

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

  if (reached === null) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  const contentWidth = width - 2 * Spacing.md;
  const cardColumns = Math.max(3, Math.floor(contentWidth / 150));
  const cardWidth = (contentWidth - (cardColumns - 1) * Spacing.sm) / cardColumns;
  const giftColumns = Math.max(2, Math.floor(contentWidth / 220));
  const giftWidth = (contentWidth - (giftColumns - 1) * Spacing.sm) / giftColumns;
  const earnedGifts = giftsFor(reached);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={[styles.tabs, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {(['postcards', 'gifts'] as const).map((t) => {
          const active = tab === t;
          return (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              style={[styles.tab, active && { backgroundColor: colors.border }]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.tabText, { color: active ? colors.text : colors.textSecondary }, active && styles.bold]}>
                {t === 'postcards' ? `Postcards · ${reached + 1} of ${TOTAL_LEGS + 1}` : `Souvenirs · ${earnedGifts.length} of ${GIFTS.length}`}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'postcards' ? (
        <>
          <View style={styles.help}>
            <InfoButton title="Postcards" text="Every study day Tama walks to the next station and sends home its print." />
          </View>
          {ROADS.filter((road, i) => i === 0 || legOf(road.id, 1) <= reached + 1).map((road, i) => (
            <View key={road.id} style={styles.road}>
              <Text style={[styles.roadTitle, { color: colors.text }]}>
                {road.name} · {road.english}
              </Text>
              <View style={styles.grid}>
                {/* A road after the first starts where the last one ended: its station 0 is that postcard. */}
                {road.stations.slice(i === 0 ? 0 : 1).map((station) =>
                  legOf(road.id, station.index) <= reached ? (
                    <Pressable
                      key={station.index}
                      onPress={() =>
                        router.push({ pathname: '/journey/postcard/[station]', params: { station: String(station.index), road: road.id } })
                      }
                      style={({ pressed }) => [{ width: cardWidth, opacity: pressed ? PRESSED_OPACITY : 1 }, styles.postcard]}
                      accessibilityRole="button"
                      accessibilityLabel={`Postcard from ${station.name}, ${station.romaji}`}
                    >
                      <Image source={PRINTS[road.id][station.index]} style={[styles.thumb, imageOutline(isDark), { width: cardWidth, height: cardWidth / 1.5 }]} />
                      <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                        {station.name}
                      </Text>
                      <Text style={[styles.small, { color: colors.textSecondary }]} numberOfLines={1}>
                        {station.index} · {station.romaji}
                      </Text>
                    </Pressable>
                  ) : (
                    <View key={station.index} style={[{ width: cardWidth }, styles.postcard]} accessible accessibilityLabel={`${station.name}: not yet`}>
                      <View style={[styles.thumb, styles.locked, { width: cardWidth, height: cardWidth / 1.5, borderColor: colors.border }]}>
                        <Text style={[styles.lockedName, { color: colors.border }]}>{station.name}</Text>
                      </View>
                      <Text style={[styles.small, { color: colors.textSecondary }]} numberOfLines={1}>
                        {station.index} · {station.romaji}
                      </Text>
                    </View>
                  ),
                )}
              </View>
            </View>
          ))}
        </>
      ) : (
        <>
          <View style={styles.help}>
            <InfoButton
              title="Souvenirs"
              text="Some stations send Tama home with their local speciality. Each one waits for the Japanese house, or sits on the Today tab."
            />
          </View>
          <View style={styles.grid}>
            {GIFTS.map((gift) => {
              const earned = earnedGifts.includes(gift.gift);
              const station = roadById(gift.road).stations[gift.station];
              return (
                <View
                  key={gift.gift}
                  style={[
                    styles.gift,
                    {
                      width: giftWidth,
                      backgroundColor: earned ? colors.surface : 'transparent',
                      borderColor: colors.border,
                      borderStyle: earned ? 'solid' : 'dashed',
                    },
                  ]}
                >
                  <View style={[styles.giftIcon, !earned && styles.faint]}>
                    <GiftIcon gift={gift.gift} height={gift.gift === 'noren' || gift.gift === 'furin' ? 44 : 52} />
                  </View>
                  <Text style={[styles.giftName, { color: earned ? colors.text : colors.textSecondary }]}>{gift.name}</Text>
                  <Text style={[styles.small, { color: earned ? colors.text : colors.textSecondary }]}>
                    {gift.english} · {station.name}
                  </Text>
                  <Text style={[styles.small, { color: colors.textSecondary }]}>
                    {earned ? `${gift.story} Now ${gift.where}.` : `At station ${gift.station}, ${station.romaji}`}
                  </Text>
                </View>
              );
            })}
          </View>
        </>
      )}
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
  tabs: {
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: 3,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
  },
  tabText: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  bold: {
    fontWeight: '600',
  },
  help: {
    alignItems: 'flex-end',
  },
  road: {
    gap: Spacing.sm,
  },
  roadTitle: {
    fontFamily: Fonts.kanjiBold,
    fontSize: Type.md,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  postcard: {
    gap: 2,
    marginBottom: Spacing.xs,
  },
  thumb: {
    borderRadius: 3,
  },
  locked: {
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedName: {
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
  },
  name: {
    fontFamily: Fonts.kanjiBold,
    fontSize: Type.md,
  },
  small: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
  gift: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.lg,
    padding: Spacing.sm + 4,
    gap: 3,
  },
  giftIcon: {
    height: 56,
    justifyContent: 'center',
  },
  faint: {
    opacity: 0.22,
  },
  giftName: {
    fontFamily: Fonts.kanjiBold,
    fontSize: Type.lg,
  },
});
