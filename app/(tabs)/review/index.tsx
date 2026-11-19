import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Headphones,
  Languages,
  Layers,
  ListChecks,
  ListFilter,
  Pencil,
  PencilLine,
  RotateCcw,
  Settings2,
  Shuffle,
  SquareDashed,
  Star,
  Target,
} from 'lucide-react-native';
import { useCallback, useLayoutEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { FadeIn } from '@/components/Motion';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';
import { MixSheet } from '@/components/review/MixSheet';
import { QueueRow } from '@/components/review/QueueRow';
import { ReviewRow } from '@/components/review/ReviewRow';
import { ReviewSettingsSheet } from '@/components/review/ReviewSettingsSheet';
import { Section } from '@/components/Section';
import { Fonts, HEADER_BUTTON_INSET, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useTheme } from '@/hooks/useTheme';
import {
  countMyWords,
  countSlippingCards,
  getCustomLists,
  getDrillSettings,
  getFlashcardQueue,
  getFlashcardSettings,
  getMixedFlashcards,
  getMixSettings,
  getProductionPracticeQueue,
  getTroubleKanji,
  getUiSettings,
  getWritingQueue,
  getWritingSettings,
  updateDrillSettings,
  updateMixSettings,
  updateUiSettings,
  updateWritingSettings,
} from '@/services/db';
import { JLPT_LEVELS, type CustomList, type TroubleKanji } from '@/types/kanji';
import {
  decodeWritingSource,
  DRILL_DIFFICULTIES,
  encodeWritingSource,
  type DrillDifficulty,
  type DrillSettings,
  type FlashcardQueue,
  type FlashcardSettings,
  type MixedCards,
  type MixSettings,
  type WritingQueue,
  type WritingSettings,
} from '@/types/review';
import { reviewHeadline } from '@/utils/encouragement';
import { mixTotal } from '@/utils/mixedReview';
import { estimateMinutes } from '@/utils/today';

interface ReviewState {
  settings: WritingSettings;
  lists: CustomList[];
  queue: WritingQueue;
  /** Kanji due today outside the chosen source (0 for All kanji): the session can't reach them. */
  dueOutside: number;
  cardSettings: FlashcardSettings;
  cards: FlashcardQueue;
  /** My words: their own deck. */
  myWords: FlashcardQueue;
  /** How many words are in My words (the tile shows once there are any). */
  myWordsCount: number;
  trouble: TroubleKanji[];
  /** Flashcards that keep slipping (SLIP_LAPSES). */
  slipping: number;
  showIntro: boolean;
  drill: DrillSettings;
  mix: MixSettings;
  /** What the mixed review would hold now, per kind. */
  mixCards: MixedCards;
  /** Some English -> Japanese card can be practised now (the Practice tile shows). */
  produceReady: boolean;
}

const DIFFICULTY_OPTIONS: Option<DrillDifficulty>[] = DRILL_DIFFICULTIES.map((level) => ({
  value: level,
  label: {
    easy: 'Easy · beginner words, a clue for each kanji',
    normal: 'Normal · clues behind a Hint button',
    hard: 'Hard · no clues, lookalike choices',
  }[level],
}));
const DIFFICULTY_LABELS: Record<DrillDifficulty, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };

const FADE_STEP = 40;

/** Whether "More practice" is open: kept while the app runs, so coming back to the tab keeps it; not a setting. */
let morePracticeOpen = false;

/**
 * Review, "what can I practise?": a cheerful headline, today's writing review, flashcards and My words as rows, then
 * Practice as one plain list (mixed review, English -> Japanese, Compounds, lists, tricky kanji and cards that keep
 * slipping when there are any) with the other drills under "More practice". Writing progress (the box ladder) and the
 * JLPT rings live at the top of the Kanji tab. Settings live behind the gear.
 */
export default function ReviewScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { colors } = useTheme();
  const { stats } = useDashboardStats();
  const [state, setState] = useState<ReviewState | null>(null);
  const [moreOpen, setMoreOpenState] = useState(morePracticeOpen);
  const setMoreOpen = (open: boolean) => {
    morePracticeOpen = open;
    setMoreOpenState(open);
  };
  const [pickingSource, setPickingSource] = useState(false);
  const [pickingDifficulty, setPickingDifficulty] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mixOpen, setMixOpen] = useState(false);
  // Which practice is asking "how many?" before it starts.
  const [countFor, setCountFor] = useState<'writing' | 'flashcards' | 'myWords' | 'production' | null>(null);
  // Bumped after a settings change so the queue preview reloads.
  const [revision, setRevision] = useState(0);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => setSettingsOpen(true)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Review settings"
          style={styles.gear}
        >
          <Settings2 color={colors.indigo} size={IconSize.lg} />
        </Pressable>
      ),
    });
  }, [navigation, colors.indigo]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const [settings, lists, cardSettings, savedMix] = await Promise.all([
          getWritingSettings(),
          getCustomLists(),
          getFlashcardSettings(),
          getMixSettings(),
        ]);
        // A deleted list falls back to all kanji.
        const saved = settings.source;
        const source =
          saved.kind === 'list' && !lists.some((l) => l.id === saved.listId) ? ({ kind: 'all' } as const) : saved;
        // A deleted list (or one without words any more) is no longer offered for the mixed review.
        const usable = (id: number | null) => (lists.some((l) => l.id === id && l.wordCount > 0) ? id : null);
        const mix = {
          ...savedMix,
          verbListId: usable(savedMix.verbListId),
          adjectiveListId: usable(savedMix.adjectiveListId),
          extraLists: savedMix.extraLists.filter((extra) => usable(extra.listId) !== null),
        };
        const [queue, allDue, cards, myWords, myWordsCount, trouble, slipping, ui, drill, mixCards, produceCards] = await Promise.all([
          getWritingQueue(source, settings.dailyNewLimit),
          source.kind === 'all' ? null : getWritingQueue({ kind: 'all' }, 0),
          getFlashcardQueue(cardSettings),
          getFlashcardQueue(cardSettings, new Date(), 'mine'),
          countMyWords(),
          getTroubleKanji(),
          countSlippingCards(),
          getUiSettings(),
          getDrillSettings(),
          getMixedFlashcards(mix),
          getProductionPracticeQueue([], 1),
        ]);
        if (active) {
          setState({
            settings: { ...settings, source },
            lists,
            queue,
            dueOutside: allDue ? allDue.due.length + allDue.waiting - (queue.due.length + queue.waiting) : 0,
            cardSettings,
            cards,
            myWords,
            myWordsCount,
            trouble,
            slipping,
            showIntro: !ui.reviewIntroDismissed,
            drill,
            mix,
            mixCards,
            produceReady: produceCards.length > 0,
          });
        }
      })().catch((e: unknown) => Alert.alert('Could not load reviews', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- revision only triggers a reload
    }, [revision]),
  );

  const save = (update: Promise<unknown>) => {
    update
      .then(() => setRevision((r) => r + 1))
      .catch((e: unknown) => Alert.alert('Could not save setting', e instanceof Error ? e.message : String(e)));
  };
  const change = (changes: Partial<WritingSettings>) => save(updateWritingSettings(changes));
  const setIntroDismissed = (reviewIntroDismissed: boolean) => save(updateUiSettings({ reviewIntroDismissed }));

  const sourceOptions: Option<string>[] = [
    { value: 'all', label: 'All kanji' },
    ...JLPT_LEVELS.map((level) => ({ value: `jlpt:${level}`, label: `JLPT N${level}` })),
    ...(state?.lists ?? []).map((list) => ({ value: `list:${list.id}`, label: `List: ${list.name}` })),
  ];
  const sourceKey = state ? encodeWritingSource(state.settings.source) : 'all';
  const sourceLabel = sourceOptions.find((o) => o.value === sourceKey)?.label ?? 'All kanji';
  const due = state?.queue.due.length ?? 0;
  const fresh = state?.queue.fresh.length ?? 0;
  const cardsDue = state?.cards.due.length ?? 0;
  const cardsNew = state?.cards.fresh.length ?? 0;
  const myDue = state?.myWords.due.length ?? 0;
  const myNew = state?.myWords.fresh.length ?? 0;
  const writingLeft = due + fresh;
  const cardsLeft = cardsDue + cardsNew;
  const myLeft = myDue + myNew;
  // Due reviews past the daily limit (Review settings): they wait for the next day.
  const waiting = state ? state.queue.waiting + state.cards.waiting + state.myWords.waiting : 0;
  const started = stats ? stats.totalKanji - stats.newCount : 0;
  const mixCount = state ? mixTotal(state.mixCards) : 0;
  const headline = reviewHeadline(writingLeft + cardsLeft + myLeft, started);
  const minutes = estimateMinutes(writingLeft, cardsLeft + myLeft);

  const noKanji = started === 0;
  const mixDetail = mixCount > 0 ? `${mixCount} cards ready` : 'Kanji, words from your lists';
  const listCount = state?.lists.length ?? 0;
  const listsDetail = listCount > 0 ? `${listCount} ${listCount === 1 ? 'list' : 'lists'}` : 'Group kanji & words';

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <FadeIn style={styles.headline}>
        <Text style={[styles.headlineJa, { color: colors.text }]}>{headline.ja}</Text>
        <Text style={[styles.headlineEn, { color: colors.textSecondary }]} lineBreakStrategyIOS="push-out">
          {state && writingLeft + cardsLeft + myLeft > 0
            ? `${writingLeft + cardsLeft + myLeft} to review today · about ${minutes} min`
            : headline.en}
          {waiting > 0 ? ` · ${waiting} more wait for tomorrow (daily limit)` : ''}
        </Text>
      </FadeIn>

      {state?.showIntro ? (
        <Section title="How reviewing works">
          <IntroLine
            title="Writing review"
            body="Write each kanji from its meaning and readings, then check yourself. Each pass spaces its reviews further apart and it climbs the boxes as you keep remembering it; a fail brings it back tomorrow."
          />
          <IntroLine
            title="Flashcards"
            body="See a kanji or word and recall its readings and meaning; rate how well you knew it and the next date is picked for you."
          />
          <IntroLine
            title="My words"
            body="Words you add yourself (the ★ on a word page, a whole list, or an import) become flashcards with a daily limit of their own, so they never crowd out your kanji."
          />
          <IntroLine
            title="Practice"
            body="Mixed review, word drills and tricky kanji: extra practice whenever you like. Drills never move kanji up, so they can't skip reviews."
          />
          <FilledButton
            label="Got it"
            variant="outline"
            size="small"
            onPress={() => setIntroDismissed(true)}
            style={styles.gotIt}
          />
        </Section>
      ) : null}

      {/* Today's queues: one row each; the writing review's source chip sits under its row, a button of its own. */}
      <FadeIn delay={FADE_STEP} style={styles.queues}>
        <QueueRow
          icon={Pencil}
          title="Writing"
          accent="indigo"
          left={state ? writingLeft : null}
          detail={`${due} due · ${fresh} new`}
          action={writingLeft === 0 ? 'Practice more' : 'Start'}
          disabled={!state}
          onPress={() =>
            writingLeft === 0
              ? setCountFor('writing')
              : router.push({ pathname: '/session', params: { source: sourceKey } })
          }
        />
        <View style={[styles.underRow, styles.sourceRow]}>
          <Pressable
            onPress={() => setPickingSource(true)}
            hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={`Writing review: kanji come from ${sourceLabel}. Change`}
            style={({ pressed }) => [
              styles.chip,
              styles.sourceChip,
              { backgroundColor: colors.indigoSoft, borderColor: colors.indigo, opacity: pressed ? PRESSED_OPACITY : 1 },
            ]}
          >
            <ListFilter color={colors.indigo} size={IconSize.sm} />
            <Text style={[styles.chipLabel, { color: colors.indigoText }]} numberOfLines={1} maxFontSizeMultiplier={MaxScale.label}>
              {sourceLabel}
            </Text>
            <ChevronDown color={colors.indigo} size={IconSize.sm} />
          </Pressable>
        </View>
        {state && state.dueOutside > 0 ? (
          <Pressable
            onPress={() => router.push({ pathname: '/session', params: { source: 'all', dueOnly: '1' } })}
            accessibilityRole="button"
            accessibilityLabel={`${state.dueOutside} more due outside ${sourceLabel}. Review all ${state.queue.due.length + state.dueOutside} due`}
            style={({ pressed }) => [styles.underRow, styles.outside, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <Text style={[styles.outsideText, { color: colors.textSecondary }]}>
              {state.dueOutside} more {state.dueOutside === 1 ? 'kanji is' : 'kanji are'} due outside {sourceLabel}.
            </Text>
            <Text style={[styles.outsideAction, { color: colors.indigoText }]}>
              Review all {state.queue.due.length + state.dueOutside} due
            </Text>
          </Pressable>
        ) : null}
        <QueueRow
          icon={Layers}
          title="Flashcards"
          accent="sage"
          left={state ? cardsLeft : null}
          detail={noKanji ? 'After your first kanji' : `${cardsDue} due · ${cardsNew} new`}
          action={cardsLeft === 0 ? 'Practice more' : 'Study'}
          disabled={!state || (cardsLeft === 0 && noKanji)}
          onPress={() => (cardsLeft === 0 ? setCountFor('flashcards') : router.push('/flashcards'))}
        />
        {state ? (
          state.myWordsCount > 0 ? (
            <QueueRow
              icon={Star}
              title="My words"
              accent="amber"
              left={myLeft}
              detail={`${myDue} due · ${myNew} new · ${state.myWordsCount} words`}
              action={myLeft === 0 ? 'Practice more' : 'Study'}
              onPress={() =>
                myLeft === 0 ? setCountFor('myWords') : router.push({ pathname: '/flashcards', params: { deck: 'mine' } })
              }
            />
          ) : (
            <QueueRow
              icon={Star}
              title="My words"
              accent="amber"
              left={null}
              empty="★"
              detail="Tap ★ on a word, or import"
              action="Add words"
              onPress={() => router.navigate('/words/my-words')}
            />
          )
        ) : null}
      </FadeIn>

      <FadeIn delay={FADE_STEP * 2}>
        <Section
          title="Practice"
          action={
            <Pressable
              onPress={() => setPickingDifficulty(true)}
              disabled={!state}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Drill difficulty: ${state ? DIFFICULTY_LABELS[state.drill.difficulty] : ''}. Change`}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: colors.indigoSoft, borderColor: colors.indigo, opacity: pressed ? PRESSED_OPACITY : 1 },
              ]}
            >
              <Text style={[styles.chipLabel, { color: colors.indigoText }]} numberOfLines={1} maxFontSizeMultiplier={MaxScale.label}>
                Drills · {state ? DIFFICULTY_LABELS[state.drill.difficulty] : '–'}
              </Text>
              <ChevronDown color={colors.indigo} size={IconSize.sm} />
            </Pressable>
          }
        >
          <View style={styles.rows}>
            <ReviewRow
              icon={Shuffle}
              title="Mixed review"
              detail={mixDetail}
              disabled={!state}
              accessibilityLabel={`Mixed review: ${mixDetail}`}
              onPress={() => setMixOpen(true)}
            />
            {state && state.produceReady ? (
              <ReviewRow
                icon={Languages}
                title="English → Japanese"
                detail="Say it in Japanese"
                accessibilityLabel="English to Japanese: say it in Japanese"
                onPress={() => setCountFor('production')}
              />
            ) : null}
            <ReviewRow
              icon={PencilLine}
              title="Compounds"
              detail="Write whole words, kanji by kanji"
              disabled={noKanji}
              accessibilityLabel="Compounds drill: write whole words, kanji by kanji"
              onPress={() => router.push('/drills/compounds')}
            />
            <ReviewRow
              icon={ListChecks}
              title="Lists"
              detail={listsDetail}
              accessibilityLabel={`Lists: ${listsDetail}`}
              onPress={() => router.push('/words/lists', { withAnchor: true })}
            />
            {state && state.trouble.length > 0 ? (
              <ReviewRow
                icon={Target}
                tone="amber"
                title="Tricky kanji"
                detail={`${state.trouble.length} to revisit: ${state.trouble
                  .slice(0, 3)
                  .map((k) => k.literal)
                  .join(' ')}`}
                accessibilityLabel={`Tricky kanji: ${state.trouble.length} to revisit`}
                onPress={() => router.push('/kanji/trouble', { withAnchor: true })}
              />
            ) : null}
            {state && state.slipping > 0 ? (
              <ReviewRow
                icon={RotateCcw}
                tone="amber"
                title={`${state.slipping} ${state.slipping === 1 ? 'card keeps' : 'cards keep'} slipping`}
                detail="a note may help"
                accessibilityLabel={`${state.slipping} ${state.slipping === 1 ? 'card keeps' : 'cards keep'} slipping: forgotten again and again. A note may help`}
                onPress={() => router.push({ pathname: '/flashcards', params: { slipping: '1' } })}
              />
            ) : null}

            <Pressable
              onPress={() => setMoreOpen(!moreOpen)}
              accessibilityRole="button"
              accessibilityLabel="More practice: Fill the gap, Readings, Listening"
              accessibilityState={{ expanded: moreOpen }}
              style={({ pressed }) => [styles.more, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <Text style={[styles.moreLabel, { color: colors.textSecondary }]}>More practice</Text>
              {moreOpen ? (
                <ChevronUp color={colors.textSecondary} size={IconSize.sm} />
              ) : (
                <ChevronDown color={colors.textSecondary} size={IconSize.sm} />
              )}
            </Pressable>
            {moreOpen ? (
              <>
                <ReviewRow
                  icon={SquareDashed}
                  title="Fill the gap"
                  detail="Find the missing kanji"
                  disabled={noKanji}
                  accessibilityLabel="Fill the gap drill: find the missing kanji"
                  onPress={() => router.push('/drills/cloze')}
                />
                <ReviewRow
                  icon={BookOpen}
                  title="Readings"
                  detail="How is this word read?"
                  disabled={noKanji}
                  accessibilityLabel="Readings drill: how is this word read?"
                  onPress={() => router.push('/drills/reading')}
                />
                <ReviewRow
                  icon={Headphones}
                  title="Listening"
                  detail="Hear a word, pick it out"
                  disabled={noKanji}
                  accessibilityLabel="Listening drill: hear a word, pick it out"
                  onPress={() => router.push('/drills/listening')}
                />
              </>
            ) : null}
          </View>
          {noKanji ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              Drills use the kanji you have started: begin with a writing review.
            </Text>
          ) : null}
        </Section>
      </FadeIn>

      <OptionSheet
        visible={pickingSource}
        title="Kanji come from"
        options={sourceOptions}
        selected={sourceKey}
        onSelect={(value) => {
          setPickingSource(false);
          change({ source: decodeWritingSource(value) });
        }}
        onClose={() => setPickingSource(false)}
      />
      <OptionSheet<DrillDifficulty>
        visible={pickingDifficulty}
        title="Drill difficulty"
        options={DIFFICULTY_OPTIONS}
        selected={state?.drill.difficulty ?? 'easy'}
        onSelect={(difficulty) => save(updateDrillSettings({ difficulty }))}
        onClose={() => setPickingDifficulty(false)}
      />
      <MixSheet
        visible={mixOpen}
        mix={state?.mix ?? null}
        cards={state?.mixCards ?? null}
        lists={(state?.lists ?? []).filter((list) => list.wordCount > 0)}
        onChange={(changes) => save(updateMixSettings(changes))}
        onStart={() => router.push({ pathname: '/flashcards', params: { mix: '1' } })}
        onClose={() => setMixOpen(false)}
      />
      <ReviewSettingsSheet
        visible={settingsOpen}
        onChanged={() => setRevision((r) => r + 1)}
        onShowIntro={() => {
          setSettingsOpen(false);
          setIntroDismissed(false);
        }}
        onClose={() => setSettingsOpen(false)}
      />
      <PracticeCountSheet
        visible={countFor !== null}
        noun={countFor === 'writing' ? 'kanji' : countFor === 'myWords' ? 'words' : 'cards'}
        onStart={(count) =>
          router.push(
            countFor === 'flashcards'
              ? { pathname: '/flashcards', params: { mode: 'practice', count } }
              : countFor === 'production'
                ? { pathname: '/flashcards', params: { mode: 'practice', count, produce: '1' } }
                : countFor === 'myWords'
                  ? { pathname: '/flashcards', params: { mode: 'practice', count, deck: 'mine' } }
                  : { pathname: '/session', params: { source: sourceKey, mode: 'practice', count } },
          )
        }
        onClose={() => setCountFor(null)}
      />
    </ScrollView>
  );
}

function IntroLine({ title, body }: { title: string; body: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.introLine}>
      <Text style={[styles.introTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.introBody, { color: colors.textSecondary }]}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  gear: {
    paddingHorizontal: HEADER_BUTTON_INSET,
  },
  headline: {
    gap: 2,
    paddingTop: Spacing.xs,
  },
  headlineJa: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
  },
  headlineEn: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  queues: {
    gap: Spacing.xs,
  },
  // Lines under a queue row start where its title does (past the icon).
  underRow: {
    flexDirection: 'row',
    paddingLeft: Spacing.xs + IconSize.md + Spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    maxWidth: 220,
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
  },
  // The chip is ~35 pt tall (13 pt text, 17 line + 2 x 8 padding + 2 border); with the 4 pt gap plus 4 pt margin
  // on each side the 6 pt slop reaches 47 pt without touching the rows above and below.
  sourceRow: {
    marginVertical: Spacing.xs,
  },
  sourceChip: {
    paddingVertical: 8,
  },
  chipLabel: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  outside: {
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: Spacing.sm,
    minHeight: 44,
    alignContent: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xs,
  },
  outsideText: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  outsideAction: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  rows: {
    gap: Spacing.xs,
  },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
    paddingHorizontal: Spacing.xs,
  },
  moreLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  introLine: {
    gap: 2,
  },
  introTitle: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  introBody: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
  },
  gotIt: {
    alignSelf: 'flex-start',
  },
});
