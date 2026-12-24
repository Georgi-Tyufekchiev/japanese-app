import { Stack } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Stamp } from '@/components/Celebrate';
import { FilledButton } from '@/components/FilledButton';
import { RubyText } from '@/components/RubyText';
import { Fonts, PRESSED_OPACITY, Radius, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { FuriganaSegment } from '@/types/kanji';
import { sessionStamp } from '@/utils/encouragement';

/** A miss on the summary: plain text, or a kanji or word that opens its page. */
export type SummaryMiss =
  | string
  | {
      key: string;
      /** The kanji, or the word as written. */
      label: string;
      /** A word's reading, under it. */
      detail?: string;
      /** The label with furigana over its kanji (a grammar pattern's title), drawn in its place. */
      furigana?: FuriganaSegment[];
      onPress: () => void;
    };

interface DrillSummaryProps {
  correct: number;
  total: number;
  /** Shown when there were no questions at all. */
  emptyText: string;
  /** What to look at again. */
  missed: readonly SummaryMiss[];
  paddingTop: number;
  paddingBottom?: number;
  /** The colour of Done (and Again): the screen's kind. Indigo by default. */
  accent?: string;
  /** Another round (outline, above Done). */
  onAgain?: () => void;
  onRetry?: () => void;
  onMenu?: () => void;
  onClose: () => void;
}

/** The end of a drill or practice session: the score, the teacher's stamp, the misses to look at again, Again and Done. */
export function DrillSummary({
  correct,
  total,
  emptyText,
  missed,
  paddingTop,
  paddingBottom = 0,
  accent,
  onAgain,
  onRetry,
  onMenu,
  onClose,
}: DrillSummaryProps) {
  const { colors } = useTheme();
  const color = accent ?? colors.indigo;
  const stamp = sessionStamp(correct, total);
  const words = missed.filter((m): m is string => typeof m === 'string');
  const links = missed.filter((m): m is Exclude<SummaryMiss, string> => typeof m !== 'string');
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.summary,
        { paddingTop: paddingTop + Spacing.xl, paddingBottom: paddingBottom + Spacing.xl },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      {total === 0 ? (
        <Text style={[styles.body, { color: colors.textSecondary }]}>{emptyText}</Text>
      ) : (
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {correct} of {total}
        </Text>
      )}
      {stamp ? <Stamp phrase={stamp} /> : null}
      {missed.length > 0 ? (
        <View style={styles.missedBlock}>
          <Text style={[SECTION_TITLE_STYLE, styles.centred, { color: colors.textSecondary }]} accessibilityRole="header">
            Worth another look
          </Text>
          {words.length > 0 ? <Text style={[styles.missed, { color: colors.text }]}>{words.join('  ')}</Text> : null}
          {links.length > 0 ? (
            <View style={styles.chips}>
              {links.map((miss) => (
                <Pressable
                  key={miss.key}
                  onPress={miss.onPress}
                  accessibilityRole="link"
                  accessibilityLabel={miss.detail ? `${miss.label}, ${miss.detail}` : miss.label}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      opacity: pressed ? PRESSED_OPACITY : 1,
                    },
                  ]}
                >
                  {miss.furigana ? (
                    <RubyText segments={miss.furigana} fontSize={Type.xl} />
                  ) : (
                    <Text style={[styles.chipLabel, { color: colors.text }]}>{miss.label}</Text>
                  )}
                  {miss.detail ? (
                    <Text style={[styles.chipDetail, { color: colors.textSecondary }]}>{miss.detail}</Text>
                  ) : null}
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={styles.actions}>
        {onRetry && <FilledButton label="Retry missed questions" variant="outline" color={color} onPress={onRetry} />}
        {onMenu && <FilledButton label="Choose another drill" variant="outline" color={color} onPress={onMenu} />}
        {onAgain && total > 0 ? <FilledButton label="Again" variant="outline" color={color} onPress={onAgain} /> : null}
        <FilledButton label="Done" color={color} onPress={onClose} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  summary: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
  },
  title: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xl,
    lineHeight: 30,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
  missedBlock: {
    gap: Spacing.sm,
  },
  centred: {
    textAlign: 'center',
  },
  missed: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    textAlign: 'center',
    lineHeight: 36,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  chip: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipLabel: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    lineHeight: 30,
  },
  chipDetail: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    lineHeight: 16,
  },
  actions: {
    gap: Spacing.sm,
  },
});
