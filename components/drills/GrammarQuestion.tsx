import { ChevronRight } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { FilledButton } from '@/components/FilledButton';
import { QuizChoices } from '@/components/QuizChoices';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { RubyWord } from '@/components/RubyWord';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { AI_EXAMPLE_LABEL } from '@/utils/exampleRanking';
import { grammarChoiceFurigana, grammarDrillLine, grammarHintFurigana, grammarHintLabel } from '@/utils/grammarDrillView';
import type { GrammarDrillItem } from '@/utils/grammarDrillSession';
import { getPattern, patternTitleParts } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';

import type { QuestionProps } from './question';

/**
 * One item of the lesson grammar drill (docs/grammar-drill.md, UI): the sentence with furigana and its blank, an indigo underlined slot as wide as the answer,
 * the dictionary form as the hint of a form item, the English, and three or four choices with furigana. Once answered:
 * the sentence filled in, read aloud on request, and the pattern's row, which opens its refresher (`onOpenPattern`).
 */
export function GrammarQuestion({
  item,
  header,
  last,
  onAnswer,
  onNext,
  onOpenPattern,
}: QuestionProps<GrammarDrillItem> & { onOpenPattern: (patternId: string) => void }) {
  const { colors } = useTheme();
  const [chosen, setChosen] = useState<string | null>(null);
  const answered = chosen !== null;
  const line = useMemo(() => grammarDrillLine(item, answered), [item, answered]);
  const hint = useMemo(() => grammarHintFurigana(item), [item]);
  const hintLabel = grammarHintLabel(item);
  const options = useMemo(
    () => item.choices.map((choice) => ({ key: choice, label: choice, furigana: grammarChoiceFurigana(item, choice) })),
    [item],
  );
  const pattern = getPattern(item.patternId);
  const title = pattern ? patternTitleParts(pattern.title) : null;

  const choose = (choice: string) => {
    if (answered) return;
    setChosen(choice);
    onAnswer({ correct: choice === item.answer });
  };

  return (
    <View style={styles.column}>
      {header}

      <ScrollView
        style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}
        contentContainerStyle={styles.promptContent}
        alwaysBounceVertical={false}
      >
        <View style={styles.sentenceRow}>
          <RubyText
            segments={line.segments}
            fontSize={Type.xl}
            highlightRange={line.highlight}
            accessibilityLabel={line.spoken}
            style={styles.sentence}
          />
          {answered ? (
            <AudioButton text={item.text} size={IconSize.md} label="Read the sentence aloud" />
          ) : (
            // The speaker's place, kept empty, so the sentence doesn't re-wrap when the answer shows it.
            <View style={styles.audioSlot} />
          )}
        </View>
        {hint ? (
          <View style={styles.hint}>
            {hintLabel ? <Text style={[styles.hintLabel, { color: colors.textSecondary }]}>{hintLabel}</Text> : null}
            <RubyWord segments={hint.segments} conjugation={hint.conjugation} fontSize={Type.lg} />
          </View>
        ) : null}
        {item.english ? (
          <Text
            style={[styles.english, { color: colors.textSecondary }]}
            accessibilityLabel={item.ai ? `${AI_EXAMPLE_LABEL}: ${item.english}` : undefined}
          >
            {item.ai ? <Text style={{ color: colors.amberText }}>✦ </Text> : null}
            {item.english}
          </Text>
        ) : null}
      </ScrollView>

      <QuizChoices
        options={options}
        answerKey={item.answer}
        chosenKey={chosen}
        onChoose={choose}
        variant="kana"
      />

      {answered && pattern && title ? (
        <Pressable
          onPress={() => onOpenPattern(pattern.id)}
          accessibilityRole="button"
          accessibilityLabel={`${stripRuby(pattern.title)}: ${stripRuby(pattern.meaning)}`}
          accessibilityHint="Opens the grammar point"
          style={({ pressed }) => [
            styles.patternRow,
            { borderColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 },
          ]}
        >
          <View style={styles.patternText}>
            <RubyNote
              text={title.pattern ?? pattern.title}
              style={[title.pattern ? styles.patternJapanese : styles.patternLatin, { color: colors.text }]}
            />
            <RubyNote
              text={title.pattern && title.gloss ? `${title.gloss} · ${pattern.meaning}` : pattern.meaning}
              style={[styles.patternMeaning, { color: colors.textSecondary }]}
            />
          </View>
          <ChevronRight color={colors.textSecondary} size={IconSize.md} />
        </Pressable>
      ) : null}

      <View style={styles.footer}>
        {answered ? (
          <FilledButton label={last ? 'Finish' : 'Next'} color={colors.amber} onPress={onNext} chevron />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: {
    flex: 1,
    gap: Spacing.md,
  },
  prompt: {
    flexGrow: 0,
    flexShrink: 1,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  promptContent: {
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  sentenceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  sentence: {
    flex: 1,
  },
  audioSlot: {
    width: IconSize.md + Spacing.xs * 2,
  },
  hint: {
    gap: 2,
  },
  hintLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
  english: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  patternRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  patternText: {
    flex: 1,
    gap: 2,
  },
  patternJapanese: {
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
    lineHeight: 25,
  },
  patternLatin: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    lineHeight: 21,
  },
  patternMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  footer: {
    marginTop: 'auto',
  },
});
