import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { RubyText } from '@/components/RubyText';
import { Fonts, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { FuriganaSegment } from '@/types/kanji';
import { adjectiveLinker } from '@/utils/conjugation';

interface RubyWordProps {
  segments: FuriganaSegment[];
  /** The word's conjugation class: な-adjectives and の-adjectives are shown in full, with their な / の (静かな, 普通の). */
  conjugation: string | null;
  fontSize?: number;
  highlight?: string;
  /** The highlighted kanji's colour (a `*Text` shade); RubyText's indigo when omitted. */
  highlightColor?: string;
  hideReadings?: boolean;
  /** Passed to RubyText and to the な. */
  maxFontSizeMultiplier?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * A word with furigana, in the form to learn: a な-adjective gets its な in amber (静かな; the な is
 * added before a noun and is not part of the word), a の-adjective its の in the quiet secondary colour
 * (普通の), an い-adjective already ends in its い.
 */
export function RubyWord({
  segments,
  conjugation,
  fontSize = Type.lg,
  highlight,
  highlightColor,
  hideReadings,
  style,
  maxFontSizeMultiplier,
}: RubyWordProps) {
  const { colors } = useTheme();
  const linker = adjectiveLinker(conjugation);
  if (!linker) {
    return (
      <RubyText
        segments={segments}
        fontSize={fontSize}
        highlight={highlight}
        highlightColor={highlightColor}
        hideReadings={hideReadings}
        style={style}
        maxFontSizeMultiplier={maxFontSizeMultiplier}
      />
    );
  }
  return (
    <View style={[styles.row, style]}>
      <RubyText
        segments={segments}
        fontSize={fontSize}
        highlight={highlight}
        highlightColor={highlightColor}
        hideReadings={hideReadings}
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        // A long word wraps before its な leaves the screen.
        style={styles.word}
      />
      <Text
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={[styles.na, { color: linker === 'な' ? colors.amberText : colors.textSecondary, fontSize, lineHeight: Math.round(fontSize * 1.3) }]}
      >
        {linker}
      </Text>
    </View>
  );
}

/** "静か" -> "静かな", "普通" -> "普通の" for plain text (alerts, choices, lists of missed words). */
export function withNa(text: string, conjugation: string | null): string {
  return `${text}${adjectiveLinker(conjugation)}`;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  word: {
    flexShrink: 1,
  },
  na: {
    fontFamily: Fonts.ui,
  },
});
