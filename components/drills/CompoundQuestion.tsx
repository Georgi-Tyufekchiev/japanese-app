import * as Haptics from 'expo-haptics';
import { Check, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionBar } from '@/components/ActionBar';
import { WritingBoard } from '@/components/canvas/WritingBoard';
import { FilledButton } from '@/components/FilledButton';
import { RubyWord } from '@/components/RubyWord';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, ReadingColumn, Spacing, TextStyles, Type } from '@/constants/theme';
import { useCanvasFit } from '@/hooks/useCanvasSize';
import { useArrivalGuard } from '@/hooks/useArrivalGuard';
import { useTheme } from '@/hooks/useTheme';
import { RATING_LABELS } from '@/services/srs/fsrs';
import type { CompoundItem } from '@/types/review';
import { compoundSteps, kanjiReadingInWord, type CompoundStep } from '@/utils/drills';

import { Verdict } from './drillPieces';
import { Instruction, useShortScreen } from './practicePieces';
import type { QuestionProps } from './question';

/** Header, prompt and grading bar around the board: the estimate until they have been measured. */
const SCREEN_CHROME = 240;
/** Measured around the canvas; the board reports its own controls. */
const FIT_PARTS = ['header', 'prompt', 'board', 'footer'] as const;
/** The three gaps between header, prompt, board and footer. */
const FIT_SPACING = Spacing.sm * 3;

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
  const insets = useSafeAreaInsets();
  // On a short screen the canvas needs the instruction's line.
  const short = useShortScreen();
  // The places already graded, so a second tap before the screen redraws logs nothing.
  const graded = useRef(new Set<number>());

  // One step per kanji written; the canvas takes what the measured parts leave (Dynamic Type).
  const { size: canvasSize, measure, report } = useCanvasFit({
    parts: FIT_PARTS,
    spacing: FIT_SPACING,
    estimate: SCREEN_CHROME,
    step: results.size,
  });
  const reportBoard = useCallback((height: number) => report('board', height), [report]);
  // The prompt may scroll on a short screen at large text sizes, so its content (not its frame) is measured.
  const reportPrompt = useCallback((_width: number, height: number) => report('prompt', height), [report]);
  // The bar pads the home indicator, which the fit already leaves out.
  const reportFooter = (event: LayoutChangeEvent) => report('footer', event.nativeEvent.layout.height - insets.bottom);

  const steps: CompoundStep[] = compoundSteps(item.word.word, new Set(item.kanji.map((k) => k.literal))) ?? [];
  // The next kanji to write (its index in steps); -1 once the whole word is written.
  const current = steps.findIndex((step, i) => step.write && !results.has(i));
  const kanji = current >= 0 ? item.kanji.find((k) => k.literal === steps[current].char) : undefined;
  const wordDone = current < 0;
  const justArrived = useArrivalGuard(current);

  const grade = (passed: boolean) => {
    if (!kanji || graded.current.has(current)) return;
    graded.current.add(current);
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

  const total = steps.filter((s) => s.write).length;
  const passed = [...results.values()].filter(Boolean).length;
  const progress = [
    `Kanji ${Math.min(results.size + 1, total)} of ${total}`,
    ...[...results].map(([i, ok]) => `${steps[i].char} ${ok ? 'right' : 'wrong'}`),
  ].join(', ');

  return (
    <View style={styles.column}>
      <View style={styles.gutter} onLayout={measure('header')}>{header}</View>

      <ScrollView
        style={styles.prompt}
        contentContainerStyle={[styles.promptContent, short && styles.promptShort]}
        onContentSizeChange={reportPrompt}
        alwaysBounceVertical={false}
      >
        {short ? null : <Instruction text="Write the word" />}
        {/* On a short screen the squares stand beside the reading, so both stay above the canvas. */}
        <View style={short ? styles.shortWord : styles.word}>
          <View style={[styles.written, short && styles.shortWritten]}>
            {wordDone ? (
              <RubyWord segments={item.word.furigana} conjugation={item.word.conjugation} fontSize={TextStyles.jpLead.fontSize} />
            ) : (
              <Text style={[styles.reading, short && styles.readingShort, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
                {item.word.reading}
              </Text>
            )}
            <Text style={[styles.meaning, { color: colors.textSecondary }]}>{item.word.meaning}</Text>
          </View>
          <View style={styles.slotRow}>
            <View style={styles.slots} accessible accessibilityLabel={progress}>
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
                // The kanji being written shows ?, a written one a check or a cross, so no place rests on colour alone.
                const border =
                  result === true ? colors.sage : result === false ? colors.vermilion : isCurrent ? colors.indigo : colors.textSecondary;
                const ink = result === true ? colors.sageText : result === false ? colors.vermilionText : colors.indigoText;
                const Mark = result === true ? Check : X;
                return (
                  <View key={i} style={[styles.slot, { borderColor: border, borderWidth: isCurrent || result !== undefined ? 2 : 1 }]}>
                    <Text style={[styles.slotText, { color: ink }]} maxFontSizeMultiplier={MaxScale.display}>
                      {result !== undefined || (isCurrent && revealed) ? step.char : isCurrent ? '?' : ''}
                    </Text>
                    {result !== undefined ? (
                      <View style={[styles.mark, { backgroundColor: colors.background }]}>
                        <Mark color={ink} size={IconSize.sm} />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
            {item.level === 'normal' && !wordDone && !revealed && !hintShown ? (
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
          </View>
        </View>
        {showClue && clue ? (
          <Text
            style={[styles.clue, { color: colors.amberText }]}
            maxFontSizeMultiplier={MaxScale.label}
            accessibilityLiveRegion="polite"
          >
            ? = {clue}
          </Text>
        ) : null}
        {wordDone ? (
          <Verdict
            correct={passed === total}
            text={passed === total ? 'Correct' : `${passed} of ${total} correct`}
            speech={item.word.reading}
          />
        ) : null}
      </ScrollView>

      {kanji ? (
        <View style={styles.gutter}>
          <WritingBoard
            key={current}
            strokePaths={kanji.strokePaths}
            size={canvasSize}
            revealed={revealed}
            locked={revealed}
            onChromeHeight={reportBoard}
            reserveFeedback={!short}
            showCount={!short}
          />
        </View>
      ) : null}

      <View style={styles.footer} onLayout={reportFooter}>
        <ActionBar>
          {wordDone ? (
            <FilledButton label={last ? 'Finish' : 'Next'} onPress={onNext} />
          ) : revealed ? (
            <View style={styles.row}>
              <FilledButton label={RATING_LABELS.again} tone="miss" onPress={() => grade(false)} style={styles.grow} />
              <FilledButton label={RATING_LABELS.good} tone="pass" onPress={() => grade(true)} style={styles.grow} />
            </View>
          ) : (
            <FilledButton
              label="Reveal"
              onPress={() => {
                if (justArrived()) return;
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setRevealed(true);
              }}
            />
          )}
        </ActionBar>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: {
    flex: 1,
    gap: Spacing.sm,
  },
  gutter: {
    paddingHorizontal: Spacing.md,
  },
  // A scroll view only so it can give way on a short screen at large text sizes: it never grows, and may shrink.
  prompt: {
    flexGrow: 0,
    flexShrink: 1,
    minHeight: 56,
  },
  promptContent: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
  },
  reading: {
    ...TextStyles.jpLead,
  },
  readingShort: {
    ...TextStyles.jpRow,
  },
  promptShort: {
    paddingTop: Spacing.xs,
    gap: Spacing.xs,
  },
  meaning: {
    ...TextStyles.body,
  },
  word: {
    gap: Spacing.sm,
  },
  shortWord: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  written: {
    gap: Spacing.xs,
  },
  shortWritten: {
    flex: 1,
  },
  slotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  slots: {
    flexShrink: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  slot: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: {
    position: 'absolute',
    right: -Spacing.sm,
    bottom: -Spacing.sm,
    borderRadius: Radius.pill,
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
  },
  hint: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintLabel: {
    ...TextStyles.rowDetail,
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
