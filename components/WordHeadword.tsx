import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Word } from '@/types/kanji';
import { displayForm } from '@/utils/grammarNotes';

interface WordHeadwordProps {
  word: Pick<Word, 'word' | 'reading' | 'senses' | 'conjugation'>;
  fontSize?: number;
  style?: StyleProp<TextStyle>;
}

/**
 * A word as it is written, with what a learner must remember coloured: な-adjectives get their な
 * (静か な, 大人 な: the な is not part of the word), and い-adjectives show the い that conjugates (高い).
 */
export function WordHeadword({ word, fontSize = 22, style }: WordHeadwordProps) {
  const { colors } = useTheme();
  const text = displayForm(word);
  const base = [styles.text, { color: colors.text, fontSize }, style];
  if (word.conjugation === 'adj-na') {
    return (
      <Text style={base} numberOfLines={1} accessibilityLabel={`${text}, takes な before a noun`}>
        {text}
        <Text style={[styles.suffix, { color: colors.amber, fontSize: Math.round(fontSize * 0.75) }]}> な</Text>
      </Text>
    );
  }
  if ((word.conjugation === 'adj-i' || word.conjugation === 'adj-ix') && text.endsWith('い')) {
    return (
      <Text style={base} numberOfLines={1}>
        {text.slice(0, -1)}
        <Text style={{ color: colors.sage }}>い</Text>
      </Text>
    );
  }
  return (
    <Text style={base} numberOfLines={1}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: {
    fontFamily: Fonts.ui,
  },
  suffix: {
    fontFamily: Fonts.ui,
  },
});
