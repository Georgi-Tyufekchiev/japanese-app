import * as Haptics from 'expo-haptics';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { WritingBoard } from '@/components/canvas/WritingBoard';
import { FilledButton } from '@/components/FilledButton';
import { QuizChoices } from '@/components/QuizChoices';
import { RubyText } from '@/components/RubyText';
import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { useCanvasFit } from '@/hooks/useCanvasSize';
import { useTheme } from '@/hooks/useTheme';
import { RATING_LABELS } from '@/services/srs/fsrs';
import type { ClozeItem } from '@/types/review';
import { MASK, maskKanji } from '@/utils/reviewPrompt';

import type { QuestionProps } from './question';

/** Header, prompt and footer around the board in write mode: the estimate until they have been measured. */
const SCREEN_CHROME = 300;
/** Measured around the canvas in write mode; the board reports its own controls. */
const FIT_PARTS = ['header', 'prompt', 'board', 'footer'] as const;
/** The three gaps between header, prompt, board and footer, and the padding under the footer. */
const FIT_SPACING = Spacing.sm * 4;

export type ClozeMode = 'choose' | 'write';

/**
 * Fill the gap: a word or an example sentence with one kanji hidden. Pick it from four, or write it and check it
 * yourself. The hidden kanji's box decides how alike the choices look and how hard the sentence is (`level`). The
 * mode is the screen's, so it stays from one item to the next.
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
  const [chosen, setChosen] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  const [revealed, setRevealed] = useState(false);
  // In write mode the canvas takes what the measured header, prompt, board controls and footer leave (Dynamic Type).
  const { size: canvasSize, measure, report } = useCanvasFit({
    parts: FIT_PARTS,
    spacing: FIT_SPACING,
    estimate: SCREEN_CHROME,
    step: mode,
  });
  const reportBoard = useCallback((height: number) => report('board', height), [report]);
  // The prompt may scroll on a short screen at large text sizes, so its content (not its frame) is measured.
  const reportPrompt = useCallback(
    (_width: number, height: number) => report('prompt', height + StyleSheet.hairlineWidth * 2),
    [report],
  );

  const target = item.target.literal;
  const answer = (correct: boolean) => {
    if (answered) return;
    setAnswered(true);
    onAnswer({ correct });
  };

  return (
    <View style={styles.column}>
      <View onLayout={measure('header')}>{header}</View>

      <ScrollView
        style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}
        contentContainerStyle={styles.promptContent}
        onContentSizeChange={reportPrompt}
        alwaysBounceVertical={false}
      >
        {item.sentence ? (
          <>
            <Text style={[styles.sentence, { color: colors.text }]}>
              {answered
                ? item.sentence.masked.split(MASK).join(target)
                : item.sentence.masked.split(MASK).flatMap((part, i) =>
                    i === 0
                      ? [part]
                      : [
                          <Text key={i} style={{ color: colors.indigoText }}>
                            {MASK}
                          </Text>,
                          part,
                        ],
                  )}
            </Text>
            <Text style={[styles.english, { color: colors.textSecondary }]}>{item.sentence.english}</Text>
            <View style={styles.wordRow}>
              <RubyText
                segments={answered ? item.word.furigana : maskKanji(item.word.furigana, target)}
                fontSize={Type.lg}
                highlight={answered ? target : MASK}
              />
              <Text style={[styles.wordMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
                {item.word.meaning}
              </Text>
            </View>
          </>
        ) : (
          <>
            <RubyText
              segments={answered ? item.word.furigana : maskKanji(item.word.furigana, target)}
              fontSize={Type.xxl}
              highlight={answered ? target : MASK}
            />
            <Text style={[styles.english, { color: colors.textSecondary }]}>{item.word.meaning}</Text>
          </>
        )}
        {answered ? (
          <Text style={[styles.english, { color: colors.textSecondary }]}>
            {target} · {item.target.meanings.slice(0, 3).join(', ')}
          </Text>
        ) : null}
      </ScrollView>

      {mode === 'choose' ? (
        <QuizChoices
          options={item.choices.map((choice) => ({ key: choice, label: choice }))}
          answerKey={target}
          chosenKey={chosen}
          onChoose={(choice) => {
            if (answered) return;
            setChosen(choice);
            answer(choice === target);
          }}
          variant="kanji"
          size="large"
        />
      ) : (
        <WritingBoard
          key={item.target.id}
          strokePaths={item.target.strokePaths}
          size={canvasSize}
          revealed={revealed}
          locked={revealed}
          onChromeHeight={reportBoard}
        />
      )}

      <View style={styles.footer} onLayout={measure('footer')}>
        {answered ? (
          <FilledButton label={last ? 'Finish' : 'Next'} color={colors.amber} onPress={onNext} chevron />
        ) : mode === 'write' && revealed ? (
          <View style={styles.row}>
            <FilledButton label={RATING_LABELS.again} color={colors.vermilion} onPress={() => answer(false)} style={styles.grow} />
            <FilledButton label={RATING_LABELS.good} color={colors.sage} onPress={() => answer(true)} style={styles.grow} />
          </View>
        ) : mode === 'write' ? (
          <View style={styles.row}>
            <FilledButton
              label="Choose"
              variant="outline"
              color={colors.amber}
              onPress={() => {
                void Haptics.selectionAsync();
                onModeChange('choose');
              }}
              style={styles.grow}
            />
            <FilledButton
              label="Reveal"
              color={colors.amber}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setRevealed(true);
              }}
              style={styles.grow}
            />
          </View>
        ) : (
          <FilledButton
            label="Write it"
            variant="outline"
            size="small"
            color={colors.amber}
            onPress={() => {
              void Haptics.selectionAsync();
              onModeChange('write');
            }}
            style={styles.centred}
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
  prompt: {
    flexGrow: 0,
    flexShrink: 1,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  promptContent: {
    padding: Spacing.md,
    gap: Spacing.sm,
    alignItems: 'center',
  },
  sentence: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
    lineHeight: 33,
    textAlign: 'center',
  },
  english: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
    textAlign: 'center',
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  wordMeaning: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    // Optical nudge: sits the meaning on the ruby word's baseline.
    paddingBottom: 3,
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
  centred: {
    alignSelf: 'center',
  },
});
