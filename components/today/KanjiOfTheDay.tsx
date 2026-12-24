import { ListFilter } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { HeaderAction } from '@/components/navigation/HeaderAction';
import { Section } from '@/components/Section';
import { Fonts, MaxScale, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { leitnerName, type KanjiSummary } from '@/types/kanji';

interface KanjiOfTheDayProps {
  kanji: KanjiSummary;
  /** Where it is chosen from ("All kanji", "JLPT N5", "List: …"). */
  sourceLabel: string;
  onPickSource: () => void;
  onOpen: () => void;
}

/**
 * The kanji of the day as a row: the glyph, its meanings and readings, level and writing status in plain text. Where it
 * is chosen from is an action at the title's end, outside the row's button, so VoiceOver reaches both.
 */
export function KanjiOfTheDay({ kanji, sourceLabel, onPickSource, onOpen }: KanjiOfTheDayProps) {
  const { colors } = useTheme();
  const meanings = kanji.meanings.slice(0, 3).join(', ');
  const readings = [...kanji.onyomi.slice(0, 2), ...kanji.kunyomi.slice(0, 2)].join('、');
  const facts = [kanji.jlpt ? `N${kanji.jlpt}` : null, leitnerName(kanji.leitnerBox)].filter(Boolean).join(' · ');
  return (
    <Section
      title="Kanji of the day"
      action={
        <View style={styles.source}>
          <HeaderAction
            icon={ListFilter}
            label={sourceLabel.replace(/^JLPT /, '').replace(/^List: /, '')}
            accessibilityLabel={`Kanji of the day from ${sourceLabel}. Change`}
            onPress={onPickSource}
          />
        </View>
      }
    >
      <ListRow
        title={meanings}
        leading={
          <Text style={[styles.glyph, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
            {kanji.literal}
          </Text>
        }
        titleNode={
          <>
            <Text style={[styles.meanings, { color: colors.text }]} lineBreakStrategyIOS="push-out">
              {meanings}
            </Text>
            <Text style={[styles.readings, { color: colors.textSecondary }]}>{readings}</Text>
            <Text style={[styles.facts, { color: colors.textSecondary }]}>{facts}</Text>
          </>
        }
        accessibilityLabel={`Kanji of the day: ${kanji.literal}, ${kanji.meanings[0] ?? ''}, ${facts}`}
        onPress={onOpen}
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  // The action's 44 pt target overlaps the title row's margins instead of pushing the row apart.
  source: { maxWidth: '55%', marginVertical: -11 },
  glyph: { fontFamily: Fonts.kanji, fontSize: Type.display, lineHeight: 52 },
  meanings: { ...TextStyles.rowTitle },
  readings: { fontFamily: Fonts.ui, fontSize: Type.note, lineHeight: 20 },
  facts: { ...TextStyles.meta },
});
