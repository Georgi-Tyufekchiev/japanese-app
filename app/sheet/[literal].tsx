import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Eraser, PencilLine, Undo2, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PracticeSheetCanvas } from '@/components/canvas/PracticeSheetCanvas';
import { Tool } from '@/components/canvas/WritingBoard';
import { StrokeOrderStrip } from '@/components/StrokeOrderStrip';
import { Fonts, IconSize, MaxScale, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getKanjiDetails } from '@/services/db';
import { useCanvasStore } from '@/store/canvasStore';
import type { KanjiDetails } from '@/types/kanji';
import { sheetLayout, type SheetLayout } from '@/utils/practiceSheet';
import type { Point } from '@/utils/strokeLabels';

/**
 * Practice sheet, made for a tablet and a pen: the stroke order, then a page of squares to write the kanji in
 * again and again, the first row with a fading model to trace. Every square keeps its writing; nothing is
 * graded or logged. Full-screen and sized to fit without scrolling, so the pen never fights a scroll view.
 * Turn on Pencil Mode to rest your hand on the page.
 */
export default function PracticeSheetScreen() {
  const { literal } = useLocalSearchParams<{ literal: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { pencilMode, togglePencilMode } = useCanvasStore();
  const [kanji, setKanji] = useState<KanjiDetails | null>(null);
  const [failed, setFailed] = useState(false);
  const [layout, setLayout] = useState<SheetLayout | null>(null);
  // Strokes per square, and which square each stroke went into (for Undo).
  const [cells, setCells] = useState<Point[][][]>([]);
  const [history, setHistory] = useState<number[]>([]);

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

  const addStroke = useCallback((index: number, stroke: Point[]) => {
    setCells((current) => {
      const next = [...current];
      next[index] = [...(next[index] ?? []), stroke];
      return next;
    });
    setHistory((h) => [...h, index]);
  }, []);

  const undo = () => {
    const index = history[history.length - 1];
    if (index === undefined) return;
    setCells((current) => {
      const next = [...current];
      next[index] = (next[index] ?? []).slice(0, -1);
      return next;
    });
    setHistory((h) => h.slice(0, -1));
  };

  const clear = () => {
    setCells([]);
    setHistory([]);
  };

  const current = kanji?.literal === literal ? kanji : null;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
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
              {current.meanings.slice(0, 3).join(', ')} · {current.strokeCount} strokes
            </Text>
          ) : null}
        </View>
      </View>

      {current ? (
        <>
          <StrokeOrderStrip
            strokePaths={current.strokePaths}
            strokeStarts={current.strokeStarts}
            box={windowWidth >= TABLET_WIDTH ? 72 : 52}
          />
          <View style={styles.toolbar}>
            <Tool icon={Undo2} label="Undo" disabled={history.length === 0} onPress={undo} />
            <Tool icon={Eraser} label="New page" disabled={history.length === 0} onPress={clear} />
            <Tool icon={PencilLine} label="Pencil" toggle active={pencilMode} onPress={togglePencilMode} />
          </View>
          <View
            style={styles.page}
            onLayout={(event) => {
              const { width, height } = event.nativeEvent.layout;
              // Measured while the screen is still sliding in, the page can be 0 high: that is no layout yet (a 0-size
              // grid draws nothing), and the next measurement replaces it.
              const next = sheetLayout(width, height);
              setLayout(next.cell > 0 ? next : null);
            }}
          >
            {layout ? (
              <PracticeSheetCanvas
                layout={layout}
                cells={cells}
                strokePaths={current.strokePaths}
                palmGuard={pencilMode}
                onStrokeEnd={addStroke}
              />
            ) : null}
          </View>
        </>
      ) : (
        <View style={styles.center}>
          {failed ? (
            <Text style={[styles.error, { color: colors.vermilionText }]}>Could not load {literal}.</Text>
          ) : (
            <ActivityIndicator color={colors.indigo} />
          )}
        </View>
      )}
    </View>
  );
}

/** Window width from which the screen is laid out for a tablet. */
const TABLET_WIDTH = 600;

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
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  page: {
    flex: 1,
    alignItems: 'center',
  },
});
