import { useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { QuizChoices } from '@/components/QuizChoices';
import { RubyWord, withNa } from '@/components/RubyWord';
import { MaxScale, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { ReadingItem } from '@/types/review';
import { speakAutomatically } from '@/utils/speech';

import { Verdict } from './drillPieces';
import { Instruction, QuestionPage, useShortScreen, useWordSize } from './practicePieces';
import type { QuestionProps } from './question';

/**
 * Readings: a word written in kanji; choose how it is read. The meaning shows until answered except on hard (the
 * word's weakest kanji is Strong or Mastered); the answer is then spoken, and the word takes its furigana where it
 * stands.
 */
export function ReadingQuestion({ item, header, last, onAnswer, onNext }: QuestionProps<ReadingItem>) {
  const { colors } = useTheme();
  const [chosen, setChosen] = useState<string | null>(null);
  const picked = useRef(false);
  const answered = chosen !== null;
  const correct = chosen === item.word.reading;
  const short = useShortScreen();
  const size = useWordSize(withNa(item.word.word, item.word.conjugation), short ? 44 : 56);

  const choose = (reading: string) => {
    if (picked.current) return;
    picked.current = true;
    setChosen(reading);
    onAnswer({ correct: reading === item.word.reading });
    speakAutomatically(item.word.reading);
  };

  return (
    <QuestionPage header={header} showEnd={answered} footer={answered ? <FilledButton label={last ? 'Finish' : 'Next'} onPress={onNext} /> : null}>
      <Instruction text="Choose the reading" />
      <RubyWord
        segments={answered ? item.word.furigana : [{ text: item.word.word }]}
        conjugation={item.word.conjugation}
        fontSize={size}
        maxFontSizeMultiplier={MaxScale.display}
      />
      {/* A line is kept on hard, so the choices don't move when the meaning appears. */}
      <Text style={[styles.meaning, { color: colors.textSecondary }]}>
        {item.level !== 'hard' || answered ? item.word.meaning : ' '}
      </Text>
      <QuizChoices
        options={item.choices.map((reading) => ({
          key: reading,
          label: item.choicesNa ? withNa(reading, item.word.conjugation) : reading,
        }))}
        answerKey={item.word.reading}
        chosenKey={chosen}
        onChoose={choose}
      />
      {answered ? <Verdict correct={correct} text={correct ? 'Correct' : 'Check the answer'} speech={item.word.reading} /> : null}
    </QuestionPage>
  );
}

const styles = StyleSheet.create({
  meaning: {
    ...TextStyles.body,
  },
});
