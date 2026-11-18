import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { RubyText } from '@/components/RubyText';
import { Fonts, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { FuriganaSegment } from '@/types/kanji';

interface RubyWordProps {
  segments: FuriganaSegment[];
  /** The word's conjugation class: な-adjectives are shown in full, with their な (静かな). */
  conjugation: string | null;
  fontSize?: number;
  highlight?: string;
  hideReadings?: boolean;
  /** Passed to RubyText and to the な. */
  maxFontSizeMultiplier?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * A word with furigana, in the form to learn: a な-adjective gets its な in amber (静かな; the な is
 * added before a noun and is not part of the word), an い-adjective already ends in its い.
 */
export function RubyWord({ segments, conjugation, fontSize = Type.lg, highlight, hideReadings, style, maxFontSizeMultiplier }: RubyWordProps) {
  const { colors } = useTheme();
  if (conjugation !== 'adj-na') {
    return <RubyText segments={segments} fontSize={fontSize} highlight={highlight} hideReadings={hideReadings} style={style} maxFontSizeMultiplier={maxFontSizeMultiplier} />;
  }
  return (
    <View style={[styles.row, style]}>
      <RubyText segments={segments} fontSize={fontSize} highlight={highlight} hideReadings={hideReadings} maxFontSizeMultiplier={maxFontSizeMultiplier} />
      <Text
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={[styles.na, { color: colors.amberText, fontSize, lineHeight: Math.round(fontSize * 1.3) }]}
      >
        な
      </Text>
    </View>
  );
}

/** "静か" -> "静かな" for plain text (alerts, choices, lists of missed words). */
export function withNa(text: string, conjugation: string | null): string {
  return conjugation === 'adj-na' ? `${text}な` : text;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  na: {
    fontFamily: Fonts.ui,
  },
});
