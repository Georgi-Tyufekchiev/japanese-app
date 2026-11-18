import { Pressable, StyleSheet, Text, View } from 'react-native';

import { withNa } from '@/components/RubyWord';
import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { RelatedWord, WordMeaning, WordRelationSummary } from '@/types/kanji';

interface WordRelationsProps {
  meanings: WordMeaning[];
  onOpenWord: (word: RelatedWord) => void;
}

/** Synonyms (≈) and antonyms (↔) of a word, one block per meaning. */
export function WordRelations({ meanings, onOpenWord }: WordRelationsProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.list}>
      {meanings.map((meaning, index) => (
        <View
          key={index}
          style={[styles.meaning, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}
        >
          <Text style={[styles.gloss, { color: colors.textSecondary }]} numberOfLines={3}>
            {meaning.gloss}
          </Text>
          {meaning.synonyms.length > 0 ? (
            <RelationRow symbol="≈" label="Similar" words={meaning.synonyms} onOpenWord={onOpenWord} />
          ) : null}
          {meaning.antonyms.length > 0 ? (
            <RelationRow symbol="↔" label="Opposite" words={meaning.antonyms} onOpenWord={onOpenWord} opposite />
          ) : null}
        </View>
      ))}
    </View>
  );
}

interface KanjiWordRelationsProps {
  entries: WordRelationSummary[];
  onOpenWord: (word: RelatedWord) => void;
}

/** For the kanji page: each of the kanji's words with its opposites (↔) and similar words (≈). */
export function KanjiWordRelations({ entries, onOpenWord }: KanjiWordRelationsProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.list}>
      {entries.map((entry, index) => (
        <View
          key={entry.word.id}
          style={[styles.meaning, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}
        >
          <Pressable
            onPress={() => onOpenWord(entry.word)}
            accessibilityRole="button"
            accessibilityLabel={`${entry.word.word}, ${entry.word.reading}, ${entry.word.meaning}`}
            style={({ pressed }) => [styles.entryWord, { opacity: pressed ? 0.5 : 1 }]}
          >
            <Text style={[styles.entryText, { color: colors.text }]}>{withNa(entry.word.word, entry.word.conjugation)}</Text>
            <Text style={[styles.entryMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
              {entry.word.reading !== entry.word.word ? `${entry.word.reading} · ` : ''}
              {entry.word.meaning}
            </Text>
          </Pressable>
          {entry.antonyms.length > 0 ? (
            <RelationRow symbol="↔" label="Opposite" words={entry.antonyms} onOpenWord={onOpenWord} opposite />
          ) : null}
          {entry.synonyms.length > 0 ? (
            <RelationRow symbol="≈" label="Similar" words={entry.synonyms} onOpenWord={onOpenWord} />
          ) : null}
        </View>
      ))}
    </View>
  );
}

interface RelationRowProps {
  symbol: string;
  label: string;
  words: RelatedWord[];
  onOpenWord: (word: RelatedWord) => void;
  opposite?: boolean;
}

function RelationRow({ symbol, label, words, onOpenWord, opposite = false }: RelationRowProps) {
  const { colors } = useTheme();
  // Vermilion is kept for a miss, so an opposite is told apart by its symbol and amber.
  const accent = opposite ? colors.amberText : colors.indigoText;
  return (
    <View style={styles.row} accessibilityLabel={label}>
      <Text style={[styles.symbol, { color: accent }]} accessibilityElementsHidden>
        {symbol}
      </Text>
      <View style={styles.chips}>
        {words.map((word) => (
          <Pressable
            key={word.id}
            onPress={() => onOpenWord(word)}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${word.word}, ${word.reading}, ${word.meaning}`}
            style={({ pressed }) => [
              styles.chip,
              { borderColor: colors.border, backgroundColor: pressed ? colors.border : colors.surface },
            ]}
          >
            <Text style={[styles.chipWord, { color: colors.text }]}>{withNa(word.word, word.conjugation)}</Text>
            {word.reading !== word.word ? (
              <Text style={[styles.chipReading, { color: colors.textSecondary }]}>{word.reading}</Text>
            ) : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.sm,
  },
  meaning: {
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  gloss: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 19,
    fontStyle: 'italic',
  },
  entryWord: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.sm,
  },
  entryText: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
  },
  entryMeaning: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  symbol: {
    width: 18,
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    fontWeight: '600',
    paddingTop: Spacing.xs,
  },
  chips: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
  },
  chip: {
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipWord: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
  },
  chipReading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
});
