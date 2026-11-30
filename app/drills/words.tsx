import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AudioButton } from '@/components/AudioButton';
import { FeedbackBurst, nextBurst, type Burst } from '@/components/Celebrate';
import { FormText } from '@/components/ConjugationTable';
import { DrillSummary } from '@/components/DrillSummary';
import { FilledButton } from '@/components/FilledButton';
import { PitchAccent } from '@/components/PitchAccent';
import { RubyText } from '@/components/RubyText';
import { WordBadges } from '@/components/WordBadges';
import { WordHeadword } from '@/components/WordHeadword';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getCustomList, getLessonPage, getWordsInList, updateUiSettings } from '@/services/db';
import { useDisplayStore } from '@/store/displayStore';
import type { Word } from '@/types/kanji';
import { WORD_GROUP_LABELS, wordGroup } from '@/utils/conjugation';
import { fullForm, usuallyKana, wordBadges } from '@/utils/grammarNotes';
import { posLabels } from '@/utils/partOfSpeech';
import { speakJapanese } from '@/utils/speech';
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

  const reveal = () => {
    if (!card) return;
    setRevealed(true);
    const polite = !card.form && politeVerbs ? politeVerb(card.word) : null;
    void speakJapanese(card.form ? card.form.reading : (polite ?? card.word).reading);
  };

  const grade = (gotIt: boolean) => {
    if (!card) return;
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
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        {phase === 'error' ? (
          <>
            <Text style={[styles.body, { color: colors.vermilionText }]}>{error}</Text>
            <FilledButton label="Close" onPress={close} />
          </>
        ) : (
          <ActivityIndicator color={colors.indigo} />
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

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="End review">
          <X color={colors.textSecondary} size={IconSize.lg} />
        </Pressable>
        <View style={styles.headerMiddle}>
          <Text style={[styles.progress, { color: colors.textSecondary }]}>
            {done} / {total}
          </Text>
        </View>
        {mode === 'meaning' ? (
          <Pressable
            onPress={toggleFurigana}
            hitSlop={8}
            accessibilityRole="switch"
            accessibilityState={{ checked: furigana }}
            accessibilityLabel="Furigana"
            style={[styles.furiganaToggle, { backgroundColor: furigana ? colors.indigoSoft : 'transparent', borderColor: colors.indigo }]}
          >
            <Text style={[styles.furiganaLabel, { color: colors.indigoText }]}>ふりがな</Text>
          </Pressable>
        ) : (
          <View style={styles.headerSpacer} />
        )}
      </View>
      <Text style={[styles.listName, { color: colors.textSecondary }]} numberOfLines={1}>
        {title} · {mode === 'forms' ? 'forms' : mode === 'produce' ? 'English to Japanese' : 'meanings'}
      </Text>

      <View style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {form ? (
          <>
            <WordHeadword word={word} fontSize={Type.display} />
            <Text style={[styles.reading, { color: colors.textSecondary }]}>{kana ? '' : word.reading}</Text>
            <Text style={[styles.ask, { color: colors.indigoText }]}>→ {form.label}</Text>
            <Text style={[styles.hint, { color: colors.textSecondary }]}>{form.meaning}</Text>
            {revealed ? (
              <View style={styles.answer}>
                <View style={styles.answerRow}>
                  <FormText
                    form={kana ? form.reading : form.written}
                    base={kana ? word.reading : word.word}
                    accent={form.irregular ? colors.amberText : colors.indigoText}
                  />
                  <AudioButton text={form.reading} size={IconSize.lg} />
                </View>
                {!kana && form.reading !== form.written ? (
                  <Text style={[styles.reading, { color: colors.textSecondary }]}>{form.reading}</Text>
                ) : null}
                {form.irregular ? (
                  <Text style={[styles.irregular, { color: colors.amberText }]}>irregular form</Text>
                ) : null}
              </View>
            ) : null}
          </>
        ) : revealed ? (
          <>
            <View style={styles.answerRow}>
              {kana ? (
                <Text style={[styles.kanaWord, { color: colors.text }]}>{(polite ?? word).reading}</Text>
              ) : (
                <RubyText segments={(polite ?? word).furigana} fontSize={Type.display} />
              )}
              <AudioButton text={(polite ?? word).reading} size={IconSize.lg} />
            </View>
            {polite ? null : (
              <PitchAccent reading={word.reading} accents={word.pitch} fontSize={Type.md} showName={false} />
            )}
            <Text style={[styles.meaning, { color: colors.text }]}>{word.meaning}</Text>
            {kind ? <Text style={[styles.hint, { color: colors.textSecondary }]}>{kind}</Text> : null}
            <WordBadges badges={wordBadges(word)} />
          </>
        ) : mode === 'produce' ? (
          <>
            <Text style={[styles.meaning, { color: colors.text }]}>{word.meaning}</Text>
            {kind ? <Text style={[styles.hint, { color: colors.textSecondary }]}>{kind}</Text> : null}
            <Text style={[styles.hint, { color: colors.textSecondary }]}>How do you say it in Japanese?</Text>
          </>
        ) : (
          <>
            {furigana && !kana ? (
              <View style={styles.answerRow}>
                <RubyText segments={(polite ?? word).furigana} fontSize={Type.display} />
                {!polite && word.conjugation === 'adj-na' ? (
                  <Text style={[styles.naSuffix, { color: colors.amberText }]}>な</Text>
                ) : null}
                {!polite && word.conjugation === 'adj-no' ? (
                  <Text style={[styles.naSuffix, { color: colors.textSecondary }]}>の</Text>
                ) : null}
              </View>
            ) : polite ? (
              <Text style={[styles.politeWord, { color: colors.text }]}>{kana ? polite.reading : polite.written}</Text>
            ) : (
              <WordHeadword word={word} fontSize={44} />
            )}
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              {furigana && !kana ? 'What does it mean?' : 'What does it mean, and how is it read?'}
            </Text>
          </>
        )}
      </View>

      <View style={styles.footer}>
        {revealed ? (
          <View style={styles.grades}>
            <Pressable
              onPress={() => grade(false)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.grade,
                { borderColor: colors.vermilion, backgroundColor: colors.vermilionSoft, opacity: pressed ? PRESSED_OPACITY : 1 },
              ]}
            >
              <Text style={[styles.gradeLabel, { color: colors.vermilionText }]}>Again</Text>
            </Pressable>
            <Pressable
              onPress={() => grade(true)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.grade,
                { borderColor: colors.sage, backgroundColor: colors.sageSoft, opacity: pressed ? PRESSED_OPACITY : 1 },
              ]}
            >
              <Text style={[styles.gradeLabel, { color: colors.sageText }]}>Got it</Text>
            </Pressable>
          </View>
        ) : (
          <FilledButton label="Show" onPress={reveal} />
        )}
      </View>
      <FeedbackBurst burst={burst} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.md,
    gap: Spacing.md,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
  },
  headerMiddle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  headerSpacer: {
    width: 26,
  },
  progress: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  listName: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
    marginTop: -Spacing.sm,
  },
  prompt: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.lg,
    gap: Spacing.sm,
    alignItems: 'center',
    minHeight: 240,
    justifyContent: 'center',
  },
  answer: {
    alignItems: 'center',
    gap: 2,
    marginTop: Spacing.sm,
  },
  answerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  kanaWord: {
    fontFamily: Fonts.ui,
    fontSize: Type.display,
  },
  furiganaToggle: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  furiganaLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  naSuffix: {
    fontFamily: Fonts.ui,
    fontSize: Type.xxl,
  },
  politeWord: {
    fontFamily: Fonts.ui,
    fontSize: 44,
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  ask: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    fontWeight: '600',
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    textAlign: 'center',
  },
  irregular: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  footer: {
    marginTop: 'auto',
  },
  grades: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  grade: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  gradeLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.button,
    fontWeight: '600',
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
});
