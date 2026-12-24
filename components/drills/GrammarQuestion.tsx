import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ActionBar } from '@/components/ActionBar';
import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { RubyText } from '@/components/RubyText';
import { RubyWord } from '@/components/RubyWord';
import { Radius, ReadingColumn, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { FuriganaSegment } from '@/types/kanji';
import { AI_EXAMPLE_LABEL } from '@/utils/exampleRanking';
import { grammarChoiceFurigana, grammarDrillLine, grammarHintFurigana, grammarHintLabel } from '@/utils/grammarDrillView';
import type { GrammarDrillItem } from '@/utils/grammarDrillSession';
import { getPattern } from '@/utils/grammarPatterns';
import { patternHeading } from '@/utils/patternHeadings';
import { stripRuby } from '@/utils/ruby';

import { ChoiceTile, Correction, JapaneseLine, Verdict } from './drillPieces';
import type { QuestionProps } from './question';

/** The sentence's segments before the blank (or its answer), the ones in it, and those after. */
function cut(segments: readonly FuriganaSegment[], { start, end }: { start: number; end: number }) {
  const parts: FuriganaSegment[][] = [[], [], []];
  let at = 0;
  for (const segment of segments) {
    parts[at < start ? 0 : at < end ? 1 : 2].push(segment);
    at += segment.text.length;
  }
  return parts;
}

/**
 * One item of the lesson's sentence drill (docs/grammar-drill.md, UI), laid out as a workbook question: the sentence
 * with furigana and its gap, the dictionary form as a form item's hint, the English, and three or four choices with
 * furigana. One tap answers: the gap is filled, then the verdict, the correction and the pattern's row, which opens
 * its refresher (`onOpenPattern`).
 */
export function GrammarQuestion({
  item,
  header,
  meta,
  last,
  onAnswer,
  onNext,
  onOpenPattern,
}: QuestionProps<GrammarDrillItem> & { meta: string; onOpenPattern: (patternId: string) => void }) {
  const { colors } = useTheme();
  const [chosen, setChosen] = useState<string | null>(null);
  const answered = chosen !== null;
  const correct = chosen === item.answer;
  const line = useMemo(() => grammarDrillLine(item, answered), [item, answered]);
  const [before, blank, after] = cut(line.segments, line.highlight);
  const hint = useMemo(() => grammarHintFurigana(item), [item]);
  const hintLabel = grammarHintLabel(item);
  const options = useMemo(
    () => item.choices.map((choice) => ({ choice, furigana: grammarChoiceFurigana(item, choice) })),
    [item],
  );
  const pattern = getPattern(item.patternId);
  const heading = pattern ? patternHeading(pattern) : null;

  const choose = (choice: string) => {
    if (answered) return;
    setChosen(choice);
    onAnswer({ correct: choice === item.answer });
  };

  /** A choice as written: with its readings, else as plain text, which centres in its tile. */
  const written = (choice: string, color: string) => {
    const furigana = options.find((o) => o.choice === choice)?.furigana;
    return furigana?.some((s) => s.reading)
      ? <RubyText segments={furigana} fontSize={Type.xl} color={color} />
      : <Text style={[styles.japanese, { color }]}>{choice}</Text>;
  };

  return (
    <View style={styles.column}>
      <View style={styles.header}>{header}</View>
      <ScrollView alwaysBounceVertical={false} contentContainerStyle={styles.content}>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>{meta}</Text>
        <Text style={[styles.instruction, { color: colors.text }]}>
          {item.kind === 'particle' ? 'Fill the particle' : 'Choose the form'}
        </Text>
        <JapaneseLine
          label={line.spoken}
          parts={[
            { text: before },
            answered
              ? { text: blank, color: correct ? colors.sageText : colors.indigoText }
              : {
                node: (
                  <View style={[styles.slot, { backgroundColor: colors.indigoSoft, borderBottomColor: colors.indigo }]}>
                    {/* The blank's marks keep the gap as wide as the answer; the line under it is what shows. */}
                    <Text style={[styles.marks, { color: colors.indigoSoft }]}>{blank.map((s) => s.text).join('')}</Text>
                  </View>
                ),
              },
            { text: after },
          ]}
        />
        {hint ? (
          <View style={styles.hint}>
            {hintLabel ? <Text style={[styles.meta, { color: colors.textSecondary }]}>{hintLabel}</Text> : null}
            <RubyWord segments={hint.segments} conjugation={hint.conjugation} fontSize={Type.xl} />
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

        {answered ? (
          <View style={styles.feedback}>
            <Verdict correct={correct} text={correct ? 'Correct' : 'Check the answer'} speech={item.text} />
            {correct ? null : (
              <Correction label={`${chosen}, answer ${item.answer}`}
                from={written(chosen, colors.vermilionText)} to={written(item.answer, colors.sageText)} />
            )}
            {pattern && heading ? (
              <ListRow
                title={heading.english}
                titleNode={heading.japanese ? <RubyText text={heading.japanese} fontSize={Type.xl} /> : undefined}
                detail={heading.japanese ? heading.english : undefined}
                accessibilityLabel={`${stripRuby(pattern.title)}: ${stripRuby(pattern.meaning)}`}
                onPress={() => onOpenPattern(pattern.id)}
                last
              />
            ) : null}
          </View>
        ) : (
          <View style={styles.bank}>
            {options.map(({ choice }) => (
              <ChoiceTile key={choice} label={choice} onPress={() => choose(choice)}>
                {written(choice, colors.text)}
              </ChoiceTile>
            ))}
          </View>
        )}
      </ScrollView>
      {answered ? (
        <ActionBar>
          <FilledButton label={last ? 'Finish' : 'Next'} onPress={onNext} />
        </ActionBar>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1 },
  header: { paddingHorizontal: Spacing.md },
  content: { ...ReadingColumn, paddingHorizontal: Spacing.md, paddingTop: Spacing.ms, paddingBottom: Spacing.lg, gap: Spacing.md },
  meta: { ...TextStyles.meta },
  instruction: { ...TextStyles.title },
  slot: {
    minWidth: 68, minHeight: 44, paddingHorizontal: Spacing.sm, marginHorizontal: Spacing.xs, alignItems: 'center',
    justifyContent: 'flex-end', borderBottomWidth: 2, borderTopLeftRadius: Radius.sm, borderTopRightRadius: Radius.sm,
  },
  marks: { ...TextStyles.jpRow },
  japanese: { ...TextStyles.jpRow },
  hint: { gap: 2, alignItems: 'flex-start' },
  english: { ...TextStyles.body },
  feedback: { gap: Spacing.ms, paddingTop: Spacing.sm },
  bank: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, paddingTop: Spacing.sm },
});
