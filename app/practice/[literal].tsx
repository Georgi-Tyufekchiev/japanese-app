import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WritingBoard } from '@/components/canvas/WritingBoard';
import { WritingHeader } from '@/components/canvas/WritingHeader';
import { FilledButton } from '@/components/FilledButton';
import { ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useCanvasFit } from '@/hooks/useCanvasSize';
import { useTheme } from '@/hooks/useTheme';
import { getKanjiDetails } from '@/services/db';
import type { KanjiDetails } from '@/types/kanji';

/** Header and footer height around the board: the estimate until they have been measured. */
const SCREEN_CHROME = 130;
const FIT_PARTS = ['header', 'board', 'footer'] as const;
/** The two gaps between header, board and footer, and the padding under the footer. */
const FIT_SPACING = Spacing.sm * 3;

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
  const [kanji, setKanji] = useState<KanjiDetails | null>(null);
  const [failed, setFailed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  // Bumped by "Again" to remount the board with an empty canvas.
  const [attempt, setAttempt] = useState(0);
  // The canvas takes what the measured header, board controls and footer leave (Dynamic Type).
  const {
    size: canvasSize,
    measure,
    report,
  } = useCanvasFit({ parts: FIT_PARTS, spacing: FIT_SPACING, estimate: SCREEN_CHROME, step: attempt });
  const reportBoard = useCallback((height: number) => report('board', height), [report]);

  useEffect(() => {
    let active = true;
    getKanjiDetails(literal)
      .then((details) => {
        if (!active) return;
        if (details) setKanji(details);
        else setFailed(true);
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
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <WritingHeader
        literal={literal}
        meaning={current?.meanings.slice(0, 3).join(', ')}
        onClose={() => router.back()}
        onLayout={measure('header')}
      />

      {current ? (
        <WritingBoard
          key={attempt}
          strokePaths={current.strokePaths}
          size={canvasSize}
          revealed={revealed}
          onChromeHeight={reportBoard}
          reserveFeedback
        />
      ) : (
        <View style={styles.center}>
          {failed ? (
            <Text style={[styles.error, { color: colors.vermilionText }]}>Could not load {literal}.</Text>
          ) : (
            <ActivityIndicator color={colors.indigo} />
          )}
        </View>
      )}

      {/* Under the canvas, where the thumb is. */}
      <View style={styles.footer} onLayout={measure('footer')}>
        <FilledButton
          label={revealed ? 'Again' : 'Check'}
          variant={revealed ? 'outline' : 'filled'}
          disabled={!current}
          onPress={() => {
            if (revealed) {
              setRevealed(false);
              setAttempt((a) => a + 1);
            } else {
              setRevealed(true);
            }
          }}
        />
      </View>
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
  error: {
    ...TextStyles.body,
  },
  footer: {
    ...ReadingColumn,
    maxWidth: ReadingColumn.maxWidth - 2 * Spacing.md,
    marginTop: 'auto',
  },
});
