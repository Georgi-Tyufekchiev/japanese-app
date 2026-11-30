import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { Fonts, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';
import { hasRuby, noteGroups, type NoteAtom } from '@/utils/rubyNote';

/** The reading's share of the text size, and the smallest reading drawn. */
const READING_SCALE = 0.55;
const READING_FLOOR = 10;
/** A space between two words, as a share of the text size. */
const SPACE_SCALE = 0.28;
/** The style properties that belong to the text, not to the row around it. */
const TEXT_PROPS = new Set(['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant', 'lineHeight', 'color', 'letterSpacing', 'textAlign']);

interface RubyNoteProps {
  /** The note in ruby bracket syntax (`何[なに]も`); text with no brackets is drawn as a plain `Text`. */
  text: string;
  /**
   * The note's text style, as for a `Text` (font, size, line height, colour); the rest (margin, flex…) goes to the
   * row that holds it. Size defaults to `Type.sm`, the family to `Fonts.latin` (Japanese falls back to Hiragino
   * as in any other note), the colour to `colors.text`.
   */
  style?: StyleProp<TextStyle>;
  /** The readings' colour; `colors.textSecondary` when omitted. */
  readingColor?: string;
  /** Caps Dynamic Type for the text and the readings alike (so the two keep their ratio); no cap when omitted. */
  maxFontSizeMultiplier?: number;
}

/**
 * A note or label that mixes English and Japanese, with furigana over the kanji that have a reading in the text
 * (`RubyText` is for Japanese lines: it splits everything into single characters, which breaks English words). English
 * wraps at its spaces, Japanese at any character, an opening bracket stays with what it opens and a closing mark with
 * what it closes (utils/rubyNote.ts); an annotated base reserves its reading's height above it and everything shares
 * the bottom edge, so one line's baselines agree. Readings and text scale with Dynamic Type together. A line with no
 * reading is as tall as one without (only the units with a reading are taller).
 *
 * With no brackets in the text it renders one plain `Text`, so it can replace one before the readings are added.
 * It is not for text that is truncated (`numberOfLines`): a list row shows `stripRuby(text)` instead.
 */
export function RubyNote({ text, style, readingColor, maxFontSizeMultiplier }: RubyNoteProps) {
  const { colors } = useTheme();
  const segments = parseRubyText(text);
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  if (!hasRuby(segments)) {
    return (
      <Text style={[{ color: colors.text }, style]} maxFontSizeMultiplier={maxFontSizeMultiplier}>
        {stripRuby(text)}
      </Text>
    );
  }

  // The text's own properties go to every unit; the rest (margins, flex, width…) to the row.
  const {
    fontFamily = Fonts.latin,
    fontSize = Type.sm,
    fontWeight,
    lineHeight = Math.round(fontSize * 1.5),
    color = colors.text,
    letterSpacing,
  } = flat;
  const layout = Object.fromEntries(Object.entries(flat).filter(([key]) => !TEXT_PROPS.has(key))) as ViewStyle;
  const readingSize = Math.max(READING_FLOOR, Math.round(fontSize * READING_SCALE));
  const textStyle: TextStyle = { fontFamily, fontSize, fontWeight, lineHeight, color, letterSpacing };
  const readingStyle: TextStyle = {
    fontFamily: Fonts.ui,
    fontSize: readingSize,
    lineHeight: Math.round(readingSize * 1.25),
    color: readingColor ?? colors.textSecondary,
  };
  const gap = Math.round(fontSize * SPACE_SCALE);

  const unit = (atom: NoteAtom, key: number, trailing: number) => {
    const marginRight = trailing > 0 ? { marginRight: trailing } : null;
    if (atom.reading === undefined) {
      return (
        <Text key={key} style={[textStyle, marginRight]} maxFontSizeMultiplier={maxFontSizeMultiplier}>
          {atom.text}
        </Text>
      );
    }
    return (
      <View key={key} style={[styles.unit, marginRight]}>
        <Text style={readingStyle} maxFontSizeMultiplier={maxFontSizeMultiplier}>
          {atom.reading}
        </Text>
        <Text style={textStyle} maxFontSizeMultiplier={maxFontSizeMultiplier}>
          {atom.text}
        </Text>
      </View>
    );
  };

  return (
    <View accessible accessibilityRole="text" accessibilityLabel={rubyPlainText(segments)} style={[styles.row, layout]}>
      {noteGroups(segments).map((group, index) =>
        group.atoms.length === 1 ? (
          unit(group.atoms[0], index, group.space ? gap : 0)
        ) : (
          <View key={index} style={[styles.group, group.space && { marginRight: gap }]}>
            {group.atoms.map((atom, i) => unit(atom, i, 0))}
          </View>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
  },
  group: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  unit: {
    alignItems: 'center',
  },
});
