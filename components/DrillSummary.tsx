import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Stamp } from '@/components/Celebrate';
import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { RubyText } from '@/components/RubyText';
import { SectionTitle } from '@/components/SectionTitle';
import { ReadingColumn, Spacing, TextStyles, Type } from '@/constants/theme';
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
  /** A heading over the stamp ("Session complete"). */
  title?: string;
  /** Drawn in place of "7 of 10" (a flashcard session's two figures). */
  score?: ReactNode;
  /** More under the misses (the week ahead, Keep going). */
  children?: ReactNode;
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
  /** The closing button's words, when it goes somewhere ("Continue to flashcards"). */
  closeLabel?: string;
  /** A plain "Done" under a closing button that goes on: ends here instead. */
  onDone?: () => void;
}

/**
 * The end of a drill or practice session: the teacher's stamp, the score, the misses as rows, and the actions at the
 * foot. With misses to retry, Retry is the primary and Done the lighter one; otherwise Done leads. Another round and
 * another drill are links.
 */
export function DrillSummary({
  title,
  score,
  children,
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
  closeLabel = 'Done',
  onDone,
}: DrillSummaryProps) {
  const { colors } = useTheme();
  const stamp = sessionStamp(correct, total);
  const words = missed.filter((m): m is string => typeof m === 'string');
  const links = missed.filter((m): m is Exclude<SummaryMiss, string> => typeof m !== 'string');
  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: paddingTop + Spacing.xl }]}>
        {title ? (
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
        {stamp ? <Stamp phrase={stamp} /> : null}
        {total === 0 ? (
          emptyText ? <Text style={[styles.empty, { color: colors.textSecondary }]}>{emptyText}</Text> : null
        ) : (score ?? (
          <Text
            style={[styles.score, { color: colors.text }]}
            accessibilityRole="header"
            accessibilityLabel={`${correct} of ${total}`}
          >
            {correct}
            <Text style={[styles.of, { color: colors.textSecondary }]}> of {total}</Text>
          </Text>
        ))}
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
        {children}
      </ScrollView>
      <View style={[styles.actions, { paddingBottom: Math.max(paddingBottom, Spacing.xl) }]}>
        {onRetry ? <FilledButton label="Retry missed questions" onPress={onRetry} /> : null}
        <FilledButton label={closeLabel} variant={onRetry ? 'outline' : 'filled'} onPress={onClose} />
        {onDone ? <FilledButton label="Done" variant="plain" onPress={onDone} /> : null}
        {(onAgain && total > 0) || onMenu ? (
          <View style={styles.links}>
            {onAgain && total > 0 ? <FilledButton label="Another round" variant="plain" size="small" onPress={onAgain} /> : null}
            {onMenu ? <FilledButton label="Other ways to practise" variant="plain" size="small" onPress={onMenu} /> : null}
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
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
    gap: Spacing.lg,
  },
  title: {
    ...TextStyles.title,
    textAlign: 'center',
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
