import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { FilledButton } from '@/components/FilledButton';
import { QuizChoices } from '@/components/QuizChoices';
import { RubyWord, withNa } from '@/components/RubyWord';
import { Fonts, IconSize, MaxScale, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { ReadingItem } from '@/types/review';
import { speakJapanese } from '@/utils/speech';

import type { QuestionProps } from './question';

/**
 * Readings: a word written in kanji; choose how it is read. The meaning shows until answered except on hard (the
 * word's weakest kanji is Strong or Mastered); the answer is then spoken, with its furigana.
 */
export function ReadingQuestion({ item, header, last, onAnswer, onNext }: QuestionProps<ReadingItem>) {
  const { colors } = useTheme();
  const [chosen, setChosen] = useState<string | null>(null);
  const answered = chosen !== null;

  const choose = (reading: string) => {
    if (answered) return;
    setChosen(reading);
    onAnswer({ correct: reading === item.word.reading });
    void speakJapanese(item.word.reading);
  };

  return (
    <View style={styles.column}>
      {header}
      <View style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {answered ? (
          <View style={styles.answerRow}>
            <RubyWord segments={item.word.furigana} conjugation={item.word.conjugation} fontSize={44} />
            <AudioButton text={item.word.reading} size={IconSize.lg} />
          </View>
        ) : (
          <Text style={[styles.word, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
            {item.word.word}
            {item.word.conjugation === 'adj-na' ? <Text style={{ color: colors.amberText }}>な</Text> : null}
            {item.word.conjugation === 'adj-no' ? <Text style={{ color: colors.textSecondary }}>の</Text> : null}
          </Text>
        )}
        {item.level !== 'hard' || answered ? (
          <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={2}>
            {item.word.meaning}
          </Text>
        ) : null}
      </View>

      <QuizChoices
        options={item.choices.map((reading) => ({
          key: reading,
          label: item.choicesNa ? withNa(reading, item.word.conjugation) : reading,
        }))}
        answerKey={item.word.reading}
        chosenKey={chosen}
        onChoose={choose}
        variant="kana"
      />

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
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.lg,
    gap: Spacing.sm,
    alignItems: 'center',
    minHeight: 180,
    justifyContent: 'center',
  },
  answerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  word: {
    fontFamily: Fonts.kanji,
    fontSize: 56,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
  footer: {
    marginTop: 'auto',
  },
});
