import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { RubyText } from '@/components/RubyText';
import { RubyWord } from '@/components/RubyWord';
import { WordBadges } from '@/components/WordBadges';
import { Fonts, Radius, SECTION_TITLE_STYLE, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getCustomSentences, getKanjiDetails, getWordDetails } from '@/services/db';
import { useDisplayStore } from '@/store/displayStore';
import { READING_TYPE_LABELS, type CustomSentence, type KanjiDetails, type WordDetails } from '@/types/kanji';
import type { Flashcard } from '@/types/review';
import { wordType } from '@/utils/partOfSpeech';
import { spokenReadings } from '@/utils/reviewPrompt';
import { parseRubyText, rubySpokenText } from '@/utils/ruby';
import { speakAutomatically } from '@/utils/speech';
import { wordBadges } from '@/utils/grammarNotes';
import { politeVerb, type PoliteVerb } from '@/utils/wordReview';

const WORDS_ON_KANJI_CARD = 3;
const SENSES_ON_WORD_CARD = 3;

type Loaded =
  | { kind: 'kanji'; refId: number; kanji: KanjiDetails; sentences: CustomSentence[] }
  | { kind: 'word'; refId: number; word: WordDetails };

/** Card front: the kanji or word alone. */
export function FlashcardFront({ card }: { card: Flashcard }) {
  const { colors } = useTheme();
  const politeVerbs = useDisplayStore((s) => s.politeVerbs);
  const polite =
    politeVerbs && card.kind === 'word' && card.reading
      ? politeVerb({ word: card.label, reading: card.reading, conjugation: card.conjugation, furigana: [] })
      : null;
  return (
    <View style={styles.front}>
      <Text style={[styles.tag, { color: card.isNew ? colors.indigo : colors.textSecondary }]}>
        {card.kind === 'kanji' ? 'Kanji' : 'Word'}
        {card.isNew ? ' · New' : ''}
      </Text>
      <Text
        style={[card.kind === 'kanji' ? styles.frontKanji : styles.frontWord, { color: colors.text }]}
        adjustsFontSizeToFit
        numberOfLines={1}
      >
        {polite?.written ?? card.label}
        {card.conjugation === 'adj-na' && !polite ? <Text style={{ color: colors.amber }}>な</Text> : null}
      </Text>
    </View>
  );
}

/** Card back: readings, meanings, vocabulary and sentences, loaded for the card. */
export function FlashcardBack({ card }: { card: Flashcard }) {
  const { colors } = useTheme();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    (async (): Promise<Loaded | null> => {
      if (card.kind === 'kanji') {
        const kanji = await getKanjiDetails(card.label);
        return kanji ? { kind: 'kanji', refId: card.refId, kanji, sentences: await getCustomSentences(kanji.id) } : null;
      }
      const word = await getWordDetails(card.refId);
      return word ? { kind: 'word', refId: card.refId, word } : null;
    })()
      .then((result) => {
        if (!active) return;
        if (result) setLoaded(result);
        else setFailed(true);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [card.kind, card.refId, card.label]);

  const current = loaded?.kind === card.kind && loaded.refId === card.refId ? loaded : null;
  const politeVerbs = useDisplayStore((s) => s.politeVerbs);

  // Say the word, or the kanji's readings, once the back is shown.
  useEffect(() => {
    if (!current) return;
    if (current.kind === 'kanji') speakAutomatically(spokenReadings(current.kanji));
    else speakAutomatically(((politeVerbs && politeVerb(current.word)) || current.word).reading);
  }, [current, politeVerbs]);

  if (!current) {
    return failed ? (
      <Text style={[styles.body, { color: colors.vermilion }]}>This card could not be loaded.</Text>
    ) : (
      <ActivityIndicator color={colors.indigo} />
    );
  }
  return current.kind === 'kanji' ? (
    <KanjiBack kanji={current.kanji} sentences={current.sentences} />
  ) : (
    <WordBack word={current.word} polite={politeVerbs ? politeVerb(current.word) : null} />
  );
}

function KanjiBack({ kanji, sentences }: { kanji: KanjiDetails; sentences: CustomSentence[] }) {
  const { colors } = useTheme();
  const words = kanji.words.filter((w) => Array.from(w.word).length >= 2).slice(0, WORDS_ON_KANJI_CARD);
  return (
    <View style={styles.back}>
      <Text style={[styles.meaning, { color: colors.text }]}>{kanji.meanings.slice(0, 4).join(', ')}</Text>
      {kanji.note ? <Text style={[styles.note, { color: colors.indigo }]}>{kanji.note}</Text> : null}
      <ReadingLine label={READING_TYPE_LABELS.on} readings={kanji.onyomi} />
      <ReadingLine label={READING_TYPE_LABELS.kun} readings={kanji.kunyomi} />
      {words.length > 0 ? (
        <Section title="Words">
          {words.map((word) => (
            <View key={word.id} style={styles.wordRow}>
              <RubyWord segments={word.furigana} conjugation={word.conjugation} fontSize={20} highlight={kanji.literal} />
              <Text style={[styles.wordMeaning, { color: colors.textSecondary }]} numberOfLines={2}>
                {word.meaning}
              </Text>
              <AudioButton text={word.reading} size={18} />
            </View>
          ))}
        </Section>
      ) : null}
      {sentences.length > 0 ? (
        <Section title="My sentences">
          {sentences.slice(0, 2).map((sentence) => {
            const segments = parseRubyText(sentence.text);
            return (
              <View key={sentence.id} style={styles.sentence}>
                <View style={styles.sentenceText}>
                  <RubyText segments={segments} fontSize={17} highlight={kanji.literal} />
                  {sentence.translation ? (
                    <Text style={[styles.translation, { color: colors.textSecondary }]}>{sentence.translation}</Text>
                  ) : null}
                </View>
                <AudioButton text={rubySpokenText(segments)} size={18} label="Read sentence aloud" />
              </View>
            );
          })}
        </Section>
      ) : null}
    </View>
  );
}

/** `polite`: a verb's ます form, shown as the headword until the learner has met the dictionary form. */
function WordBack({ word, polite }: { word: WordDetails; polite: PoliteVerb | null }) {
  const { colors } = useTheme();
  const sentence = word.sentences[0];
  return (
    <View style={styles.back}>
      <View style={styles.wordHeader}>
        <RubyWord segments={(polite ?? word).furigana} conjugation={polite ? null : word.conjugation} fontSize={30} />
        <AudioButton text={(polite ?? word).reading} size={22} />
      </View>
      {wordType(word.senses) ? (
        <Text style={[styles.wordType, { color: colors.textSecondary }]}>{wordType(word.senses)}</Text>
      ) : null}
      <View style={styles.badges}>
        <WordBadges badges={wordBadges(word)} />
      </View>
      <View style={styles.senses}>
        {word.senses.slice(0, SENSES_ON_WORD_CARD).map((sense, index) => (
          <Text key={index} style={[styles.sense, { color: colors.text }]}>
            <Text style={{ color: colors.textSecondary }}>{index + 1}. </Text>
            {sense.glosses.join('; ')}
          </Text>
        ))}
      </View>
      {word.kanji.length > 0 ? (
        <Section title="Kanji">
          <View style={styles.kanjiChips}>
            {word.kanji.map((k) => (
              <View key={k.id} style={[styles.kanjiChip, { borderColor: colors.border }]}>
                <Text style={[styles.kanjiChipLiteral, { color: colors.text }]}>{k.literal}</Text>
                <Text style={[styles.kanjiChipMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
                  {k.meanings[0] ?? ''}
                </Text>
              </View>
            ))}
          </View>
        </Section>
      ) : null}
      {sentence ? (
        <Section title="Example">
          <View style={styles.sentence}>
            <View style={styles.sentenceText}>
              <Text style={[styles.exampleJapanese, { color: colors.text }]}>{sentence.japanese}</Text>
              <Text style={[styles.translation, { color: colors.textSecondary }]}>{sentence.english}</Text>
            </View>
            <AudioButton text={sentence.japanese} size={18} label="Read sentence aloud" />
          </View>
        </Section>
      ) : null}
    </View>
  );
}

function ReadingLine({ label, readings }: { label: string; readings: string[] }) {
  const { colors } = useTheme();
  if (readings.length === 0) return null;
  return (
    <View style={styles.readingLine}>
      <Text style={[styles.readingLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.readings, { color: colors.text }]}>
        {readings.map((r) => r.replace(/-/g, '〜').replace('.', '・')).join('、')}
      </Text>
      <AudioButton text={readings[0]} size={18} />
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  front: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  tag: {
    fontFamily: Fonts.latin,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  frontKanji: {
    fontFamily: Fonts.kanji,
    fontSize: 120,
    lineHeight: 150,
  },
  frontWord: {
    fontFamily: Fonts.kanji,
    fontSize: 60,
    lineHeight: 80,
  },
  back: {
    gap: Spacing.md,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: 20,
    fontWeight: '500',
    textAlign: 'center',
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  readingLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  wordType: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  readingLabel: {
    fontFamily: Fonts.kanji,
    fontSize: 14,
    minWidth: 18,
  },
  readings: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: 17,
    lineHeight: 26,
  },
  section: {
    gap: Spacing.sm,
  },
  sectionTitle: {
    ...SECTION_TITLE_STYLE,
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.md,
  },
  wordMeaning: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: 14,
    paddingBottom: 4,
  },
  sentence: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  sentenceText: {
    flex: 1,
    gap: 2,
  },
  translation: {
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
  badges: {
    alignItems: 'center',
  },
  wordHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  senses: {
    gap: 4,
  },
  sense: {
    fontFamily: Fonts.latin,
    fontSize: 16,
    lineHeight: 22,
  },
  kanjiChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  kanjiChip: {
    width: 76,
    alignItems: 'center',
    paddingVertical: Spacing.xs,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kanjiChipLiteral: {
    fontFamily: Fonts.kanji,
    fontSize: 28,
  },
  kanjiChipMeaning: {
    fontFamily: Fonts.latin,
    fontSize: 11,
    paddingHorizontal: 4,
  },
  exampleJapanese: {
    fontFamily: Fonts.ui,
    fontSize: 17,
    lineHeight: 26,
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    textAlign: 'center',
  },
});
