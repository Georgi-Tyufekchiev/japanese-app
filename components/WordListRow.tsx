import { ChevronRight, Circle, CircleCheck, Check } from 'lucide-react-native';
import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { WordBadges } from '@/components/WordBadges';
import { WordHeadword } from '@/components/WordHeadword';
import { IconSize, jlptTextColor, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Word } from '@/types/kanji';
import { WORD_GROUP_LABELS, wordGroup } from '@/utils/conjugation';
import { displayForm, usuallyKana, wordBadges } from '@/utils/grammarNotes';
import { posLabels } from '@/utils/partOfSpeech';

interface WordListRowProps {
  word: Word;
  onPress: (word: Word) => void;
  onLongPress?: (word: Word) => void;
  /** Select mode: ticked or not (a check circle at the start); undefined outside Select mode. */
  selected?: boolean;
  /** Every row is flat now; callers may still say so. */
  flat?: boolean;
  /** Something quiet under the row, inside its hairline (the lesson page's notes example); it handles its own taps. */
  footer?: ReactNode;
}

/**
 * A word in a list (Words tab, lessons, My words, lists): no box, one hairline under it. The word on its own line in
 * Mincho with its furigana (な / の shown, the い of an い-adjective in sage), the meaning under it on the same edge, then
 * one quiet line: kanji spelling (words usually in kana), kind, level, exceptions and whether it is known.
 * Nothing is cut off.
 */
export const WordListRow = memo(function WordListRow({ word, onPress, onLongPress, selected, footer }: WordListRowProps) {
  const { colors, isDark } = useTheme();
  const group = wordGroup(word.conjugation);
  const shown = displayForm(word);
  const spelling = usuallyKana(word.senses) && word.word !== word.reading ? word.word : null;
  const kind = group ? WORD_GROUP_LABELS[group] : posLabels(word.senses[0]?.pos ?? []).slice(0, 1).join('');
  const known = word.knowledge === 'known';
  const row = (
    <Pressable
      onPress={() => onPress(word)}
      onLongPress={onLongPress ? () => onLongPress(word) : undefined}
      accessibilityRole="button"
      accessibilityLabel={`${shown}, ${word.reading}, ${word.meaning}${kind ? `, ${kind}` : ''}${known ? ', known' : ''}`}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {selected === undefined ? null : selected ? (
        <CircleCheck color={colors.indigo} fill={colors.indigoSoft} size={IconSize.lg} />
      ) : (
        <Circle color={colors.textSecondary} size={IconSize.lg} />
      )}
      <View style={styles.text}>
        <WordHeadword word={word} ruby />
        <Text style={[styles.meaning, { color: colors.textSecondary }]}>{word.meaning}</Text>
        <View style={styles.meta}>
          {spelling ? <Text style={[styles.fact, { color: colors.textSecondary }]}>{spelling}</Text> : null}
          {kind ? <Text style={[styles.fact, { color: colors.textSecondary }]}>{kind}</Text> : null}
          {word.vocabJlpt ? (
            <Text style={[styles.fact, { color: jlptTextColor(word.vocabJlpt, isDark) }]}>N{word.vocabJlpt}</Text>
          ) : null}
          <WordBadges badges={wordBadges(word)} />
          {known ? (
            <View style={styles.known}>
              <Check color={colors.sageText} size={Type.sm} strokeWidth={3} />
              <Text style={[styles.fact, { color: colors.sageText }]}>Known</Text>
            </View>
          ) : null}
        </View>
      </View>
      {selected === undefined ? <ChevronRight color={colors.textSecondary} size={IconSize.sm} /> : null}
    </Pressable>
  );
  return (
    <View style={[styles.group, { borderBottomColor: colors.border }]}>
      {row}
      {footer}
    </View>
  );
});

const styles = StyleSheet.create({
  group: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.ms,
    minHeight: 72,
    paddingVertical: Spacing.ms,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  meaning: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.ms,
  },
  fact: {
    ...TextStyles.meta,
  },
  known: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
});
