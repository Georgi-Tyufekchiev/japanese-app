import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AudioButton } from '@/components/AudioButton';
import { FeedbackBurst, nextBurst, type Burst } from '@/components/Celebrate';
import { FormText } from '@/components/ConjugationTable';
import { DrillSummary } from '@/components/DrillSummary';
import { PracticeHeader } from '@/components/drills/PracticeHeader';
import { Instruction, QuestionPage, useWordSize } from '@/components/drills/practicePieces';
import { FilledButton } from '@/components/FilledButton';
import { PitchAccent } from '@/components/PitchAccent';
import { RubyWord } from '@/components/RubyWord';
import { EmptyView, LoadingView } from '@/components/StateView';
import { WordBadges } from '@/components/WordBadges';
import { WordHeadword } from '@/components/WordHeadword';
import { IconSize, MaxScale, Spacing, TextStyles, Type } from '@/constants/theme';
import { useArrivalGuard } from '@/hooks/useArrivalGuard';
import { useTheme } from '@/hooks/useTheme';
import { getCustomList, getLessonPage, getWordsInList, updateUiSettings } from '@/services/db';
import { useDisplayStore } from '@/store/displayStore';
import type { Word } from '@/types/kanji';
import { WORD_GROUP_LABELS, wordGroup } from '@/utils/conjugation';
import { fullForm, usuallyKana, wordBadges } from '@/utils/grammarNotes';
import { posLabels } from '@/utils/partOfSpeech';
import { speakAutomatically } from '@/utils/speech';
import { buildReviewCards, politeVerb, type ReviewCard, type ReviewMode } from '@/utils/wordReview';

type Phase = 'loading' | 'error' | 'asking' | 'done';

/**
 * Review a list's words (practice only, nothing is scheduled): "meaning" shows a word and asks what it
 * means and how it is read; "forms" asks for one basic form of each verb and adjective. Self-graded:
 * a card marked Again comes back at the end of the round.
 */
export default function WordListReviewScreen() {
  // `lesson=N` instead of `listId`: the words of a lesson page (its preset words, its notes words and its linked list's).
  const params = useLocalSearchParams<{ listId?: string; lesson?: string; mode: ReviewMode; count?: string }>();
  // Words per round (picked on the list page); the whole list when missing.
  const count = Number(params.count) || undefined;
  const listId = Number(params.listId);
  const lesson = Number(params.lesson) || null;
  const mode: ReviewMode = params.mode === 'forms' || params.mode === 'produce' ? params.mode : 'meaning';
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const politeVerbs = useDisplayStore((s) => s.politeVerbs);
  const furigana = useDisplayStore((s) => s.listFurigana);
  const toggleFurigana = () => {
    useDisplayStore.getState().setListFurigana(!furigana);
    void updateUiSettings({ listFurigana: !furigana }).catch(() => undefined);
  };

  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [queue, setQueue] = useState<ReviewCard[]>([]);
  const [total, setTotal] = useState(0);
  const [revealed, setRevealed] = useState(false);
  // Words got right the first time they came up, and the ones that needed another go.
  const [firstTry, setFirstTry] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [seenAgain, setSeenAgain] = useState<Set<number>>(new Set());
  const [answered, setAnswered] = useState(0);
  const [burst, setBurst] = useState<Burst | null>(null);

  useEffect(() => {
    let active = true;
    const load: Promise<{ name: string; words: Word[] }> = lesson
      ? getLessonPage(lesson, undefined, { lines: false }).then((page) => ({ name: `Lesson ${lesson}`, words: page.words.map((w) => w.word) }))
      : Promise.all([getCustomList(listId), getWordsInList(listId)]).then(([list, words]) => ({
          name: list?.name ?? '',
          words,
        }));
    load
      .then(({ name, words }) => {
        if (!active) return;
        const cards = buildReviewCards(words, mode).slice(0, count);
        setTitle(name);
        setQueue(cards);
        setTotal(cards.length);
        setPhase(cards.length > 0 ? 'asking' : 'done');
      })
      .catch((e: unknown) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : String(e));
        setPhase('error');
      });
    return () => {
      active = false;
    };
  }, [listId, lesson, mode, count]);

  const close = () => router.back();
  const card = queue[0];
  // The card just graded, so a second tap before the next one is drawn grades nothing.
  const gradedAt = useRef(-1);
  const justArrived = useArrivalGuard(card ? `${card.word.id}:${answered}` : null);
  const written = card ? fullForm(card.word) : '';
  // Room for the speaker that joins the word once it is revealed, so its size doesn't change.
  const size = useWordSize(written, 56, 44 + Spacing.ms);

  const reveal = () => {
    if (!card || justArrived()) return;
    setRevealed(true);
    const polite = !card.form && politeVerbs ? politeVerb(card.word) : null;
    speakAutomatically(card.form ? card.form.reading : (polite ?? card.word).reading);
  };

  const grade = (gotIt: boolean) => {
    if (!card || gradedAt.current === answered) return;
    gradedAt.current = answered;
    void Haptics.notificationAsync(
      gotIt ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
    );
    setBurst((b) => nextBurst(b, gotIt, answered));
    setAnswered((n) => n + 1);
    const firstTime = !seenAgain.has(card.word.id);
    if (gotIt && firstTime) setFirstTry((n) => n + 1);
    if (!gotIt && firstTime) {
      setSeenAgain((s) => new Set(s).add(card.word.id));
      setMissed((m) => [...m, card.form ? `${fullForm(card.word)} → ${card.form.label}` : fullForm(card.word)]);
    }
    const rest = queue.slice(1);
    const next = gotIt ? rest : [...rest, card];
    setRevealed(false);
    setQueue(next);
    if (next.length === 0) setPhase('done');
  };

  if (phase === 'loading' || phase === 'error') {
    return (
      <View style={[styles.page, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        {phase === 'error' ? (
          <EmptyView text={error ?? 'This list could not be loaded.'} action={{ label: 'Close', onPress: close }} />
        ) : (
          <LoadingView />
        )}
      </View>
    );
  }

  if (phase === 'done' || !card) {
    return (
      <DrillSummary
        correct={firstTry}
        total={total}
        emptyText={
          mode === 'forms'
            ? 'No verbs, adjectives or nouns in this list.'
            : 'No words in this list yet.'
        }
        missed={missed}
        paddingTop={insets.top}
        paddingBottom={insets.bottom}
        onClose={close}
      />
    );
  }

  const { word, form } = card;
  const kana = usuallyKana(word.senses);
  // Meanings: a verb in its polite ます form until the learner has met the dictionary form.
  const polite = !form && politeVerbs ? politeVerb(word) : null;
  const group = wordGroup(word.conjugation);
  const kind = group ? WORD_GROUP_LABELS[group] : posLabels(word.senses[0]?.pos ?? []).slice(0, 1).join('');
  // Words finished: the ones no longer waiting in the queue.
  const done = total - new Set(queue.map((c) => c.word.id)).size;
  // The English is asked first, so the Japanese only appears with the answer.
  const english = !form && mode === 'produce';
  const ruby = revealed || !!form || (furigana && !kana);

  /** The word, standing in one place: its readings appear over it. */
  const headword =
    polite && !kana ? (
      <RubyWord
        segments={ruby ? polite.furigana : [{ text: polite.written }]}
        conjugation={null}
        fontSize={size}
        maxFontSizeMultiplier={MaxScale.display}
      />
    ) : polite ? (
      <RubyWord segments={[{ text: polite.reading }]} conjugation={null} fontSize={size} maxFontSizeMultiplier={MaxScale.display} />
    ) : (
      <WordHeadword word={ruby ? word : { ...word, furigana: [] }} fontSize={size} ruby />
    );

  const footer = revealed ? (
    <View style={styles.grades}>
      <FilledButton label="Again" tone="miss" onPress={() => grade(false)} style={styles.grow} />
      <FilledButton label="Got it" tone="pass" onPress={() => grade(true)} style={styles.grow} />
    </View>
  ) : (
    <FilledButton label="Show answer" onPress={reveal} />
  );

  return (
    <View style={[styles.page, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <QuestionPage
        header={
          <PracticeHeader index={done} total={total} count={`${done} / ${total}`} title={title} onClose={close} />
        }
        footer={footer}
      >
        <Instruction
          text={form ? 'Say the form' : mode === 'produce' ? 'Say it in Japanese' : 'Recall the meaning'}
          action={
            mode === 'meaning'
              ? { label: 'ふりがな', accessibilityLabel: 'Furigana', selected: furigana, onPress: toggleFurigana }
              : undefined
          }
        />
        {english ? <Text style={[styles.english, { color: colors.text }]}>{word.meaning}</Text> : null}
        {english && kind && !revealed ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{kind}</Text> : null}
        {!english || revealed ? (
          <View style={styles.headRow}>
            <View style={styles.grow}>{headword}</View>
            {revealed && !form ? <AudioButton text={(polite ?? word).reading} size={IconSize.lg} box={44} /> : null}
          </View>
        ) : null}
        {form ? (
          <View>
            <Text style={[styles.ask, { color: colors.indigoText }]}>→ {form.label}</Text>
            <Text style={[styles.detail, { color: colors.textSecondary }]}>{form.meaning}</Text>
          </View>
        ) : null}
        {revealed ? (
          <View style={[styles.answer, { borderTopColor: colors.border }]}>
            {form ? (
              <>
                <View style={styles.headRow}>
                  <View style={styles.grow}>
                    <FormText
                      form={kana ? form.reading : form.written}
                      reading={kana ? undefined : form.reading}
                      base={kana ? word.reading : word.word}
                      accent={form.irregular ? colors.amberText : colors.indigoText}
                      lead
                    />
                  </View>
                  <AudioButton text={form.reading} size={IconSize.lg} box={44} />
                </View>
                {form.irregular ? <Text style={[styles.detail, { color: colors.amberText }]}>Irregular form</Text> : null}
              </>
            ) : (
              <>
                {polite ? null : (
                  <PitchAccent reading={word.reading} accents={word.pitch} fontSize={Type.md} showName={false} />
                )}
                {english ? null : <Text style={[styles.english, { color: colors.text }]}>{word.meaning}</Text>}
                {kind ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{kind}</Text> : null}
                <WordBadges badges={wordBadges(word)} />
              </>
            )}
          </View>
        ) : null}
      </QuestionPage>
      <FeedbackBurst burst={burst} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.ms,
  },
  english: {
    ...TextStyles.title,
  },
  ask: {
    ...TextStyles.sectionTitle,
  },
  detail: {
    ...TextStyles.rowDetail,
  },
  answer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.md,
    gap: Spacing.sm,
  },
  grades: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  grow: {
    flex: 1,
  },
});
