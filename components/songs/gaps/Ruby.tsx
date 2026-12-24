import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { Fonts, Type } from '@/constants/theme';
import type { FuriganaPart } from '@/utils/reelsFeed';

import { R } from './palette';

/** The parts of a word to draw: its furigana, or the plain surface; a kanji word that only has a reading is one part. */
export function rubyParts(word: { surface: string; reading?: string | null; furigana?: readonly FuriganaPart[] | null }): readonly FuriganaPart[] {
  if (word.furigana && word.furigana.length > 0) return word.furigana;
  return [{ text: word.surface, reading: word.reading && /[\u3400-\u9fff]/.test(word.surface) ? word.reading : null }];
}

interface RubyProps {
  parts: readonly FuriganaPart[];
  /** The size of the letters (the reading is under half of it). */
  size: number;
  /** Show the readings. */
  readings: boolean;
  /** Keep the row for the readings even when this word has none, so neighbours stand on one baseline. */
  reserve?: boolean;
  color?: string;
  bold?: boolean;
  style?: TextStyle;
}

/** A word with its furigana over it, part by part: Mincho, the reading in the sans. */
export function Ruby({ parts, size, readings, reserve = readings, color = R.text, bold = true, style }: RubyProps) {
  const readingSize = Math.max(Type.xs, Math.round(size * 0.42));
  return (
    <View style={styles.units}>
      {parts.map((part, n) => (
        <View key={n} style={styles.unit}>
          {reserve ? (
            <Text
              maxFontSizeMultiplier={1.2}
              style={[styles.reading, { fontSize: readingSize, lineHeight: Math.round(readingSize * 1.3), color }]}
            >
              {readings && part.reading ? part.reading : ' '}
            </Text>
          ) : null}
          <Text
            maxFontSizeMultiplier={1.2}
            style={[bold ? styles.baseBold : styles.base, { fontSize: size, lineHeight: Math.round(size * 1.3), color }, style]}
          >
            {part.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The height of the row the readings take over letters of `size`. */
export const readingRowHeight = (size: number): number => Math.round(Math.max(Type.xs, Math.round(size * 0.42)) * 1.3);

const styles = StyleSheet.create({
  units: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  unit: {
    alignItems: 'center',
  },
  reading: {
    fontFamily: Fonts.ui,
  },
  baseBold: {
    fontFamily: Fonts.kanjiBold,
  },
  base: {
    fontFamily: Fonts.kanji,
  },
});
