import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { KanjiGlyph } from '@/components/KanjiGlyph';
import { SheetTitle } from '@/components/SheetTitle';
import { Fonts, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getKanjiDetails } from '@/services/db';
import type { ComponentNode, KanjiDetails } from '@/types/kanji';

function topLevelElements(nodes: ComponentNode[]): string[] {
  return nodes.map((n) => n.element);
}

interface LoadResult {
  key: string;
  pair: [KanjiDetails, KanjiDetails] | null;
}

/** Side-by-side comparison of two confusable kanji, with what sets each apart. */
export default function CompareScreen() {
  const { a, b } = useLocalSearchParams<{ a: string; b: string }>();
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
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
  if (!pair) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {result?.key === key ? (
          <Text style={{ color: colors.vermilionText, fontFamily: Fonts.latin }}>Could not load these kanji.</Text>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </View>
    );
  }

  const [left, right] = pair;
  const leftParts = topLevelElements(left.components);
  const rightParts = topLevelElements(right.components);

  const open = (literal: string) => {
    router.dismiss();
    if (literal !== a) router.push(routes.kanji.page(literal));
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <SheetTitle>{`${left.literal} vs ${right.literal}`}</SheetTitle>
      <View style={styles.columns}>
        {[left, right].map((kanji, index) => {
          const own = index === 0 ? leftParts : rightParts;
          const other = index === 0 ? rightParts : leftParts;
          const unique = own.filter((p) => !other.includes(p));
          return (
            <View
              key={kanji.id}
              style={[styles.column, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <KanjiGlyph strokePaths={kanji.strokePaths} size={140} />
              <Text style={[styles.meaning, { color: colors.text }]} numberOfLines={2}>
                {kanji.meanings.slice(0, 2).join(', ')}
              </Text>
              <Fact label="On (C)" value={kanji.onyomi.slice(0, 2).join('、') || '—'} />
              <Fact label="Kun (J)" value={kanji.kunyomi.slice(0, 2).join('、') || '—'} />
              <Fact label="Strokes" value={String(kanji.strokeCount)} />
              <Fact label="Radical" value={`${kanji.radical} ${kanji.radicalName}`} />
              <Fact label="JLPT" value={kanji.jlpt ? `N${kanji.jlpt}` : '—'} />
              {unique.length > 0 ? <Fact label="Only here" value={unique.join(' ')} emphasise /> : null}
              <Pressable
                onPress={() => open(kanji.literal)}
                style={({ pressed }) => [styles.open, { borderColor: colors.indigo, opacity: pressed ? PRESSED_OPACITY : 1 }]}
                accessibilityRole="button"
              >
                <Text style={[styles.openLabel, { color: colors.indigoText }]}>Open {kanji.literal}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

function Fact({ label, value, emphasise = false }: { label: string; value: string; emphasise?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.fact}>
      <Text style={[styles.factLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.factValue, { color: emphasise ? colors.amberText : colors.text }]}>{value}</Text>
    </View>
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
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xl,
    gap: Spacing.md,
  },
  columns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '500',
    textAlign: 'center',
    minHeight: 40,
  },
  fact: {
    alignSelf: 'stretch',
  },
  factLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  factValue: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  open: {
    marginTop: Spacing.sm,
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  openLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
});
