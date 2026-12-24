import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Section } from '@/components/Section';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { DataCounts } from '@/services/db';

/** A figure, not a control: name and count on one line; a long one (a source's version) goes under its name. */
function Fact({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  const long = value.length > 12;
  return (
    <View
      style={[styles.fact, !long && styles.inline, { borderBottomColor: colors.border }]}
      accessible
      accessibilityLabel={`${label}, ${value}`}
    >
      <Text style={[styles.label, !long && styles.grow, { color: colors.text }]}>{label}</Text>
      <Text style={[long ? styles.under : styles.value, { color: colors.textSecondary }]}>{value}</Text>
    </View>
  );
}

/** Settings → Your data: what the learner has made so far. */
export function YourData({ counts }: { counts: DataCounts | null }) {
  const { colors } = useTheme();
  return (
    <Section title="Your data">
      {counts ? (
        <View>
          <Fact label="Flashcards" value={counts.flashcards.toLocaleString()} />
          <Fact label="My words" value={counts.myWords.toLocaleString()} />
          <Fact label="Words known" value={counts.knownWords.toLocaleString()} />
          <Fact label="Reviews logged" value={counts.reviews.toLocaleString()} />
          <Fact label="Lists" value={counts.customLists.toLocaleString()} />
          <Fact label="Your sentences" value={counts.customSentences.toLocaleString()} />
        </View>
      ) : (
        <ActivityIndicator color={colors.indigo} />
      )}
    </Section>
  );
}

/** Settings → Dictionary data: what dict.db holds, where from, and the attribution its licences ask for. */
export function DictionaryData({ counts, info }: { counts: DataCounts | null; info: Record<string, string> }) {
  const { colors } = useTheme();
  const sources: [string, string | undefined][] = [
    ['Built', info.built_at?.slice(0, 10)],
    ['Schema', info.schema_version],
    ['KANJIDIC2', info.source_kanjidic2],
    ['KanjiVG', info.source_kanjivg],
    ['JMdict', info.source_jmdict],
    ['JmdictFurigana', info.source_jmdictFurigana],
    ['Tanaka corpus (index)', info.source_tanaka],
    ['Tatoeba sentences', info.source_tatoeba],
  ];
  return (
    <Section title="Dictionary data">
      <View>
        {counts ? (
          <>
            <Fact label="Kanji" value={counts.kanji.toLocaleString()} />
            <Fact label="Words" value={counts.words.toLocaleString()} />
            <Fact label="Example sentences" value={counts.sentences.toLocaleString()} />
          </>
        ) : null}
        {sources.map(([label, value]) => (value ? <Fact key={label} label={label} value={value} /> : null))}
      </View>
      <Text style={[styles.attribution, { color: colors.textSecondary }]}>
        KANJIDIC2 and JMdict © EDRDG (CC BY-SA 4.0). KanjiVG © Ulrich Apel (CC BY-SA 3.0). JmdictFurigana © Doublevil
        (CC BY-SA 4.0). Example sentences from Tatoeba (tatoeba.org), CC BY 2.0 FR; word counts from the Tanaka Corpus. JLPT levels from
        kanji-data (MIT); word JLPT levels from Jonathan Waller’s JLPT Resources (tanos.co.uk, CC BY). Pitch accent from Kanjium © mifunetoshiro (CC BY-SA 4.0). Radical names from the Unicode
        Character Database (Unicode License v3). Synonyms and antonyms from the Japanese WordNet (© NICT, WordNet license) with English
        definitions from CILI (CC BY 4.0). Grammar notes checked against Irodori: Japanese for Life in Japan (The Japan
        Foundation) and Minna no Nihongo, written in our own words.
      </Text>
    </Section>
  );
}

const styles = StyleSheet.create({
  fact: {
    gap: 2,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  grow: {
    flex: 1,
  },
  label: {
    ...TextStyles.rowTitle,
  },
  value: {
    ...TextStyles.rowTitle,
    fontVariant: ['tabular-nums'],
  },
  under: {
    ...TextStyles.rowDetail,
    fontVariant: ['tabular-nums'],
  },
  attribution: {
    ...TextStyles.meta,
  },
});
