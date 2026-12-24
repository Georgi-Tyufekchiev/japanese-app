import { ChevronDown, ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { FuriganaSegment } from '@/types/kanji';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';

interface BilingualRowProps {
  /** Ruby bracket text ("二時間[にじかん]") or furigana segments; null where there is none ("Command form"). */
  japanese: string | FuriganaSegment[] | null;
  /** May hold ruby bracket text of its own (a reference meaning that names a Japanese word). */
  english: string;
  /** A second line under the English (a pronoun's note), ruby bracket text too. */
  note?: string;
  /** Its place in a numbered list, from 1 ("01"). */
  number?: number;
  /** A short fact at the right ("L3"). */
  value?: string;
  /** A control at the right, outside the row's own button (an `AudioButton`). */
  accessory?: ReactNode;
  onPress?: () => void;
  /** A row that opens and closes: the chevron points down while open. */
  expanded?: boolean;
  /** Its Japanese is quietened to the secondary colour, as its English is (a later lesson than the learner's). */
  dimmed?: boolean;
  /** No hairline under the last row of a group. */
  last?: boolean;
  accessibilityLabel?: string;
}

/**
 * A row where the Japanese leads: on its own line in Mincho with its furigana, the English under it on the same left
 * edge. The Japanese wraps; it is never cut off. A row with no Japanese is its English alone, as a row title.
 */
export function BilingualRow({
  japanese,
  english,
  note,
  number,
  value,
  accessory,
  onPress,
  expanded,
  dimmed = false,
  last = false,
  accessibilityLabel,
}: BilingualRowProps) {
  const { colors } = useTheme();
  const segments = typeof japanese === 'string' ? parseRubyText(japanese) : (japanese ?? []);
  const label = accessibilityLabel ?? [rubyPlainText(segments), stripRuby(english), note && stripRuby(note), value].filter(Boolean).join(', ');
  const Chevron = expanded ? ChevronDown : ChevronRight;
  const chevron = onPress ? <Chevron color={colors.textSecondary} size={IconSize.sm} /> : null;
  const main = (
    <>
      {number !== undefined ? (
        <Text style={[styles.number, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
          {String(number).padStart(2, '0')}
        </Text>
      ) : null}
      <View style={styles.text}>
        {japanese === null ? (
          <RubyNote text={english} style={[styles.alone, { color: dimmed ? colors.textSecondary : colors.text }]} />
        ) : (
          <>
            <RubyText segments={segments} fontSize={Type.xl} color={dimmed ? colors.textSecondary : undefined} />
            <RubyNote text={english} style={[styles.english, { color: colors.textSecondary }]} />
          </>
        )}
        {note ? <RubyNote text={note} style={[styles.note, { color: colors.textSecondary }]} /> : null}
      </View>
      {value ? <Text style={[styles.value, { color: colors.textSecondary }]}>{value}</Text> : null}
    </>
  );
  return (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ expanded }}
          style={({ pressed }) => [styles.main, pressed && styles.pressed]}
        >
          {main}
          {accessory ? null : chevron}
        </Pressable>
      ) : (
        <View style={styles.main} accessible accessibilityLabel={label}>
          {main}
        </View>
      )}
      {accessory}
      {accessory ? chevron : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.ms,
    minHeight: 72,
    paddingVertical: Spacing.ms,
  },
  number: {
    ...TextStyles.rowDetail,
    fontFamily: Fonts.kanji,
    fontVariant: ['tabular-nums'],
    minWidth: Spacing.lg,
    // Beside the Japanese, under its line of readings, not centred on the whole row.
    alignSelf: 'flex-start',
    marginTop: Spacing.md,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  alone: {
    ...TextStyles.rowTitle,
  },
  english: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  note: {
    ...TextStyles.rowDetail,
  },
  value: {
    ...TextStyles.meta,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
