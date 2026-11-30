import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { WritingBoard } from '@/components/canvas/WritingBoard';
import { FilledButton } from '@/components/FilledButton';
import { RubyWord } from '@/components/RubyWord';
import { Fonts, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useCanvasFit } from '@/hooks/useCanvasSize';
import { useTheme } from '@/hooks/useTheme';
import { RATING_LABELS } from '@/services/srs/fsrs';
import type { CompoundItem } from '@/types/review';
import { compoundSteps, kanjiReadingInWord, type CompoundStep } from '@/utils/drills';

import type { QuestionProps } from './question';

/** Header, prompt and grading bar around the board: the estimate until they have been measured. */
const SCREEN_CHROME = 240;
/** Measured around the canvas; the board reports its own controls. */
const FIT_PARTS = ['header', 'prompt', 'board', 'footer'] as const;
/** The three gaps between header, prompt, board and footer, and the padding under the footer. */
const FIT_SPACING = Spacing.sm * 4;

/**
 * Compounds: write a word of two or more started kanji, one kanji at a time, from its reading and meaning. Each kanji
 * is one answer (`onAnswer` with its `kanjiId`); the screen sends a missed one back to Starting. A clue (the kanji's
 * reading in this word and its meaning) shows on easy, behind Hint on normal, and not at all on hard.
 */
export function CompoundQuestion({ item, header, last, onAnswer, onNext }: QuestionProps<CompoundItem>) {
  const { colors } = useTheme();
  // Each written kanji's result, by its place in the word.
  const [results, setResults] = useState<ReadonlyMap<number, boolean>>(new Map());
  const [revealed, setRevealed] = useState(false);
  const [hintShown, setHintShown] = useState(false);

  // One step per kanji written; the canvas takes what the measured parts leave (Dynamic Type).
  const { size: canvasSize, measure, report } = useCanvasFit({
    parts: FIT_PARTS,
    spacing: FIT_SPACING,
    estimate: SCREEN_CHROME,
    step: results.size,
  });
  const reportBoard = useCallback((height: number) => report('board', height), [report]);
  // The prompt may scroll on a short screen at large text sizes, so its content (not its frame) is measured.
  const reportPrompt = useCallback(
    (_width: number, height: number) => report('prompt', height + StyleSheet.hairlineWidth * 2),
    [report],
  );

  const steps: CompoundStep[] = compoundSteps(item.word.word, new Set(item.kanji.map((k) => k.literal))) ?? [];
  // The next kanji to write (its index in steps); -1 once the whole word is written.
  const current = steps.findIndex((step, i) => step.write && !results.has(i));
  const kanji = current >= 0 ? item.kanji.find((k) => k.literal === steps[current].char) : undefined;
  const wordDone = current < 0;

  const grade = (passed: boolean) => {
    if (!kanji) return;
    setResults((r) => new Map(r).set(current, passed));
    setRevealed(false);
    setHintShown(false);
    onAnswer({ correct: passed, kanjiId: kanji.id });
  };

  // The clue for the kanji being written: its reading in this word and its meaning.
  const clue = kanji
    ? [kanjiReadingInWord(item.word.furigana, kanji.literal), kanji.meanings.slice(0, 2).join(', ')]
        .filter(Boolean)
        .join(' · ')
    : null;
  const showClue = !wordDone && !revealed && (item.level === 'easy' || hintShown);
  // VoiceOver ignores accessibilityLiveRegion (Android only), so a clue that appears is announced.
  const clueText = showClue && clue ? `? = ${clue}` : null;
  useEffect(() => {
    if (clueText) AccessibilityInfo.announceForAccessibility(clueText);
  }, [clueText]);

  return (
    <View style={styles.column}>
      <View onLayout={measure('header')}>{header}</View>

      <ScrollView
        style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}
        contentContainerStyle={styles.promptContent}
        onContentSizeChange={reportPrompt}
        alwaysBounceVertical={false}
      >
        {wordDone ? (
          <RubyWord segments={item.word.furigana} conjugation={item.word.conjugation} fontSize={Type.xxl} />
        ) : (
          <Text style={[styles.reading, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
            {item.word.reading}
          </Text>
        )}
        <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={2}>
          {item.word.meaning}
        </Text>
        <View
          style={styles.slots}
          accessible
          accessibilityLabel={`Kanji ${Math.min(results.size + 1, steps.filter((s) => s.write).length)} of ${steps.filter((s) => s.write).length}`}
        >
          {steps.map((step, i) => {
            const result = results.get(i);
            const isCurrent = i === current;
            if (!step.write) {
              return (
                <Text
                  key={i}
                  style={[styles.slotKana, { color: colors.textSecondary }]}
                  maxFontSizeMultiplier={MaxScale.display}
                >
                  {step.char}
                </Text>
              );
            }
            // The kanji being written shows ? as well as its indigo edge, so the place never rests on colour alone.
            const color =
              result === true ? colors.sage : result === false ? colors.vermilion : isCurrent ? colors.indigo : colors.border;
            return (
              <View key={i} style={[styles.slot, { borderColor: color }]}>
                {/* large text: the kanji in its square keeps the accent of its result */}
                <Text style={[styles.slotText, { color }]} maxFontSizeMultiplier={MaxScale.display}>
                  {result !== undefined || (isCurrent && revealed) ? step.char : isCurrent ? '?' : ''}
                </Text>
              </View>
            );
          })}
        </View>
        {showClue && clue ? (
          <Text
            style={[styles.clue, { color: colors.indigoText }]}
            maxFontSizeMultiplier={MaxScale.label}
            accessibilityLiveRegion="polite"
          >
            ? = {clue}
          </Text>
        ) : item.level === 'normal' && !wordDone && !revealed ? (
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              setHintShown(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Hint for this kanji"
            style={({ pressed }) => [styles.hint, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <Text style={[styles.hintLabel, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
              Hint
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {kanji ? (
        <WritingBoard
          key={current}
          strokePaths={kanji.strokePaths}
          size={canvasSize}
          revealed={revealed}
          locked={revealed}
          onChromeHeight={reportBoard}
          reserveFeedback
        />
      ) : null}

      <View style={styles.footer} onLayout={measure('footer')}>
        {wordDone ? (
          <FilledButton label={last ? 'Finish' : 'Next'} color={colors.amber} onPress={onNext} chevron />
        ) : revealed ? (
          <View style={styles.row}>
            <FilledButton label={RATING_LABELS.again} color={colors.vermilion} onPress={() => grade(false)} style={styles.grow} />
            <FilledButton label={RATING_LABELS.good} color={colors.sage} onPress={() => grade(true)} style={styles.grow} />
          </View>
        ) : (
          <FilledButton
            label="Reveal"
            color={colors.amber}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setRevealed(true);
            }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: {
    flex: 1,
    gap: Spacing.sm,
  },
  // A scroll view only so it can give way on a short screen at large text sizes: it never grows, and may shrink.
  prompt: {
    flexGrow: 0,
    flexShrink: 1,
    minHeight: 56,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  promptContent: {
    padding: Spacing.sm + Spacing.xs,
    gap: Spacing.xs,
    alignItems: 'center',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
  slots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  slot: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotText: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
  },
  slotKana: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
  },
  clue: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    textAlign: 'center',
  },
  hint: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  footer: {
    marginTop: 'auto',
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  grow: {
    flex: 1,
  },
});
