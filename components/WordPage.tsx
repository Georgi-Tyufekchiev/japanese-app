import { useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { ConjugationTable } from '@/components/ConjugationTable';
import { NoteCard } from '@/components/NoteCard';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { SavedLineRow } from '@/components/SavedLineRow';
import { Section } from '@/components/Section';
import { ErrorView, LoadingView } from '@/components/StateView';
import { Examples } from '@/components/word/Examples';
import { PairSection } from '@/components/word/PairSection';
import { WordActions } from '@/components/word/WordActions';
import { WordHead } from '@/components/word/WordHead';
import { WrittenWith } from '@/components/word/WrittenWith';
import { WordRelations } from '@/components/WordRelations';
import { IconSize, PRESSED_OPACITY, ReadingColumn, Spacing, TextStyles, Type } from '@/constants/theme';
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
import { conjugate, formsCode } from '@/utils/conjugation';
import { displayForm, grammarNotes, partnerOf, usuallyKana } from '@/utils/grammarNotes';
import { miscLabels } from '@/utils/miscLabels';
import { posLabels } from '@/utils/partOfSpeech';
import { groupSavedLines, type SavedLine } from '@/utils/savedLines';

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
  /** At the top of the page: a sheet's Done. */
  header?: ReactNode;
}

/**
 * A word: the headword with its first meaning, what to do with it, then under stable headings the other meanings, the
 * forms, its transitive / intransitive partner, grammar notes, related words, the learner's note, its kanji, lines
 * from videos and example sentences. Beginner material comes first; advanced forms sit behind "More forms". The
 * pieces are in components/word/.
 */
export function WordPage({ id, onOpenWord, onOpenKanji, onAddToList, header }: WordPageProps) {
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
  const [attempt, setAttempt] = useState(0);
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
  }, [id, attempt]);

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
    return result?.id === id ? (
      <ErrorView
        text="This word could not be loaded."
        onRetry={() => {
          setResult(null);
          setAttempt((n) => n + 1);
        }}
      />
    ) : (
      <LoadingView />
    );
  }

  const kana = usuallyKana(word.senses);
  const forms = conjugate(word.word, word.reading, formsCode(word));
  const notes = grammarNotes(word);
  const partner = partnerOf(word);
  const firstPos = word.senses[0]?.pos.join(' ') ?? '';
  const relationCount = word.meanings.reduce((n, m) => n + m.synonyms.length + m.antonyms.length, 0);

  return (
    <ScrollView ref={scrollRef} style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={styles.top}>
        {header}
        <WordHead word={word} />
        <WordActions
          listed={word.lists.length > 0}
          mine={mine}
          knowledge={knowledge}
          onLists={() => onAddToList(word)}
          onToggleMine={toggleMine}
          onToggleKnown={toggleKnown}
        />
        {word.lists.length > 0 ? (
          <Text style={[styles.quiet, { color: colors.textSecondary }]}>
            In {word.lists.map((list) => `“${list.name}”`).join(', ')}
          </Text>
        ) : null}
        {relationCount > 0 ? (
          <Pressable
            onPress={() => scrollRef.current?.scrollTo({ y: relationsY.current, animated: true })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.jump, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <Text style={[styles.quiet, { color: colors.indigoText }]}>≈ ↔ {relationCount} similar & opposite words</Text>
          </Pressable>
        ) : null}
      </View>

      {word.senses.length > 1 ? (
        <Section title="More meanings">
          {word.senses.slice(1).map((sense, index) => {
            // The first sense's part of speech is the type line above; repeat it only where it changes.
            const tags = [...(sense.pos.join(' ') !== firstPos ? posLabels(sense.pos) : []), ...miscLabels(sense.misc)];
            return (
              <View key={index} style={styles.sense}>
                <Text style={[styles.senseNumber, { color: colors.textSecondary }]}>{index + 2}</Text>
                <View style={styles.senseBody}>
                  <Text style={[styles.gloss, { color: colors.text }]}>{sense.glosses.join('; ')}</Text>
                  {tags.length > 0 ? (
                    <Text style={[styles.quiet, { color: colors.textSecondary }]}>{tags.join(' · ')}</Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </Section>
      ) : null}

      {forms.length > 0 ? (
        <Section title="Forms">
          <ConjugationTable key={word.id} forms={forms} base={{ written: word.word, reading: word.reading }} kana={kana} />
        </Section>
      ) : null}

      <PairSection word={word} onOpenWord={onOpenWord} />

      {notes.length > 0 ? (
        <Section title="Good to know">
          {notes.map((note, index) => (
            <RubyNote key={index} text={note} style={[styles.gloss, { color: colors.text }]} />
          ))}
          {partner ? (
            <View style={styles.partnerExample}>
              <RubyText text={partner.example} fontSize={Type.xl} />
              <AudioButton text={partner.example} size={IconSize.md} label="Hear the example" box={44} />
            </View>
          ) : null}
        </Section>
      ) : null}

      {word.meanings.length > 0 ? (
        <View onLayout={(e) => (relationsY.current = e.nativeEvent.layout.y)}>
          <Section title="Related">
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

      <WrittenWith word={word} onOpenKanji={onOpenKanji} />

      {savedLines.length > 0 ? (
        <Section title="From your videos">
          <View>
            {groupSavedLines(savedLines).map(({ line }) => (
              <SavedLineRow key={line.key} line={line} />
            ))}
          </View>
        </Section>
      ) : null}

      <Examples list={examples?.id === id ? examples.list : []} />
    </ScrollView>
  );
}

/** How many example sentences are fetched. */
const EXAMPLES_STORED = 12;

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  // The headword and what is done with it: closer together than the sections below.
  top: {
    gap: Spacing.ms,
  },
  quiet: {
    ...TextStyles.rowDetail,
  },
  jump: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  sense: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  senseNumber: {
    ...TextStyles.rowDetail,
    lineHeight: 24,
    minWidth: Spacing.md,
    fontVariant: ['tabular-nums'],
  },
  senseBody: {
    flex: 1,
  },
  gloss: {
    ...TextStyles.body,
  },
  partnerExample: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
});
