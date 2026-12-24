import { useFocusEffect, useRouter } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { ActionBar } from '@/components/ActionBar';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { ListRow } from '@/components/ListRow';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, ReadingColumn, Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getTroubleKanji } from '@/services/db';
import { leitnerName, TROUBLE_MAX_BOX, TROUBLE_MIN_MISSES, type TroubleKanji } from '@/types/kanji';

/** Kanji missed often and still in an early box ("leeches"), most missed first, each with why it is here. */
export default function TroubleKanjiScreen() {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const [kanji, setKanji] = useState<TroubleKanji[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Bumped by Retry, which reads again.
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      void attempt;
      let active = true;
      getTroubleKanji()
        .then((rows) => {
          if (!active) return;
          setKanji(rows);
          setError(null);
        })
        .catch((e: unknown) => {
          if (active) setError(e instanceof Error ? e.message : String(e));
        });
      return () => {
        active = false;
      };
    }, [attempt]),
  );

  const practise = (literal: string) => router.push({ pathname: '/practice/[literal]', params: { literal } });

  if (error) {
    return (
      <ErrorView
        text={error}
        onRetry={() => {
          setError(null);
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  if (!kanji) return <LoadingView />;
  if (kanji.length === 0) return <EmptyView text="No tricky kanji right now." />;

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <FlatList
        data={kanji}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.hintRow}>
            <Text style={[styles.hint, { color: colors.textSecondary }]}>Kanji you keep missing</Text>
            <InfoButton
              title="Tricky kanji"
              text={`Missed ${TROUBLE_MIN_MISSES} or more times while still in ${leitnerName(1)} or ${leitnerName(TROUBLE_MAX_BOX)}. Open one to compare it with its lookalikes or add a mnemonic.`}
            />
          </View>
        }
        renderItem={({ item, index }) => {
          const meaning = item.meanings[0] ?? '';
          const why = `Missed ${item.misses} times · ${leitnerName(item.leitnerBox)}`;
          return (
            <ListRow
              title={meaning}
              detail={why}
              accessibilityLabel={`${item.literal}, ${meaning}, ${why}`}
              leading={
                <Text style={[styles.literal, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
                  {item.literal}
                </Text>
              }
              accessory={
                <Pressable
                  onPress={() => practise(item.literal)}
                  accessibilityRole="button"
                  accessibilityLabel={`Practise ${item.literal}`}
                  style={({ pressed }) => [styles.practise, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                >
                  <Pencil color={colors.indigo} size={IconSize.md} />
                </Pressable>
              }
              onPress={() => router.push(routes.kanji.page(item.literal))}
              last={index === kanji.length - 1}
            />
          );
        }}
      />
      {/* The most missed first. */}
      <ActionBar>
        <FilledButton label={`Practise ${kanji[0].literal}`} icon={Pencil} onPress={() => practise(kanji[0].literal)} />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  content: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  hint: {
    ...TextStyles.rowDetail,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: Type.display,
    lineHeight: 52,
    minWidth: 44,
    textAlign: 'center',
  },
  practise: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
