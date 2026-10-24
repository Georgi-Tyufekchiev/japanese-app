import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WritingBoard } from '@/components/canvas/WritingBoard';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useCanvasSize } from '@/hooks/useCanvasSize';
import { useTheme } from '@/hooks/useTheme';
import { getKanjiDetails } from '@/services/db';
import type { KanjiDetails } from '@/types/kanji';

/** Header and footnote height around the board. */
const SCREEN_CHROME = 110;

/**
 * Study mode: write a kanji with every aid available (ghost outline, stroke replay, self-check). Nothing
 * is graded; Leitner boxes only change in a review session. Full-screen and outside the tabs so tab
 * swipes and wrist drags can't interfere with the Pencil.
 */
export default function PracticeScreen() {
  const { literal } = useLocalSearchParams<{ literal: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const canvasSize = useCanvasSize(SCREEN_CHROME);
  const [kanji, setKanji] = useState<KanjiDetails | null>(null);
  const [failed, setFailed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  // Bumped by "Again" to remount the board with an empty canvas.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getKanjiDetails(literal)
      .then((details) => {
        if (active) setKanji(details);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [literal]);

  const current = kanji?.literal === literal ? kanji : null;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
          <X color={colors.textSecondary} size={26} />
        </Pressable>
        <View style={styles.title}>
          <Text style={[styles.literal, { color: colors.text }]}>{literal}</Text>
          {current ? (
            <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={1}>
              {current.meanings.slice(0, 3).join(', ')}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={() => {
            if (revealed) {
              setRevealed(false);
              setAttempt((a) => a + 1);
            } else {
              setRevealed(true);
            }
          }}
          disabled={!current}
          hitSlop={10}
          accessibilityRole="button"
          style={[styles.headerButton, { borderColor: colors.indigo }]}
        >
          <Text style={[styles.headerButtonLabel, { color: colors.indigo }]}>{revealed ? 'Again' : 'Check'}</Text>
        </Pressable>
      </View>

      {current ? (
        <WritingBoard key={attempt} strokePaths={current.strokePaths} size={canvasSize} revealed={revealed} />
      ) : (
        <View style={styles.center}>
          {failed ? (
            <Text style={{ color: colors.vermilion, fontFamily: Fonts.latin }}>Could not load {literal}.</Text>
          ) : (
            <ActivityIndicator color={colors.indigo} />
          )}
        </View>
      )}

      {revealed ? (
        <Text style={[styles.footnote, { color: colors.textSecondary }]}>
          The correct strokes are shown in green over your writing. Tap Again to write it once more.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  title: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.sm,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: 28,
  },
  meaning: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: 15,
  },
  headerButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  headerButtonLabel: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
  },
  footnote: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    textAlign: 'center',
  },
});
