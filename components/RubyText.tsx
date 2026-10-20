import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { FuriganaSegment } from '@/types/kanji';
import { parseRubyText, rubyPlainText } from '@/utils/ruby';

type RubyTextProps = {
  fontSize?: number;
  /** Hide readings while keeping the layout (e.g. for self-testing). */
  hideReadings?: boolean;
  /** Characters to emphasise (e.g. the cloze target or the kanji being studied). */
  highlight?: string;
  style?: StyleProp<ViewStyle>;
} & ({ segments: FuriganaSegment[]; text?: never } | { text: string; segments?: never });

interface Unit {
  base: string;
  reading: string;
}

/**
 * Renders Japanese with furigana centred above each annotated base. Accepts dictionary furigana
 * segments or ruby bracket text (私[わたし]は…). Unannotated text is split per character so long
 * sentences wrap naturally, and every unit reserves the reading line so baselines stay aligned.
 */
export function RubyText({ segments, text, fontSize = 20, hideReadings = false, highlight, style }: RubyTextProps) {
  const { colors } = useTheme();
  const parsed = segments ?? parseRubyText(text ?? '');
  const units: Unit[] = parsed.flatMap((segment) =>
    segment.reading !== undefined
      ? [{ base: segment.text, reading: segment.reading }]
      : Array.from(segment.text).map((ch) => ({ base: ch, reading: '' })),
  );
  const readingSize = Math.max(9, Math.round(fontSize * 0.5));
  const spoken = parsed.map((s) => (s.reading ? `${s.text} (${s.reading})` : s.text)).join('');

  return (
    <View style={[styles.row, style]} accessible accessibilityLabel={spoken || rubyPlainText(parsed)}>
      {units.map((unit, index) => {
        const emphasised = highlight !== undefined && Array.from(unit.base).some((ch) => highlight.includes(ch));
        return (
          <View key={index} style={styles.unit}>
            <Text
              style={[
                styles.reading,
                { fontSize: readingSize, lineHeight: readingSize * 1.25, color: colors.textSecondary },
                hideReadings && styles.hidden,
              ]}
            >
              {unit.reading || ' '}
            </Text>
            <Text
              style={[
                styles.base,
                { fontSize, lineHeight: fontSize * 1.3, color: emphasised ? colors.indigo : colors.text },
              ]}
            >
              {unit.base}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
