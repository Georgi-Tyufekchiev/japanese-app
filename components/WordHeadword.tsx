import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { Fonts, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Word } from '@/types/kanji';
import { adjectiveLinker } from '@/utils/conjugation';
import { displayForm } from '@/utils/grammarNotes';

interface WordHeadwordProps {
  word: Pick<Word, 'word' | 'reading' | 'senses' | 'conjugation'>;
  fontSize?: number;
  style?: StyleProp<TextStyle>;
  /** Shrinks a long headword to fit its line instead of cutting it off (上がったりな). */
  fit?: boolean;
}

/**
 * A word in the form to learn, with what a learner must remember coloured: な-adjectives in full with
 * their な in amber (静かな, 大人な: the な goes before a noun and is not part of the word), and
 * い-adjectives with the い that conjugates in sage (高い). A の-adjective gets its の in the quiet
 * secondary colour (普通の): no accent, since it is a plain particle, not a trap.
 */
export function WordHeadword({ word, fontSize = Type.xl, style, fit }: WordHeadwordProps) {
  const { colors } = useTheme();
  const text = displayForm(word);
  const base = [styles.text, { color: colors.text, fontSize }, style];
  const line = { numberOfLines: 1, adjustsFontSizeToFit: fit, minimumFontScale: fit ? 0.6 : undefined } as const;
  if (word.conjugation === 'adj-na') {
    return (
      <Text style={base} {...line} accessibilityLabel={`${text}, takes な before a noun`}>
        {text}
        <Text style={[styles.suffix, { color: colors.amberText }]}>な</Text>
      </Text>
    );
  }
  if (word.conjugation === 'adj-no') {
    return (
      <Text style={base} {...line} accessibilityLabel={`${text}, takes の before a noun`}>
        {text}
        <Text style={[styles.suffix, { color: colors.textSecondary }]}>{adjectiveLinker(word.conjugation)}</Text>
      </Text>
    );
  }
  if ((word.conjugation === 'adj-i' || word.conjugation === 'adj-ix') && text.endsWith('い')) {
    return (
      <Text style={base} {...line}>
        {text.slice(0, -1)}
        <Text style={{ color: colors.sageText }}>い</Text>
      </Text>
    );
  }
  return (
    <Text style={base} {...line}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: {
    fontFamily: Fonts.ui,
  },
  // The な takes the headword's font (inherited), so a Mincho headword keeps a Mincho な.
  suffix: {},
});
