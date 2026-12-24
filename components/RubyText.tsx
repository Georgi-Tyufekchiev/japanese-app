import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Fonts, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { FuriganaSegment } from '@/types/kanji';
import { parseRubyText, rubyPlainText } from '@/utils/ruby';

type RubyTextProps = {
  fontSize?: number;
  /** Hide readings while keeping the layout (e.g. for self-testing). */
  hideReadings?: boolean;
  /** Characters to emphasise (e.g. the cloze target or the kanji being studied). */
  highlight?: string;
  /** Spans of the plain text to emphasise, in UTF-16 units (a grammar drill's blank, wherever its characters recur). */
  highlightRange?: Span | readonly Span[];
  /** The base text's colour; `colors.text` when omitted. */
  color?: string;
  /** The emphasised units' colour (a `*Text` shade); `indigoText` when omitted. */
  highlightColor?: string;
  /** What VoiceOver reads instead of the text with its readings (a blank read as "blank"). */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  /** Caps Dynamic Type for the base text and the furigana alike (so the two keep their ratio); no cap when omitted. */
  maxFontSizeMultiplier?: number;
} & ({ segments: FuriganaSegment[]; text?: never } | { text: string; segments?: never });

interface Span {
  start: number;
  end: number;
}

interface Unit {
  base: string;
  reading: string;
  /** Where the unit starts in the plain text, in UTF-16 units. */
  at: number;
}

// Japanese line breaking: these never start a line (closing marks, small kana, ー), and the opening ones never end one.
const NEVER_FIRST = /^[)\]}）］｝」』】〉》、。，．,.!?！？…ー々ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ]/u;
const NEVER_LAST = /[([{（［｛「『【〈《]$/u;

/**
 * Renders Japanese with furigana centred above each annotated base. Accepts dictionary furigana
 * segments or ruby bracket text (私[わたし]は…). Unannotated text is split per character so long
 * sentences wrap naturally, and every unit reserves the reading line so baselines stay aligned.
 */
export function RubyText({
  segments,
  text,
  fontSize = Type.lg,
  hideReadings = false,
  highlight,
  highlightRange,
  color,
  highlightColor,
  accessibilityLabel,
  style,
  maxFontSizeMultiplier,
}: RubyTextProps) {
  const { colors } = useTheme();
  const parsed = segments ?? parseRubyText(text ?? '');
  // Units that wrap together: usually one, or a character with the marks that may not leave it.
  const groups: Unit[][] = [];
  let at = 0;
  for (const segment of parsed) {
    // An annotated base is one unit; plain text a unit per character, so long sentences wrap.
    for (const base of segment.reading !== undefined ? [segment.text] : Array.from(segment.text)) {
      const unit = { base, reading: segment.reading ?? '', at };
      const last = groups.at(-1);
      if (last && (NEVER_FIRST.test(base) || NEVER_LAST.test(last[last.length - 1].base))) last.push(unit);
      else groups.push([unit]);
      at += base.length;
    }
  }
  const spans = highlightRange === undefined ? [] : 'start' in highlightRange ? [highlightRange] : highlightRange;
  const readingSize = Math.max(9, Math.round(fontSize * 0.5));
  const spoken = parsed.map((s) => (s.reading ? `${s.text} (${s.reading})` : s.text)).join('');

  const draw = (unit: Unit) => {
    const emphasised =
      (highlight !== undefined && Array.from(unit.base).some((ch) => highlight.includes(ch))) ||
      spans.some((s) => unit.at < s.end && unit.at + unit.base.length > s.start);
    return (
      <View key={unit.at} style={styles.unit}>
        <Text
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={[
            styles.reading,
            { fontSize: readingSize, lineHeight: readingSize * 1.25, color: colors.textSecondary },
            hideReadings && styles.hidden,
          ]}
        >
          {unit.reading || ' '}
        </Text>
        <Text
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={[
            styles.base,
            { fontSize, lineHeight: fontSize * 1.3, color: emphasised ? (highlightColor ?? colors.indigoText) : (color ?? colors.text) },
          ]}
        >
          {unit.base}
        </Text>
      </View>
    );
  };

  return (
    <View style={[styles.row, style]} accessible accessibilityLabel={accessibilityLabel ?? (spoken || rubyPlainText(parsed))}>
      {groups.map((group) =>
        group.length === 1 ? (
          draw(group[0])
        ) : (
          <View key={`group ${group[0].at}`} style={styles.group}>
            {group.map(draw)}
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
  reading: {
    fontFamily: Fonts.ui,
  },
  base: {
    fontFamily: Fonts.kanji,
  },
  hidden: {
    opacity: 0,
  },
});
