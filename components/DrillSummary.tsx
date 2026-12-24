import { Stack } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Stamp } from '@/components/Celebrate';
import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { RubyText } from '@/components/RubyText';
import { SectionTitle } from '@/components/SectionTitle';
import { Spacing, TextStyles, Type } from '@/constants/theme';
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
  /** Another round. */
  onAgain?: () => void;
  onRetry?: () => void;
  onMenu?: () => void;
  onClose: () => void;
}

/**
 * The end of a drill or practice session: the teacher's stamp, the score, the misses as rows, and the actions at the
 * foot. With misses to retry, Retry is the primary and Done the lighter one; otherwise Done leads. Another round and
 * another drill are links.
 */
export function DrillSummary({
  correct,
  total,
  emptyText,
  missed,
  paddingTop,
  paddingBottom = 0,
  onAgain,
  onRetry,
  onMenu,
  onClose,
}: DrillSummaryProps) {
  const { colors } = useTheme();
  const stamp = sessionStamp(correct, total);
  const words = missed.filter((m): m is string => typeof m === 'string');
  const links = missed.filter((m): m is Exclude<SummaryMiss, string> => typeof m !== 'string');
  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: paddingTop + Spacing.xl }]}>
        {stamp ? <Stamp phrase={stamp} /> : null}
        {total === 0 ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>{emptyText}</Text>
        ) : (
          <Text
            style={[styles.score, { color: colors.text }]}
            accessibilityRole="header"
            accessibilityLabel={`${correct} of ${total}`}
          >
            {correct}
            <Text style={[styles.of, { color: colors.textSecondary }]}> of {total}</Text>
          </Text>
        )}
        {missed.length > 0 ? (
          <View>
            <SectionTitle>Worth another look</SectionTitle>
            {words.length > 0 ? <Text style={[styles.words, { color: colors.text }]}>{words.join('  ')}</Text> : null}
            {links.map((miss, i) => (
              <ListRow
                key={miss.key}
                title={miss.label}
                titleNode={
                  miss.furigana ? (
                    <RubyText segments={miss.furigana} fontSize={Type.xl} />
                  ) : (
                    <Text style={[styles.label, { color: colors.text }]}>{miss.label}</Text>
                  )
                }
                detail={miss.detail}
                onPress={miss.onPress}
                accessibilityRole="link"
                accessibilityLabel={miss.detail ? `${miss.label}, ${miss.detail}` : miss.label}
                last={i === links.length - 1}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>
      <View style={[styles.actions, { paddingBottom: Math.max(paddingBottom, Spacing.xl) }]}>
        {onRetry ? <FilledButton label="Retry missed questions" onPress={onRetry} /> : null}
        <FilledButton label="Done" variant={onRetry ? 'outline' : 'filled'} onPress={onClose} />
        {(onAgain && total > 0) || onMenu ? (
          <View style={styles.links}>
            {onAgain && total > 0 ? <FilledButton label="Again" variant="plain" size="small" onPress={onAgain} /> : null}
            {onMenu ? <FilledButton label="Choose another drill" variant="plain" size="small" onPress={onMenu} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
    gap: Spacing.lg,
  },
  score: {
    ...TextStyles.numeral,
    textAlign: 'center',
  },
  of: {
    ...TextStyles.body,
    fontFamily: TextStyles.numeral.fontFamily,
    fontSize: Type.lg,
  },
  empty: {
    ...TextStyles.body,
    textAlign: 'center',
  },
  words: {
    ...TextStyles.jpSentence,
  },
  label: {
    ...TextStyles.jpRow,
  },
  actions: {
    paddingTop: Spacing.ms,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: Spacing.md,
  },
});
