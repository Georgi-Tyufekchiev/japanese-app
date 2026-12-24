import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RubyWord } from '@/components/RubyWord';
import { Fonts, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { FuriganaSegment, RelatedWord, WordMeaning, WordRelationSummary } from '@/types/kanji';

/** A related word with its reading over it; kana words need none. */
function ruby(word: RelatedWord): FuriganaSegment[] {
  const annotated = word.reading !== word.word && /\p{Script=Han}/u.test(word.word);
  return [annotated ? { text: word.word, reading: word.reading } : { text: word.word }];
}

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
          <Text style={[styles.gloss, { color: colors.textSecondary }]}>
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
            style={({ pressed }) => [styles.entry, pressed && styles.pressed]}
          >
            <RubyWord segments={ruby(entry.word)} conjugation={entry.word.conjugation} fontSize={Type.xl} />
            <Text style={[styles.entryMeaning, { color: colors.textSecondary }]}>{entry.word.meaning}</Text>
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
      <View style={styles.links}>
        {words.map((word) => (
          <Pressable
            key={word.id}
            onPress={() => onOpenWord(word)}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${word.word}, ${word.reading}, ${word.meaning}`}
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}
          >
            <RubyWord segments={ruby(word)} conjugation={word.conjugation} fontSize={Type.lg} />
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
    gap: Spacing.xs,
    paddingTop: Spacing.sm,
  },
  gloss: {
    ...TextStyles.rowDetail,
  },
  entry: {
    minHeight: 44,
    justifyContent: 'center',
    gap: 2,
  },
  entryMeaning: {
    ...TextStyles.rowDetail,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  // Level with the words, under their line of readings.
  symbol: {
    width: 18,
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    fontWeight: '600',
    paddingTop: Spacing.md,
  },
  links: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.lg,
  },
  link: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'flex-end',
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
