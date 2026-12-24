import * as Haptics from 'expo-haptics';
import { useCallback, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionBar } from '@/components/ActionBar';
import { WritingBoard } from '@/components/canvas/WritingBoard';
import { FilledButton } from '@/components/FilledButton';
import { QuizChoices } from '@/components/QuizChoices';
import { RubyText } from '@/components/RubyText';
import { PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useCanvasFit } from '@/hooks/useCanvasSize';
import { useArrivalGuard } from '@/hooks/useArrivalGuard';
import { useTheme } from '@/hooks/useTheme';
import { RATING_LABELS } from '@/services/srs/fsrs';
import type { ClozeItem } from '@/types/review';
import { MASK, maskKanji } from '@/utils/reviewPrompt';

import { Verdict } from './drillPieces';
import { Instruction, QuestionPage, useShortScreen } from './practicePieces';
import type { QuestionProps } from './question';

/** Header, prompt and footer around the board in write mode: the estimate until they have been measured. */
const SCREEN_CHROME = 300;
/** Measured around the canvas in write mode; the board reports its own controls. */
const FIT_PARTS = ['header', 'prompt', 'board', 'footer'] as const;
/** The three gaps between header, prompt, board and footer. */
const FIT_SPACING = Spacing.sm * 3;

export type ClozeMode = 'choose' | 'write';

/**
 * Fill the gap: a word or an example sentence with one kanji hidden. Pick it from four, or write it and check it
 * yourself (the switch sits by the instruction). The hidden kanji's box decides how alike the choices look and how
 * hard the sentence is (`level`). The mode is the screen's, so it stays from one item to the next.
 */
export function ClozeQuestion({
  item,
  header,
  last,
  onAnswer,
  onNext,
  mode,
  onModeChange,
}: QuestionProps<ClozeItem> & { mode: ClozeMode; onModeChange: (mode: ClozeMode) => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [chosen, setChosen] = useState<string | null>(null);
  const [result, setResult] = useState<boolean | null>(null);
  const [revealed, setRevealed] = useState(false);
  const justArrived = useArrivalGuard(item);
  const graded = useRef(false);
  const promptScroll = useRef<ScrollViewInstance>(null);
  const short = useShortScreen();
  const answered = result !== null;
  // In write mode the canvas takes what the measured header, prompt, board controls and footer leave (Dynamic Type).
  const { size: canvasSize, measure, report } = useCanvasFit({
    parts: FIT_PARTS,
    spacing: FIT_SPACING,
    estimate: SCREEN_CHROME,
    step: mode,
  });
  const reportBoard = useCallback((height: number) => report('board', height), [report]);
  // The prompt may scroll on a short screen at large text sizes, so its content (not its frame) is measured.
  const reportPrompt = useCallback((_width: number, height: number) => report('prompt', height), [report]);
  // The bar pads the home indicator, which the fit already leaves out.
  const reportFooter = (event: LayoutChangeEvent) => report('footer', event.nativeEvent.layout.height - insets.bottom);

  const target = item.target.literal;
  const answer = (correct: boolean) => {
    if (graded.current) return;
    graded.current = true;
    setResult(correct);
    onAnswer({ correct });
  };

  // The gap is periwinkle, and the kanji filled in there turns mint when it was got.
  const hidden = result ? colors.sageText : colors.indigoText;
  const word = (size: number) => (
    <RubyText
      segments={answered ? item.word.furigana : maskKanji(item.word.furigana, target)}
      fontSize={size}
      highlight={answered ? target : MASK}
      highlightColor={hidden}
    />
  );
  const switchTo = (next: ClozeMode) => () => {
    void Haptics.selectionAsync();
    onModeChange(next);
  };

  const change =
    answered || revealed
      ? undefined
      : mode === 'write'
        ? { label: 'Choose', onPress: switchTo('choose') }
        : { label: 'Write it', onPress: switchTo('write') };
  // Writing on a short screen, the canvas needs the instruction's line: the switch shares the Japanese's row.
  const tight = short && mode === 'write';

  const question = (
    <>
      {item.sentence ? (
        <>
          <Text style={[styles.sentence, { color: colors.text }]}>
            {item.sentence.masked.split(MASK).flatMap((part, i) =>
              i === 0
                ? [part]
                : [
                    <Text key={i} style={{ color: hidden }}>
                      {answered ? target : MASK}
                    </Text>,
                    part,
                  ],
            )}
          </Text>
          <Text
            style={[styles.body, { color: colors.textSecondary }]}
            accessibilityLabel={
              item.sentence.englishAi ? `Translated by the AI on the PC, it may be wrong: ${item.sentence.english}` : undefined
            }
          >
            {item.sentence.englishAi ? <Text style={{ color: colors.amberText }}>✦ </Text> : null}
            {item.sentence.english}
          </Text>
          <View>
            {word(Type.xl)}
            <Text style={[styles.detail, { color: colors.textSecondary }]}>{item.word.meaning}</Text>
          </View>
        </>
      ) : (
        <View>
          {word(tight ? Type.xl : TextStyles.jpLead.fontSize)}
          <Text style={[styles.body, { color: colors.textSecondary }]}>{item.word.meaning}</Text>
        </View>
      )}
    </>
  );
  const prompt = tight ? (
    <View style={styles.tightRow}>
      <View style={styles.tightQuestion}>{question}</View>
      {change ? (
        <Pressable
          onPress={change.onPress}
          accessibilityRole="button"
          style={({ pressed }) => [styles.change, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Text style={[styles.changeLabel, { color: colors.indigoText }]}>{change.label}</Text>
        </Pressable>
      ) : null}
    </View>
  ) : (
    <>
      <Instruction text={mode === 'write' ? 'Write the kanji' : 'Choose the kanji'} action={change ?? null} />
      {question}
    </>
  );

  const feedback = answered ? (
    <View style={styles.feedback}>
      <Verdict
        correct={result}
        text={result ? 'Correct' : 'Check the answer'}
        speech={item.sentence ? item.sentence.masked.split(MASK).join(target) : item.word.reading}
      />
      <View style={styles.kanjiRow} accessible>
        <Text style={[styles.literal, { color: colors.text }]}>{target}</Text>
        <Text style={[styles.detail, styles.flex, { color: colors.textSecondary }]}>
          {item.target.meanings.slice(0, 3).join(', ')}
        </Text>
      </View>
    </View>
  ) : null;

  const next = <FilledButton label={last ? 'Finish' : 'Next'} onPress={onNext} />;

  if (mode === 'choose') {
    return (
      <QuestionPage header={header} showEnd={answered} footer={answered ? next : null}>
        {prompt}
        <QuizChoices
          options={item.choices.map((choice) => ({ key: choice, label: choice }))}
          answerKey={target}
          chosenKey={chosen}
          onChoose={(choice) => {
            if (graded.current) return;
            setChosen(choice);
            answer(choice === target);
          }}
          size="large"
        />
        {feedback}
      </QuestionPage>
    );
  }

  return (
    <View style={styles.column}>
      <View style={styles.gutter} onLayout={measure('header')}>{header}</View>

      <ScrollView
        ref={promptScroll}
        style={styles.prompt}
        contentContainerStyle={styles.promptContent}
        onContentSizeChange={(width, height) => {
          reportPrompt(width, height);
          if (answered) promptScroll.current?.scrollToEnd({ animated: false });
        }}
        alwaysBounceVertical={false}
      >
        {prompt}
        {feedback}
      </ScrollView>

      <View style={styles.gutter}>
        <WritingBoard
          key={item.target.id}
          strokePaths={item.target.strokePaths}
          size={canvasSize}
          revealed={revealed}
          locked={revealed}
          onChromeHeight={reportBoard}
          showCount={!short}
        />
      </View>

      <View style={styles.footer} onLayout={reportFooter}>
        <ActionBar>
          {answered ? (
            next
          ) : revealed ? (
            <View style={styles.row}>
              <FilledButton label={RATING_LABELS.again} tone="miss" onPress={() => answer(false)} style={styles.flex} />
              <FilledButton label={RATING_LABELS.good} tone="pass" onPress={() => answer(true)} style={styles.flex} />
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
  // A scroll view only so it can give way on a short screen: it never grows, and may shrink.
  prompt: {
    flexGrow: 0,
    flexShrink: 1,
  },
  promptContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    gap: Spacing.ms,
  },
  tightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  tightQuestion: {
    flex: 1,
    gap: Spacing.sm,
  },
  change: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  changeLabel: {
    ...TextStyles.rowDetail,
    fontWeight: '600',
  },
  sentence: {
    ...TextStyles.jpSentence,
  },
  body: {
    ...TextStyles.body,
  },
  detail: {
    ...TextStyles.rowDetail,
  },
  feedback: {
    gap: Spacing.sm,
  },
  kanjiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.ms,
  },
  literal: {
    ...TextStyles.jpLead,
  },
  footer: {
    marginTop: 'auto',
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  flex: {
    flex: 1,
  },
});
