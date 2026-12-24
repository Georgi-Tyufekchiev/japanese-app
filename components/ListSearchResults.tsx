import { Star } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { SectionTitle } from '@/components/SectionTitle';
import { WordListRow } from '@/components/WordListRow';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { ListedKanji, ListedWord, ListSearchResults as Results } from '@/services/db';
import type { KanjiSummary, Word } from '@/types/kanji';
import { shownReadings, spokenReading } from '@/utils/kanjiReadings';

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
        <View>
          <SectionTitle>{`Words · ${results.words.length}`}</SectionTitle>
          {results.words.map((item) => (
            <WordResult key={item.word.id} item={item} onOpenWord={onOpenWord} onOpenList={onOpenList} onOpenMyWords={onOpenMyWords} />
          ))}
        </View>
      ) : null}
      {results.kanji.length > 0 ? (
        <View>
          <SectionTitle>{`Kanji · ${results.kanji.length}`}</SectionTitle>
          {results.kanji.map((item) => (
            <KanjiResult key={item.kanji.id} item={item} onOpenKanji={onOpenKanji} onOpenList={onOpenList} />
          ))}
        </View>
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
  return (
    <WordListRow
      word={item.word}
      onPress={onOpenWord}
      flat
      footer={
        <View style={styles.memberships}>
          {item.inMyWords ? <Membership label="My words" mine onPress={onOpenMyWords} /> : null}
          {item.lists.map((list) => (
            <Membership key={list.id} label={list.name} onPress={() => onOpenList(list.id)} />
          ))}
        </View>
      }
    />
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
  const { on, kun } = shownReadings(kanji);
  return (
    <View style={[styles.kanji, { borderBottomColor: colors.border }]}>
      <ListRow
        title={meaning}
        detail={[on, kun].flatMap((r) => (r ? [spokenReading(r)] : [])).join(' · ')}
        leading={<Text style={[styles.literal, { color: colors.text }]}>{kanji.literal}</Text>}
        onPress={() => onOpenKanji(kanji)}
        accessibilityLabel={`${kanji.literal}, ${meaning}`}
        last
      />
      <View style={styles.memberships}>
        {item.lists.map((list) => (
          <Membership key={list.id} label={list.name} onPress={() => onOpenList(list.id)} />
        ))}
      </View>
    </View>
  );
}

/** A list the item is in, or My words (with its star), as a link that opens it. */
function Membership({ label, mine, onPress }: { label: string; mine?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={mine ? 'In My words, open My words' : `In the list ${label}, open it`}
      style={({ pressed }) => [styles.membership, pressed && styles.pressed]}
    >
      {mine ? <Star color={colors.indigo} size={IconSize.sm} /> : null}
      <Text style={[styles.membershipLabel, { color: colors.indigoText }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  results: {
    gap: Spacing.lg,
  },
  empty: {
    ...TextStyles.body,
    textAlign: 'center',
  },
  kanji: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: Type.display,
    lineHeight: 48,
    minWidth: 44,
    textAlign: 'center',
  },
  memberships: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.lg,
  },
  membership: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
    maxWidth: '100%',
  },
  membershipLabel: {
    ...TextStyles.rowDetail,
    flexShrink: 1,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
