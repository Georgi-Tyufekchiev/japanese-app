import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { KanjiGlyph } from '@/components/KanjiGlyph';
import { SheetTitle } from '@/components/SheetTitle';
import { EmptyView, LoadingView } from '@/components/StateView';
import { Fonts, Radius, ReadingColumn, Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getKanjiDetails } from '@/services/db';
import type { KanjiDetails } from '@/types/kanji';

/** Below this width, or above this Dynamic Type scale, the two kanji go one under the other. */
const NARROW = 340;
const LARGE_TEXT = 1.3;
const GLYPH = 132;

interface LoadResult {
  key: string;
  pair: [KanjiDetails, KanjiDetails] | null;
}

interface Row {
  label: string;
  values: [string, string];
  japanese?: boolean;
  emphasise?: boolean;
}

/** What is compared, one row each, so the two sides of a fact always sit level. */
function facts(pair: [KanjiDetails, KanjiDetails]): Row[] {
  const both = (value: (kanji: KanjiDetails) => string): [string, string] => [value(pair[0]), value(pair[1])];
  const parts = pair.map((kanji) => kanji.components.map((node) => node.element));
  const only = (index: 0 | 1) => parts[index].filter((part) => !parts[1 - index].includes(part)).join(' ') || '—';
  const rows: Row[] = [
    { label: 'Meaning', values: both((k) => k.meanings.slice(0, 2).join(', ')) },
    { label: 'On (C)', values: both((k) => k.onyomi.slice(0, 2).join('、') || '—'), japanese: true },
    { label: 'Kun (J)', values: both((k) => k.kunyomi.slice(0, 2).join('、') || '—'), japanese: true },
    { label: 'Strokes', values: both((k) => String(k.strokeCount)) },
    { label: 'Radical', values: both((k) => `${k.radical} ${k.radicalName}`) },
    { label: 'JLPT', values: both((k) => (k.jlpt ? `N${k.jlpt}` : '—')) },
  ];
  const unique: [string, string] = [only(0), only(1)];
  if (unique.some((value) => value !== '—')) rows.push({ label: 'Only here', values: unique, japanese: true, emphasise: true });
  return rows;
}

/** Two confusable kanji at the same size on the same baseline, with what sets each apart. */
export default function CompareScreen() {
  const { a, b } = useLocalSearchParams<{ a: string; b: string }>();
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [result, setResult] = useState<LoadResult | null>(null);
  const key = `${a}|${b}`;

  useEffect(() => {
    let active = true;
    Promise.all([getKanjiDetails(a), getKanjiDetails(b)])
      .then(([left, right]) => {
        if (active) setResult({ key: `${a}|${b}`, pair: left && right ? [left, right] : null });
      })
      .catch(() => {
        if (active) setResult({ key: `${a}|${b}`, pair: null });
      });
    return () => {
      active = false;
    };
  }, [a, b]);

  const pair = result?.key === key ? result.pair : null;
  if (!pair) return result?.key === key ? <EmptyView text="Could not load these kanji." /> : <LoadingView />;

  const stacked = width < NARROW || fontScale > LARGE_TEXT;
  const size = stacked ? GLYPH : Math.min(GLYPH, (width - Spacing.md * 3) / 2 - Spacing.md);
  const rows = facts(pair);

  const open = (literal: string) => {
    router.dismiss();
    if (literal !== a) router.push(routes.kanji.page(literal));
  };

  const glyph = (kanji: KanjiDetails) => (
    <View style={[styles.square, { backgroundColor: colors.background }]}>
      <KanjiGlyph strokePaths={kanji.strokePaths} size={size} />
    </View>
  );
  const value = (row: Row, side: 0 | 1) => (
    <Text
      style={[
        styles.value,
        row.japanese && styles.japanese,
        { color: row.emphasise ? colors.amberText : colors.text },
      ]}
    >
      {row.values[side]}
    </Text>
  );
  const openButton = (kanji: KanjiDetails) => (
    <FilledButton label={`Open ${kanji.literal}`} variant="outline" size="small" onPress={() => open(kanji.literal)} />
  );

  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={styles.content}>
      <SheetTitle close="Done">{`${pair[0].literal} vs ${pair[1].literal}`}</SheetTitle>
      {stacked ? (
        ([0, 1] as const).map((side) => (
          <View key={pair[side].id} style={styles.stack}>
            {glyph(pair[side])}
            {rows.map((row) => (
              <View key={row.label} style={[styles.fact, { borderTopColor: colors.border }]}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>{row.label}</Text>
                {value(row, side)}
              </View>
            ))}
            {openButton(pair[side])}
          </View>
        ))
      ) : (
        <View>
          <View style={styles.pair}>
            {pair.map((kanji) => (
              <View key={kanji.id} style={styles.side}>
                {glyph(kanji)}
              </View>
            ))}
          </View>
          {rows.map((row) => (
            <View
              key={row.label}
              style={[styles.fact, { borderTopColor: colors.border }]}
              accessible
              accessibilityLabel={`${row.label}: ${pair[0].literal} ${row.values[0]}, ${pair[1].literal} ${row.values[1]}`}
            >
              <Text style={[styles.label, { color: colors.textSecondary }]}>{row.label}</Text>
              <View style={styles.pair}>
                <View style={styles.side}>{value(row, 0)}</View>
                <View style={styles.side}>{value(row, 1)}</View>
              </View>
            </View>
          ))}
          <View style={[styles.pair, styles.buttons]}>
            {pair.map((kanji) => (
              <View key={kanji.id} style={styles.side}>
                {openButton(kanji)}
              </View>
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  stack: {
    gap: Spacing.sm,
  },
  pair: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  side: {
    flex: 1,
  },
  square: {
    alignSelf: 'center',
    padding: Spacing.sm,
    borderRadius: Radius.sm,
  },
  fact: {
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: Spacing.xs,
  },
  label: {
    ...TextStyles.meta,
  },
  value: {
    ...TextStyles.rowTitle,
  },
  japanese: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
  },
  buttons: {
    marginTop: Spacing.sm,
  },
});
