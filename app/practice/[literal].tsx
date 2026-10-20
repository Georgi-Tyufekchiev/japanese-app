import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KanjiGlyph } from '@/components/KanjiGlyph';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getKanjiDetails } from '@/services/db';
import type { KanjiDetails } from '@/types/kanji';

/**
 * Full-screen writing practice (outside the tabs so tab swipes and wrist drags can't interfere
 * with the Pencil). Stage 3 replaces this placeholder with the canvas, stroke player and self-check.
 */
export default function PracticeScreen() {
  const { literal } = useLocalSearchParams<{ literal: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [kanji, setKanji] = useState<KanjiDetails | null>(null);

  useEffect(() => {
    let active = true;
    getKanjiDetails(literal)
      .then((details) => {
        if (active) setKanji(details);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [literal]);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.body}>
        {kanji?.literal === literal ? (
          <KanjiGlyph strokePaths={kanji.strokePaths} strokeStarts={kanji.strokeStarts} size={280} />
        ) : null}
        <Text style={[styles.title, { color: colors.text }]}>Stroke practice for {literal}</Text>
        <Text style={[styles.body2, { color: colors.textSecondary }]}>
          The Apple Pencil canvas, stroke order player and self-check arrive in Stage 3.
        </Text>
      </View>
      <Pressable
        onPress={() => router.back()}
        style={({ pressed }) => [styles.close, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}
        accessibilityRole="button"
      >
        <Text style={[styles.closeLabel, { color: colors.indigo }]}>Close</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  title: {
    fontFamily: Fonts.uiBold,
    fontSize: 20,
  },
  body2: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    textAlign: 'center',
  },
  close: {
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: Spacing.md,
  },
  closeLabel: {
    fontFamily: Fonts.latin,
    fontSize: 17,
    fontWeight: '600',
  },
});
