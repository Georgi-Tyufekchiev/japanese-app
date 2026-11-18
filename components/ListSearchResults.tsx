import { ChevronRight, Star } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Section } from '@/components/Section';
import { WordHeadword } from '@/components/WordHeadword';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { ListedKanji, ListedWord, ListSearchResults as Results } from '@/services/db';
import type { KanjiSummary, Word } from '@/types/kanji';
import { displayForm } from '@/utils/grammarNotes';

interface ListSearchResultsProps {
  results: Results;
  onOpenWord: (word: Word) => void;
  onOpenKanji: (kanji: KanjiSummary) => void;
  onOpenList: (listId: number) => void;
  onOpenMyWords: () => void;
}

/**
 * What a search of the Lists page found: the words and kanji that are in a list or in My words, each with
 * the lists that hold it. Tapping the word or kanji opens its page; tapping a list (or My words) under it
 * opens that list.
 */
export function ListSearchResults({ results, onOpenWord, onOpenKanji, onOpenList, onOpenMyWords }: ListSearchResultsProps) {
  const { colors } = useTheme();
  if (results.words.length === 0 && results.kanji.length === 0) {
    return <Text style={[styles.empty, { color: colors.textSecondary }]}>None of your lists has a match.</Text>;
  }
  return (
    <View style={styles.results}>
      {results.words.length > 0 ? (
        <Section title={`Words · ${results.words.length}`}>
          {results.words.map((item) => (
            <WordResult key={item.word.id} item={item} onOpenWord={onOpenWord} onOpenList={onOpenList} onOpenMyWords={onOpenMyWords} />
          ))}
        </Section>
      ) : null}
      {results.kanji.length > 0 ? (
        <Section title={`Kanji · ${results.kanji.length}`}>
          {results.kanji.map((item) => (
            <KanjiResult key={item.kanji.id} item={item} onOpenKanji={onOpenKanji} onOpenList={onOpenList} />
          ))}
        </Section>
      ) : null}
    </View>
  );
}

function WordResult({
  item,
  onOpenWord,
  onOpenList,
  onOpenMyWords,
}: {
  item: ListedWord;
  onOpenWord: (word: Word) => void;
  onOpenList: (listId: number) => void;
  onOpenMyWords: () => void;
}) {
  const { colors } = useTheme();
  const { word } = item;
  return (
    <View style={[styles.item, { borderBottomColor: colors.border }]}>
      <Pressable
        onPress={() => onOpenWord(word)}
        accessibilityRole="button"
        accessibilityLabel={`${displayForm(word)}, ${word.reading}, ${word.meaning}`}
        style={({ pressed }) => [styles.target, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <View style={styles.headword}>
          <WordHeadword word={word} fontSize={Type.lg} />
          <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>
            {word.reading}
          </Text>
        </View>
        <Text style={[styles.meaning, { color: colors.text }]} numberOfLines={2}>
          {word.meaning}
        </Text>
        <ChevronRight color={colors.textSecondary} size={IconSize.md} />
      </Pressable>
      <View style={styles.chips}>
        {item.inMyWords ? <Chip label="My words" mine onPress={onOpenMyWords} /> : null}
        {item.lists.map((list) => (
          <Chip key={list.id} label={list.name} onPress={() => onOpenList(list.id)} />
        ))}
      </View>
    </View>
  );
}

function KanjiResult({
  item,
  onOpenKanji,
  onOpenList,
}: {
  item: ListedKanji;
  onOpenKanji: (kanji: KanjiSummary) => void;
  onOpenList: (listId: number) => void;
}) {
  const { colors } = useTheme();
  const { kanji } = item;
  const meaning = kanji.meanings.slice(0, 3).join(', ');
  return (
    <View style={[styles.item, { borderBottomColor: colors.border }]}>
      <Pressable
        onPress={() => onOpenKanji(kanji)}
        accessibilityRole="button"
        accessibilityLabel={`${kanji.literal}, ${meaning}`}
        style={({ pressed }) => [styles.target, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <Text style={[styles.literal, { color: colors.text }]}>{kanji.literal}</Text>
        <Text style={[styles.meaning, { color: colors.text }]} numberOfLines={2}>
          {meaning}
        </Text>
        <ChevronRight color={colors.textSecondary} size={IconSize.md} />
      </Pressable>
      <View style={styles.chips}>
        {item.lists.map((list) => (
          <Chip key={list.id} label={list.name} onPress={() => onOpenList(list.id)} />
        ))}
      </View>
    </View>
  );
}

/** A list (indigo) or My words (amber, with its star) the item is in; opens it. */
function Chip({ label, mine, onPress }: { label: string; mine?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const tint = mine ? colors.amberText : colors.indigoText;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      accessibilityRole="button"
      accessibilityLabel={mine ? 'In My words, open My words' : `In the list ${label}, open it`}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: mine ? colors.amberSoft : colors.indigoSoft, opacity: pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      {mine ? <Star color={tint} fill={tint} size={IconSize.sm} /> : null}
      <Text style={[styles.chipLabel, { color: tint }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  results: {
    gap: Spacing.xl,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
  },
  item: {
    gap: Spacing.xs,
    paddingBottom: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  target: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  headword: {
    flexShrink: 0,
    maxWidth: '45%',
  },
  sub: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    minWidth: 32,
  },
  meaning: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 32,
    maxWidth: '100%',
    paddingHorizontal: Spacing.sm + 4,
    borderRadius: Radius.pill,
  },
  chipLabel: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
});
