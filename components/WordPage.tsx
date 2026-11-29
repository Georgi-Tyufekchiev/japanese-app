import { useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Check, ChevronDown, ChevronUp, ListPlus, Star } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { ConjugationTable } from '@/components/ConjugationTable';
import { NoteCard } from '@/components/NoteCard';
import { PitchAccent } from '@/components/PitchAccent';
import { RubyText } from '@/components/RubyText';
import { SentencePieces } from '@/components/SentencePieces';
import { SavedLineRow } from '@/components/SavedLineRow';
import { SayItButton } from '@/components/SayIt';
import { Section } from '@/components/Section';
import { WordBadges } from '@/components/WordBadges';
import { WordRelations } from '@/components/WordRelations';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  addMyWords,
  getListsForWord,
  getSavedLines,
  getWordDetails,
  getWordKnowledge,
  isMyWord,
  removeMyWord,
  setWordKnown,
} from '@/services/db';
import { getWordExamples, type WordExample } from '@/services/db/examples';
import type { RelatedWord, WordDetails, WordKnowledge } from '@/types/kanji';
import { conjugate } from '@/utils/conjugation';
import { AI_EXAMPLE_LABEL, isAiExample, isProverb } from '@/utils/exampleRanking';
import { displayForm, grammarNotes, partnerOf, usuallyKana, wordBadges } from '@/utils/grammarNotes';
import { boundReading } from '@/utils/kanjiReadings';
import { posLabels, wordType } from '@/utils/partOfSpeech';
import type { SavedLine } from '@/utils/savedLines';

interface LoadResult {
  id: number;
  word: WordDetails | null;
}

interface WordPageProps {
  id: number;
  onOpenWord: (word: RelatedWord) => void;
  onOpenKanji: (literal: string) => void;
  /** Opens the add-to-list sheet for this word. */
  onAddToList: (word: WordDetails) => void;
}

/**
 * A word: furigana, senses, and for verbs and adjectives their forms, transitive / intransitive partner
 * and grammar notes; then similar & opposite words, the learner's note, its kanji and example sentences.
 * Beginner material comes first; advanced forms sit behind "More forms".
 */
export function WordPage({ id, onOpenWord, onOpenKanji, onAddToList }: WordPageProps) {
  const { colors } = useTheme();
  const [result, setResult] = useState<LoadResult | null>(null);
  // In My words (its own flashcard deck); null while loading.
  const [mine, setMine] = useState<boolean | null>(null);
  // Known-word tracking; null while loading.
  const [knowledge, setKnowledge] = useState<WordKnowledge | null>(null);
  // Lines saved for this word from videos (Onigi Reader on the PC).
  const [savedLines, setSavedLines] = useState<SavedLine[]>([]);
  // The ranked examples with their breakdown, loaded after the rest of the page; the first few show, the rest sit behind a row.
  const [examples, setExamples] = useState<{ id: number; list: WordExample[] } | null>(null);
  const [moreExamples, setMoreExamples] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const relationsY = useRef(0);

  // The word and its ranked examples, once per word: the dictionary's part, and the examples' breakdowns.
  useEffect(() => {
    let active = true;
    getWordDetails(id)
      .then((word) => {
        if (active) setResult({ id, word });
      })
      .catch(() => {
        if (active) setResult({ id, word: null });
      });
    getWordExamples(id, EXAMPLES_STORED)
      .then((list) => {
        if (active) setExamples({ id, list });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [id]);

  // The learner's part on every focus: My words, what they know, the lists (the add-to-list sheet may have changed
  // them) and the saved lines. The first focus has the lists from the word already.
  const focusedFor = useRef<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (focusedFor.current === id) {
        getListsForWord(id)
          .then((lists) => {
            if (active) setResult((r) => (r?.id === id && r.word ? { ...r, word: { ...r.word, lists } } : r));
          })
          .catch(() => undefined);
      }
      focusedFor.current = id;
      isMyWord(id)
        .then((value) => {
          if (active) setMine(value);
        })
        .catch(() => undefined);
      getWordKnowledge([id])
        .then((found) => {
          if (active) setKnowledge(found.get(id) ?? 'new');
        })
        .catch(() => undefined);
      getSavedLines({ wordId: id })
        .then((found) => {
          if (active) setSavedLines(found);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, [id]),
  );

  const word = result?.id === id ? result.word : null;

  const toggleKnown = () => {
    setWordKnown(id, knowledge !== 'known')
      .then((next) => {
        setKnowledge(next);
        if (next === 'known') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      })
      .catch((e: unknown) => Alert.alert('Could not save', e instanceof Error ? e.message : String(e)));
  };

  const toggleMine = () => {
    if (mine) {
      Alert.alert('Remove from My words?', 'Its flashcard and the progress on it are forgotten.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            removeMyWord(id)
              .then(() => setMine(false))
              .catch((e: unknown) => Alert.alert('Could not remove', e instanceof Error ? e.message : String(e)));
          },
        },
      ]);
      return;
    }
    addMyWords([id])
      .then(() => {
        setMine(true);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      })
      .catch((e: unknown) => Alert.alert('Could not add', e instanceof Error ? e.message : String(e)));
  };

  if (!word) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {result?.id === id ? (
          <Text style={{ color: colors.vermilionText, fontFamily: Fonts.latin }}>This word could not be loaded.</Text>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </View>
    );
  }

  const exampleList = examples?.id === id ? examples.list : [];
  const shownExamples = moreExamples ? exampleList : exampleList.slice(0, EXAMPLES_SHOWN);
  const kana = usuallyKana(word.senses);
  const forms = conjugate(word.word, word.reading, word.conjugation);
  const notes = grammarNotes(word);
  const partner = partnerOf(word);
  const badges = wordBadges(word);
  const type = wordType(word.senses, word.conjugation);
  const firstPos = word.senses[0]?.pos.join(' ') ?? '';
  const relationCount = word.meanings.reduce((n, m) => n + m.synonyms.length + m.antonyms.length, 0);
  const partners = [
    ...word.transitive.map((partner) => ({ partner, partnerIs: 'transitive' as const })),
    ...word.intransitive.map((partner) => ({ partner, partnerIs: 'intransitive' as const })),
  ];

  return (
    <ScrollView ref={scrollRef} style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={styles.top}>
        <View style={styles.header}>
          {kana ? (
            <Text style={[styles.kanaHeadword, { color: colors.text }]}>{word.reading}</Text>
          ) : (
            <RubyText segments={word.furigana} fontSize={Type.display} />
          )}
          {word.conjugation === 'adj-na' ? (
            <Text
              // large text
              style={[styles.naSuffix, { color: colors.amber }]}
              accessibilityLabel="takes な before a noun"
            >
              な
            </Text>
          ) : null}
          {word.conjugation === 'adj-no' ? (
            <Text style={[styles.naSuffix, { color: colors.textSecondary }]} accessibilityLabel="takes の before a noun">
              の
            </Text>
          ) : null}
          <View style={styles.voice}>
            <AudioButton text={word.reading} size={IconSize.lg} box={44} />
            <SayItButton spoken={word.reading} segments={kana ? [{ text: word.reading }] : word.furigana} size={IconSize.lg} box={44} />
          </View>
        </View>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          {[
            kana && word.word !== word.reading ? word.word : word.reading,
            word.vocabJlpt ? `JLPT N${word.vocabJlpt}` : null,
            word.spellings.length > 0 ? `also ${word.spellings.join('・')}` : null,
            word.common === false ? 'less common' : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        <PitchAccent reading={word.reading} accents={word.pitch} />
        {type ? <Text style={[styles.type, { color: colors.text }]}>{type}</Text> : null}
        <WordBadges badges={badges} />
        {word.conjugation === 'adj-na' ? (
          <Text style={[styles.naHint, { color: colors.textSecondary }]}>
            The word is <Text style={{ color: colors.text }}>{displayForm(word)}</Text>;{' '}
            <Text style={{ color: colors.amberText }}>な</Text> is added only before a noun ({displayForm(word)}
            <Text style={{ color: colors.amberText }}>な</Text>人), never before です.
          </Text>
        ) : null}
        <View style={styles.lists}>
          {word.lists.map((list) => (
            <Text key={list.id} style={[styles.listChip, { color: colors.indigoText, backgroundColor: colors.indigoSoft }]}>
              {list.name}
            </Text>
          ))}
          <Pressable
            onPress={() => onAddToList(word)}
            accessibilityRole="button"
            accessibilityLabel={word.lists.length > 0 ? 'Change lists' : 'Add to a list'}
            hitSlop={8}
            style={({ pressed }) => [styles.addList, { borderColor: colors.indigo, opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <ListPlus color={colors.indigoText} size={IconSize.sm} />
            <Text style={[styles.addListLabel, { color: colors.indigoText }]}>
              {word.lists.length > 0 ? 'Lists' : 'Add to list'}
            </Text>
          </Pressable>
          {mine !== null ? (
            <Pressable
              onPress={toggleMine}
              accessibilityRole="button"
              accessibilityLabel={mine ? 'In My words. Remove' : 'Add to My words, for flashcards'}
              hitSlop={8}
              style={({ pressed }) => [
                styles.addList,
                {
                  borderColor: colors.amber,
                  backgroundColor: mine ? colors.amberSoft : 'transparent',
                  opacity: pressed ? PRESSED_OPACITY : 1,
                },
              ]}
            >
              <Star color={colors.amberText} fill={mine ? colors.amberText : 'transparent'} size={IconSize.sm} />
              <Text style={[styles.addListLabel, { color: colors.amberText }]}>{mine ? 'My words' : 'Add to My words'}</Text>
            </Pressable>
          ) : null}
          {knowledge !== null ? (
            <Pressable
              onPress={toggleKnown}
              accessibilityRole="button"
              accessibilityLabel={knowledge === 'known' ? 'Known. Mark as not known yet' : 'Mark as known'}
              hitSlop={8}
              style={({ pressed }) => [
                styles.addList,
                {
                  borderColor: colors.sage,
                  backgroundColor: knowledge === 'known' ? colors.sageSoft : 'transparent',
                  opacity: pressed ? PRESSED_OPACITY : 1,
                },
              ]}
            >
              <Check color={colors.sageText} size={IconSize.sm} />
              <Text style={[styles.addListLabel, { color: colors.sageText }]}>
                {knowledge === 'known' ? 'Known' : knowledge === 'learning' ? 'Learning · I know it' : 'I know this'}
              </Text>
            </Pressable>
          ) : null}
        </View>
        {relationCount > 0 ? (
          <Pressable
            onPress={() => scrollRef.current?.scrollTo({ y: relationsY.current, animated: true })}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={[styles.jump, { color: colors.indigoText }]}>≈ ↔ {relationCount} similar & opposite words</Text>
          </Pressable>
        ) : null}
      </View>

      <Section title="Meanings">
        {word.senses.map((sense, index) => {
          // The first sense's part of speech is the type line above; repeat it only where it changes.
          const tags = [...(index > 0 && sense.pos.join(' ') !== firstPos ? posLabels(sense.pos) : []), ...sense.misc];
          return (
            <View key={index} style={styles.sense}>
              <Text style={[styles.senseNumber, { color: colors.textSecondary }]}>{index + 1}</Text>
              <View style={styles.senseBody}>
                <Text style={[styles.gloss, { color: colors.text }]}>{sense.glosses.join('; ')}</Text>
                {tags.length > 0 ? (
                  <Text style={[styles.pos, { color: colors.textSecondary }]}>{tags.join(' · ')}</Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </Section>

      {forms.length > 0 ? (
        <Section title="Forms">
          <ConjugationTable key={word.id} forms={forms} base={{ written: word.word, reading: word.reading }} kana={kana} />
        </Section>
      ) : null}

      {partners.length > 0 ? (
        <Section title="Pair: intransitive ↔ transitive">
          {partners.map(({ partner, partnerIs }) => (
            <PairRow
              key={partner.id}
              intransitive={partnerIs === 'transitive' ? word : partner}
              transitive={partnerIs === 'transitive' ? partner : word}
              current={word.id}
              onOpenWord={onOpenWord}
            />
          ))}
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Intransitive: something happens (ドアが開く). Transitive: someone does it to something (ドアを開ける).
          </Text>
        </Section>
      ) : null}

      {notes.length > 0 ? (
        <Section title="Good to know">
          {notes.map((note, index) => (
            <View key={index} style={styles.note}>
              <Text style={[styles.bullet, { color: colors.indigoText }]}>•</Text>
              <Text style={[styles.noteText, { color: colors.text }]}>{note}</Text>
            </View>
          ))}
          {partner ? (
            <View style={styles.partnerExample}>
              <RubyText text={partner.example} fontSize={Type.lg} />
              <AudioButton text={partner.example} size={IconSize.md} label="Hear the example" />
            </View>
          ) : null}
        </Section>
      ) : null}

      {word.meanings.length > 0 ? (
        <View onLayout={(e) => (relationsY.current = e.nativeEvent.layout.y)}>
          <Section title="Similar & opposite">
            <WordRelations meanings={word.meanings} onOpenWord={onOpenWord} />
          </Section>
        </View>
      ) : null}

      <NoteCard
        key={word.id}
        subject={{ kind: 'word', id: word.id, text: displayForm(word) }}
        note={word.note}
        onSaved={(note) => setResult((r) => (r?.word ? { ...r, word: { ...r.word, note } } : r))}
      />

      {word.kanji.length > 0 ? (
        <Section title="Written with">
          <View style={styles.kanjiRow}>
            {word.kanji.map((k) => {
              const reading = k.kanjiReading ? boundReading(k.kanjiReading) : '';
              const readingColor =
                k.readingType === 'on' ? colors.indigoText : k.readingType === 'kun' ? colors.sageText : colors.textSecondary;
              return (
                <Pressable
                  key={k.id}
                  onPress={() => onOpenKanji(k.literal)}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${k.literal}${reading ? `, ${reading}` : ''}, ${k.meanings[0] ?? ''}`}
                  style={({ pressed }) => [styles.kanji, { borderColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
                >
                  <Text style={[styles.kanjiLiteral, { color: colors.text }]}>{k.literal}</Text>
                  {/* The line is kept when a kanji has no reading, so the meanings of a row stay level. */}
                  <Text
                    style={[styles.kanjiReading, { color: readingColor }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={MaxScale.label}
                    importantForAccessibility={reading ? 'auto' : 'no'}
                  >
                    {reading || ' '}
                  </Text>
                  <Text style={[styles.kanjiMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
                    {k.meanings[0] ?? ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Section>
      ) : null}

      {savedLines.length > 0 ? (
        <Section title="From your videos">
          {savedLines.map((line) => (
            <SavedLineRow key={line.key} line={line} />
          ))}
        </Section>
      ) : null}

      {shownExamples.length > 0 ? (
        <Section title="Examples">
          {shownExamples.map((example) => (
            <ExampleRow key={example.sentence.id} example={example} />
          ))}
          {exampleList.length > EXAMPLES_SHOWN ? (
            <Pressable
              onPress={() => setMoreExamples((m) => !m)}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [styles.moreExamples, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <Text style={[styles.moreExamplesLabel, { color: colors.indigoText }]}>
                {moreExamples ? 'Fewer examples' : `More examples (${exampleList.length - EXAMPLES_SHOWN})`}
              </Text>
              {moreExamples ? (
                <ChevronUp color={colors.indigoText} size={IconSize.sm} />
              ) : (
                <ChevronDown color={colors.indigoText} size={IconSize.sm} />
              )}
            </Pressable>
          ) : null}
          <Text style={[styles.attribution, { color: colors.textSecondary }]}>Sentences from Tatoeba (CC BY 2.0 FR)</Text>
        </Section>
      ) : null}
    </ScrollView>
  );
}

interface PairRowProps {
  intransitive: RelatedWord | WordDetails;
  transitive: RelatedWord | WordDetails;
  current: number;
  onOpenWord: (word: RelatedWord) => void;
}

/** 開く (opens) ↔ 開ける (opens something); the word being viewed is plain, its partner a link. */
function PairRow({ intransitive, transitive, current, onOpenWord }: PairRowProps) {
  const { colors } = useTheme();
  const side = (word: RelatedWord | WordDetails, label: string) => {
    const isCurrent = word.id === current;
    const related: RelatedWord = {
      id: word.id,
      word: word.word,
      reading: word.reading,
      meaning: word.meaning,
      conjugation: word.conjugation,
    };
    return (
      <Pressable
        onPress={isCurrent ? undefined : () => onOpenWord(related)}
        disabled={isCurrent}
        accessibilityRole={isCurrent ? 'text' : 'button'}
        accessibilityLabel={`${label}: ${word.word}, ${word.reading}, ${word.meaning}`}
        style={({ pressed }) => [
          styles.pairSide,
          {
            borderColor: isCurrent ? colors.border : colors.indigo,
            backgroundColor: isCurrent ? colors.surface : colors.indigoSoft,
            opacity: pressed ? PRESSED_OPACITY : 1,
          },
        ]}
      >
        <Text style={[styles.pairLabel, { color: colors.textSecondary }]}>{label}</Text>
        <Text style={[styles.pairWord, { color: isCurrent ? colors.text : colors.indigoText }]}>{word.word}</Text>
        <Text style={[styles.pairReading, { color: colors.textSecondary }]}>{word.reading}</Text>
        <Text style={[styles.pairMeaning, { color: colors.textSecondary }]} numberOfLines={2}>
          {word.meaning}
        </Text>
      </Pressable>
    );
  };
  return (
    <View style={styles.pair}>
      {side(intransitive, 'Intransitive · が')}
      <Text style={[styles.pairArrow, { color: colors.textSecondary }]}>↔</Text>
      {side(transitive, 'Transitive · を')}
    </View>
  );
}

/**
 * An example with furigana over every word, the word itself highlighted; a quiet tag when the line is a proverb, and
 * an amber ✦ before the English when an AI wrote the line (a word the corpus has no sentence for).
 */
function ExampleRow({ example }: { example: WordExample }) {
  const { colors } = useTheme();
  const { sentence } = example;
  return (
    <View style={[styles.example, { borderBottomColor: colors.border }]}>
      <View style={styles.exampleText}>
        <SentencePieces pieces={example.pieces} fontSize={Type.lg} highlight={example.highlight} />
        <Text
          style={[styles.english, { color: colors.textSecondary }]}
          accessibilityLabel={isAiExample(sentence.flags) ? `${AI_EXAMPLE_LABEL}: ${sentence.english}` : undefined}
        >
          {isAiExample(sentence.flags) ? <Text style={{ color: colors.amberText }}>✦ </Text> : null}
          {sentence.english}
        </Text>
        {isProverb(sentence.flags) ? (
          <Text style={[styles.proverb, { color: colors.amberText, backgroundColor: colors.amberSoft }]}>✦ proverb</Text>
        ) : null}
      </View>
      <AudioButton text={sentence.japanese} size={IconSize.md} label="Read sentence aloud" />
    </View>
  );
}

/** Sentences shown on a word page, and how many are fetched (the rest sit behind "More examples"). */
const EXAMPLES_SHOWN = 5;
const EXAMPLES_STORED = 12;

const styles = StyleSheet.create({
  partnerExample: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: Spacing.md,
    paddingTop: Spacing.lg,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  // The headword and what is said about it: closer together than the sections below.
  top: {
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.md,
  },
  voice: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  kanaHeadword: {
    fontFamily: Fonts.ui,
    fontSize: Type.display,
  },
  naSuffix: {
    fontFamily: Fonts.ui,
    fontSize: Type.display,
    marginLeft: -Spacing.md,
  },
  naHint: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  lists: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  listChip: {
    overflow: 'hidden',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  addList: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  addListLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  meta: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
  },
  sense: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  senseNumber: {
    width: 16,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    paddingTop: 2,
  },
  senseBody: {
    flex: 1,
  },
  gloss: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  pos: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  type: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  jump: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 17,
  },
  pair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  pairSide: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pairLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  pairWord: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
  },
  pairReading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  pairMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    textAlign: 'center',
  },
  pairArrow: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
  },
  note: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  bullet: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 22,
  },
  noteText: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 22,
  },
  kanjiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  kanji: {
    width: 76,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kanjiLiteral: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
  },
  kanjiReading: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    paddingHorizontal: Spacing.xs,
  },
  kanjiMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    paddingHorizontal: Spacing.xs,
  },
  example: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  exampleText: {
    flex: 1,
    gap: 2,
  },
  proverb: {
    alignSelf: 'flex-start',
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    overflow: 'hidden',
  },
  moreExamples: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
  },
  moreExamplesLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  english: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  attribution: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    marginTop: Spacing.xs,
  },
});
