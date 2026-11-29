import { Circle, CircleCheck } from 'lucide-react-native';
import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { WordBadges } from '@/components/WordBadges';
import { WordHeadword } from '@/components/WordHeadword';
import { Fonts, IconSize, jlptTextColor, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Word } from '@/types/kanji';
import type { WordGroup } from '@/types/words';
import { WORD_GROUP_LABELS, wordGroup } from '@/utils/conjugation';
import { displayForm, usuallyKana, wordBadges } from '@/utils/grammarNotes';
import { posLabels } from '@/utils/partOfSpeech';

type Colors = ReturnType<typeof useTheme>['colors'];

/** Group badge colours: verbs indigo, い-adjectives sage, な-adjectives amber, nouns + する and の-adjectives neutral (vermilion is a miss). */
function groupAccent(group: WordGroup | null, colors: Colors) {
  if (group === 'i-adjective') return { fg: colors.sageText, bg: colors.sageSoft };
  if (group === 'na-adjective') return { fg: colors.amberText, bg: colors.amberSoft };
  if (group === 'suru-noun' || group === 'no-adjective') return { fg: colors.textSecondary, bg: colors.border };
  return { fg: colors.indigoText, bg: colors.indigoSoft };
}

interface WordListRowProps {
  word: Word;
  onPress: (word: Word) => void;
  onLongPress?: (word: Word) => void;
  /** Select mode: ticked or not (a check circle at the start); undefined outside Select mode. */
  selected?: boolean;
  /** A row of a plain list (the Words tab): no box, a hairline under it, the headword in Mincho, the kind as text. */
  flat?: boolean;
  /** Something quiet under the row, inside its hairline (the lesson page's notes example); it handles its own taps. */
  footer?: ReactNode;
}

/**
 * A word in a list (Words tab, custom lists): the headword with its な / い coloured, the reading, the
 * meaning, its group and any exception (ends in い · still な, looks like a ru-verb, irregular).
 */
export const WordListRow = memo(function WordListRow({ word, onPress, onLongPress, selected, flat, footer }: WordListRowProps) {
  const { colors, isDark } = useTheme();
  const group = wordGroup(word.conjugation);
  const accent = groupAccent(group, colors);
  const shown = displayForm(word);
  // Under the headword: the reading, or the kanji spelling when the word is usually written in kana.
  const sub = usuallyKana(word.senses) ? (word.word !== word.reading ? word.word : null) : word.reading;
  const kind = group ? WORD_GROUP_LABELS[group] : posLabels(word.senses[0]?.pos ?? []).slice(0, 1).join('');
  const row = (
    <Pressable
      onPress={() => onPress(word)}
      onLongPress={onLongPress ? () => onLongPress(word) : undefined}
      accessibilityRole="button"
      accessibilityLabel={`${shown}, ${word.reading}, ${word.meaning}${kind ? `, ${kind}` : ''}`}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={({ pressed }) => [
        styles.row,
        flat && styles.flatRow,
        flat && footer ? styles.flatRowWithFooter : null,
        {
          backgroundColor: pressed ? colors.border : selected ? colors.indigoSoft : flat ? 'transparent' : colors.surface,
          borderColor: selected && !flat ? colors.indigo : colors.border,
        },
      ]}
    >
      {selected === undefined ? null : selected ? (
        <CircleCheck color={colors.indigo} fill={colors.indigoSoft} size={IconSize.lg} />
      ) : (
        <Circle color={colors.textSecondary} size={IconSize.lg} />
      )}
      <View style={styles.headword}>
        <WordHeadword word={word} fit={flat} style={flat ? styles.flatHeadword : undefined} />
        {sub ? (
          <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text style={[styles.meaning, { color: colors.text }]} numberOfLines={2}>
          {word.meaning}
        </Text>
        <View style={styles.badges}>
          {kind && flat ? (
            <Text style={[styles.kind, { color: group ? accent.fg : colors.textSecondary }]}>{kind}</Text>
          ) : kind ? (
            <Text style={[styles.badge, { color: accent.fg, backgroundColor: group ? accent.bg : colors.border }]}>
              {kind}
            </Text>
          ) : null}
          {word.vocabJlpt ? (
            <Text style={[styles.jlpt, { color: jlptTextColor(word.vocabJlpt, isDark) }]}>N{word.vocabJlpt}</Text>
          ) : null}
          <WordBadges badges={wordBadges(word)} />
          {word.knowledge === 'known' ? (
            <Text style={[styles.known, { color: colors.sageText }]} accessibilityLabel="Known">
              ✓ known
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
  if (!footer) return row;
  return (
    <View style={flat ? [styles.flatGroup, { borderColor: colors.border }] : undefined}>
      {row}
      {footer}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  flatRow: {
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.sm + 4,
    borderRadius: 0,
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  flatRowWithFooter: {
    borderBottomWidth: 0,
    // The footer carries the group's spacing below, so its tap target is taller.
    paddingBottom: 0,
  },
  flatGroup: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 0,
  },
  headword: {
    width: 112,
  },
  flatHeadword: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    lineHeight: 32,
  },
  kind: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  sub: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  body: {
    flex: 1,
    gap: Spacing.xs,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  badge: {
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  jlpt: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  known: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
});
