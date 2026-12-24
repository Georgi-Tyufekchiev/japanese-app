import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RubyText } from '@/components/RubyText';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { FuriganaSegment } from '@/types/kanji';
import { parseRubyText, rubyPlainText } from '@/utils/ruby';

interface BilingualRowProps {
  /** Ruby bracket text ("二時間[にじかん]") or furigana segments. */
  japanese: string | FuriganaSegment[];
  english: string;
  /** Its place in a numbered list, from 1 ("01"). */
  number?: number;
  /** A short fact at the right ("L3"). */
  value?: string;
  /** A control at the right, outside the row's own button (an `AudioButton`). */
  accessory?: ReactNode;
  onPress?: () => void;
  /** No hairline under the last row of a group. */
  last?: boolean;
  accessibilityLabel?: string;
}

/**
 * A row where the Japanese leads: on its own line in Mincho with its furigana, the English under it on the same left
 * edge. The Japanese wraps; it is never cut off.
 */
export function BilingualRow({ japanese, english, number, value, accessory, onPress, last = false, accessibilityLabel }: BilingualRowProps) {
  const { colors } = useTheme();
  const segments = typeof japanese === 'string' ? parseRubyText(japanese) : japanese;
  const label = accessibilityLabel ?? [rubyPlainText(segments), english, value].filter(Boolean).join(', ');
  const chevron = onPress ? <ChevronRight color={colors.textSecondary} size={IconSize.sm} /> : null;
  const main = (
    <>
      {number !== undefined ? (
        <Text style={[styles.number, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
          {String(number).padStart(2, '0')}
        </Text>
      ) : null}
      <View style={styles.text}>
        <RubyText segments={segments} fontSize={Type.xl} />
        <Text style={[styles.english, { color: colors.textSecondary }]}>{english}</Text>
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
    gap: Spacing.xs,
  },
  english: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  value: {
    ...TextStyles.meta,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
