import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WritingBoard } from '@/components/canvas/WritingBoard';
import { Fonts, IconSize, MaxScale, Radius, Spacing, Type } from '@/constants/theme';
import { useCanvasFit } from '@/hooks/useCanvasSize';
import { useTheme } from '@/hooks/useTheme';
import { getKanjiDetails } from '@/services/db';
import type { KanjiDetails } from '@/types/kanji';

/** Header and footnote height around the board: the estimate until they have been measured. */
const SCREEN_CHROME = 110;
const FIT_PARTS = ['header', 'board', 'footnote'] as const;
/** The two gaps between header, board and footnote. */
const FIT_SPACING = Spacing.sm * 2;
const FOOTNOTE = 'The correct strokes are shown in green over your writing. Tap Again to write it once more.';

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
  // The canvas takes what the measured header, board controls and footnote leave (Dynamic Type).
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
      <View style={styles.header} onLayout={measure('header')}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
          <X color={colors.textSecondary} size={IconSize.lg} />
        </Pressable>
        <View style={styles.title}>
          <Text style={[styles.literal, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
            {literal}
          </Text>
          {current ? (
            <Text
              style={[styles.meaning, { color: colors.textSecondary }]}
              numberOfLines={1}
              maxFontSizeMultiplier={MaxScale.label}
            >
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
          <Text style={[styles.headerButtonLabel, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
            {revealed ? 'Again' : 'Check'}
          </Text>
        </Pressable>
      </View>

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

      {/* Its room is held before Check (invisible), so the canvas keeps its size when it appears. */}
      <Text
        style={[styles.footnote, { color: colors.textSecondary }, !revealed && styles.hidden]}
        onLayout={measure('footnote')}
        maxFontSizeMultiplier={MaxScale.label}
        accessibilityElementsHidden={!revealed}
        importantForAccessibility={revealed ? 'auto' : 'no-hide-descendants'}
      >
        {FOOTNOTE}
      </Text>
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
    fontSize: Type.xxl,
  },
  meaning: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  error: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  headerButton: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  headerButtonLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  footnote: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
  },
  hidden: {
    opacity: 0,
  },
});
