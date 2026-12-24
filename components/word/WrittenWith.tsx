import { StyleSheet, Text, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { Section } from '@/components/Section';
import { Fonts, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { READING_TYPE_LABELS, type WordDetails } from '@/types/kanji';
import { boundReading } from '@/utils/kanjiReadings';

/** The word's kanji: the character, what it means, and the reading it takes here (its type and its colour). */
export function WrittenWith({ word, onOpenKanji }: { word: WordDetails; onOpenKanji: (literal: string) => void }) {
  const { colors } = useTheme();
  if (word.kanji.length === 0) return null;
  return (
    <Section title="Kanji">
      <View>
        {word.kanji.map((k, index) => {
          const reading = k.kanjiReading ? boundReading(k.kanjiReading) : '';
          const color =
            k.readingType === 'on' ? colors.indigoText : k.readingType === 'kun' ? colors.sageText : colors.textSecondary;
          const meaning = k.meanings[0] ?? '';
          return (
            <ListRow
              key={k.id}
              title={meaning}
              titleNode={
                <>
                  <Text style={[styles.meaning, { color: colors.text }]}>{meaning}</Text>
                  {reading ? (
                    <Text style={[styles.reading, { color }]}>
                      {k.readingType ? `${READING_TYPE_LABELS[k.readingType]}  ` : ''}
                      {reading}
                    </Text>
                  ) : null}
                </>
              }
              leading={<Text style={[styles.literal, { color: colors.text }]}>{k.literal}</Text>}
              onPress={() => onOpenKanji(k.literal)}
              accessibilityLabel={`Open ${k.literal}${reading ? `, ${reading}` : ''}, ${meaning}`}
              last={index === word.kanji.length - 1}
              style={styles.row}
            />
          );
        })}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: 0,
  },
  literal: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
    minWidth: Spacing.xl,
    textAlign: 'center',
  },
  meaning: {
    ...TextStyles.rowTitle,
  },
  reading: {
    ...TextStyles.rowDetail,
    fontFamily: Fonts.ui,
  },
});
