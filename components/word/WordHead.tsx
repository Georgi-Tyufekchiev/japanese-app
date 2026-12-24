import { StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { PitchAccent } from '@/components/PitchAccent';
import { WordBadges } from '@/components/WordBadges';
import { WordHeadword } from '@/components/WordHeadword';
import { IconSize, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { WordDetails } from '@/types/kanji';
import { displayForm, usuallyKana, wordBadges } from '@/utils/grammarNotes';
import { miscLabels } from '@/utils/miscLabels';
import { posLabels, wordType } from '@/utils/partOfSpeech';

/** What the page is about: the word with its furigana and sound, what kind of word, its pitch and its first meaning. */
export function WordHead({ word }: { word: WordDetails }) {
  const { colors } = useTheme();
  const type = wordType(word.senses, word.conjugation);
  const first = word.senses[0];
  // The first sense's part of speech is the type line; only its usage tags are said under it.
  const tags = first ? [...(type ? [] : posLabels(first.pos)), ...miscLabels(first.misc)] : [];
  const facts = [type, word.vocabJlpt ? `JLPT N${word.vocabJlpt}` : null].filter(Boolean).join(' · ');
  const also = [
    usuallyKana(word.senses) && word.word !== word.reading ? word.word : null,
    word.spellings.length > 0 ? `also ${word.spellings.join('・')}` : null,
    word.common === false ? 'less common' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.head}>
      <View style={styles.line}>
        <View style={styles.word}>
          <WordHeadword word={word} ruby fontSize={TextStyles.jpLead.fontSize} />
        </View>
        <AudioButton text={word.reading} size={IconSize.lg} box={44} />
      </View>
      <PitchAccent reading={word.reading} accents={word.pitch} />
      {first ? (
        <View style={styles.sense}>
          <Text style={[styles.gloss, { color: colors.text }]}>{first.glosses.join('; ')}</Text>
          {tags.length > 0 ? <Text style={[styles.facts, { color: colors.textSecondary }]}>{tags.join(' · ')}</Text> : null}
        </View>
      ) : null}
      <View>
        {facts ? <Text style={[styles.facts, { color: colors.textSecondary }]}>{facts}</Text> : null}
        {also ? <Text style={[styles.facts, { color: colors.textSecondary }]}>{also}</Text> : null}
        <WordBadges badges={wordBadges(word)} />
      </View>
      {word.conjugation === 'adj-na' ? (
        <Text style={[styles.facts, { color: colors.textSecondary }]}>
          The word is <Text style={{ color: colors.text }}>{displayForm(word)}</Text>;{' '}
          <Text style={{ color: colors.amberText }}>な</Text> is added only before a noun ({displayForm(word)}
          <Text style={{ color: colors.amberText }}>な</Text>人), never before です.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    gap: Spacing.sm,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.ms,
  },
  word: {
    flex: 1,
  },
  sense: {
    paddingTop: Spacing.sm,
  },
  gloss: {
    ...TextStyles.body,
    fontSize: Type.lg,
    lineHeight: 26,
  },
  facts: {
    ...TextStyles.rowDetail,
  },
});
