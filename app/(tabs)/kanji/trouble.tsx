import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, View } from 'react-native';

import { InfoButton } from '@/components/InfoButton';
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
        <View style={styles.hintRow}>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>Kanji you keep missing</Text>
          <InfoButton
            title="Tricky kanji"
            text={`Missed ${TROUBLE_MIN_MISSES} or more times while still in ${leitnerName(1)} or ${leitnerName(TROUBLE_MAX_BOX)}. Open one to compare it with its lookalikes or add a mnemonic.`}
          />
        </View>
      }
      ListEmptyComponent={
        <Text style={[styles.empty, { color: colors.textSecondary }]}>No tricky kanji right now</Text>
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
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
    padding: Spacing.lg,
  },
});
