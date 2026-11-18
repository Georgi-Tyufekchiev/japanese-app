import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, View } from 'react-native';

import { KANJI_GRID_COLUMNS, KanjiGridCard } from '@/components/KanjiGridCard';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getTroubleKanji } from '@/services/db';
import { leitnerName, TROUBLE_MAX_BOX, TROUBLE_MIN_MISSES, type KanjiSummary, type TroubleKanji } from '@/types/kanji';

/** Kanji missed often and still in an early box ("leeches"), most missed first. */
export default function TroubleKanjiScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [kanji, setKanji] = useState<TroubleKanji[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getTroubleKanji()
        .then((rows) => {
          if (active) setKanji(rows);
        })
        .catch((e: unknown) => Alert.alert('Could not load', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
    }, []),
  );

  const openKanji = useCallback(
    (k: KanjiSummary) => router.push({ pathname: '/kanji/[literal]', params: { literal: k.literal } }),
    [router],
  );

  if (!kanji) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      data={kanji}
      keyExtractor={(item) => String(item.id)}
      numColumns={KANJI_GRID_COLUMNS}
      renderItem={({ item }) => <KanjiGridCard kanji={item} onPress={openKanji} />}
      contentContainerStyle={styles.grid}
      ListHeaderComponent={
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Kanji that slipped away {TROUBLE_MIN_MISSES}+ times and are still settling in ({leitnerName(1)} or {leitnerName(TROUBLE_MAX_BOX)}).
          Every kanji has a few of these. Open one for tips: compare it with its lookalikes and give it a mnemonic.
        </Text>
      }
      ListEmptyComponent={
        <Text style={[styles.empty, { color: colors.textSecondary }]}>No tricky kanji right now. Nice work!</Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    padding: Spacing.md - Spacing.xs,
    paddingBottom: Spacing.xl,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
    paddingHorizontal: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
    padding: Spacing.lg,
  },
});
