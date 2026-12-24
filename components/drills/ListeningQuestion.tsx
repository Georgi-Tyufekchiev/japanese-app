import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { QuizChoices } from '@/components/QuizChoices';
import { RubyWord, withNa } from '@/components/RubyWord';
import { MaxScale, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { ListeningItem } from '@/types/review';
import { speakJapanese } from '@/utils/speech';

import { Verdict } from './drillPieces';
import { Instruction, QuestionPage, useShortScreen, useWordSize } from './practicePieces';
import { Replay } from './Replay';
import type { QuestionProps } from './question';

/** Speed factor for "Slower" replays. */
const SLOW = 0.6;

/**
 * Listening: the word is spoken as it appears; pick it among four written words. Meanings show under the choices on
 * easy; once answered every choice shows its reading, and the word stands where the replay buttons were.
 */
export function ListeningQuestion({ item, header, last, onAnswer, onNext }: QuestionProps<ListeningItem>) {
  const { colors } = useTheme();
  const [chosen, setChosen] = useState<string | null>(null);
  const picked = useRef(false);
  const answered = chosen !== null;
  const correct = chosen === String(item.word.id);
  const short = useShortScreen();
  const size = useWordSize(withNa(item.word.word, item.word.conjugation), short ? 34 : 44);

  useEffect(() => {
    void speakJapanese(item.word.reading);
  }, [item]);

  const choose = (key: string) => {
    if (picked.current) return;
    picked.current = true;
    setChosen(key);
    onAnswer({ correct: key === String(item.word.id) });
  };

  return (
    <QuestionPage header={header} showEnd={answered} footer={answered ? <FilledButton label={last ? 'Finish' : 'Next'} onPress={onNext} /> : null}>
      <Instruction text="Choose what you hear" />
      <View style={[styles.prompt, short && styles.promptShort]}>
        {answered ? (
          <>
            <RubyWord
              segments={item.word.furigana}
              conjugation={item.word.conjugation}
              fontSize={size}
              maxFontSizeMultiplier={MaxScale.display}
            />
            <Text style={[styles.meaning, { color: colors.textSecondary }]}>{item.word.meaning}</Text>
          </>
        ) : (
          <Replay
            small={short}
            onPlay={() => void speakJapanese(item.word.reading)}
            onSlower={() => void speakJapanese(item.word.reading, { slower: SLOW })}
          />
        )}
      </View>

      <QuizChoices
        options={item.choices.map((word) => ({
          key: String(word.id),
          label: withNa(word.word, word.conjugation),
          detail: answered ? word.reading : item.level === 'easy' ? word.meaning : undefined,
        }))}
        answerKey={String(item.word.id)}
        chosenKey={chosen}
        onChoose={choose}
      />
      {answered ? <Verdict correct={correct} text={correct ? 'Correct' : 'Check the answer'} speech={item.word.reading} /> : null}
    </QuestionPage>
  );
}

const styles = StyleSheet.create({
  // Room for the answered word, so the choices don't move.
  prompt: {
    minHeight: 112,
    justifyContent: 'center',
  },
  promptShort: {
    minHeight: 88,
  },
  meaning: {
    ...TextStyles.body,
  },
});
