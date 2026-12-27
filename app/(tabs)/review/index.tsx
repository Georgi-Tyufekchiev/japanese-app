import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { ChevronDown, ListFilter, Settings2 } from 'lucide-react-native';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { InfoButton } from '@/components/InfoButton';
import { ListRow } from '@/components/ListRow';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';
import { PracticeSheet } from '@/components/review/PracticeSheet';
import { QueueRow } from '@/components/review/QueueRow';
import { ReviewSettingsSheet } from '@/components/review/ReviewSettingsSheet';
import { HeaderAction } from '@/components/navigation/HeaderAction';
import { Section } from '@/components/Section';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, ReadingColumn, Spacing, TextStyles, Type } from '@/constants/theme';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { useDataRevision } from '@/store/dataRevision';
import {
  countMyWords,
  getCustomLists,
  getDrillSettings,
  getReviewPractice,
  getReviewQueues,
  getReviewWritingQueues,
  getTroubleKanji,
  updateWritingSettings,
  type ReviewPractice,
  type ReviewQueues,
} from '@/services/db';
import { JLPT_LEVELS, type CustomList, type TroubleKanji } from '@/types/kanji';
import { decodeWritingSource, encodeWritingSource, type DrillSettings, type WritingSettings } from '@/types/review';
import { reviewHeadline } from '@/utils/encouragement';
import { writingSourceSettingFor } from '@/utils/listRefs';
import { practiceChoiceDetail } from '@/utils/practiceChoice';
import { reviewTotals, studyWords } from '@/utils/today';

/** The queues (`getReviewQueues`: the writing source, Writing, Kanji, Words, cards that keep slipping) and the rest. */
interface ReviewState extends ReviewQueues {
  /** What each queue did today and could practise (`getReviewPractice`). */
  rounds: ReviewPractice;
  lists: CustomList[];
  /** How many words are in My words (the tile shows once there are any). */
  myWordsCount: number;
  trouble: TroubleKanji[];
  /** The Practice sheet's remembered choices, for the Practice row. */
  practice: DrillSettings;
}

/**
 * Review, "what can I practise?": how much is left, today's queues (Writing with its source, Kanji, My words) as rows
 * that start them, then extra practice: a drill (the Practice sheet, docs/practice.md), tricky kanji and cards that
 * keep slipping when there are any, and the study history. Writing progress (the box ladder) and the JLPT rings live at
 * the top of the Kanji tab. Settings live behind the header's sliders.
 */
export default function ReviewScreen() {
  const router = useRouter();
  const routes = useStackRoutes();
  const navigation = useNavigation();
  const { colors } = useTheme();
  // A sync, a restore or coming back to the front (perhaps on a new day): load again while the tab is open.
  const dataRevision = useDataRevision((s) => s.revision);
  const { stats } = useDashboardStats(dataRevision);
  const [state, setState] = useState<ReviewState | null>(null);
  const [pickingSource, setPickingSource] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState(false);
  // Which practice is asking "how many?" before it starts.
  const [countFor, setCountFor] = useState<'writing' | 'flashcards' | 'myWords' | null>(null);
  // Bumped after Review settings changed (once, when the sheet closes): the queues load again, nothing else.
  const [queuesRevision, setQueuesRevision] = useState(0);
  // The lists the state was loaded with, for a reload of the queues alone.
  const listsRef = useRef<CustomList[]>([]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderAction icon={Settings2} accessibilityLabel="Review settings" onPress={() => setSettingsOpen(true)} />
      ),
    });
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const [lists, practice, myWordsCount, trouble] = await Promise.all([
          getCustomLists(),
          getDrillSettings(),
          countMyWords(),
          getTroubleKanji(),
        ]);
        // The saved list by name; one that is gone falls back to all kanji (as Today counts it).
        const queues = await getReviewQueues(lists);
        const rounds = await getReviewPractice(queues.source);
        if (active) {
          listsRef.current = lists;
          setState({ ...queues, rounds, lists, myWordsCount, trouble, practice });
        }
      })().catch((e: unknown) => Alert.alert('Could not load reviews', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the revision only triggers a reload
    }, [dataRevision]),
  );

  // Review settings changed: the queues again (the lists, counts and choices are as they were).
  useEffect(() => {
    if (queuesRevision === 0) return undefined;
    let active = true;
    getReviewQueues(listsRef.current)
      .then(async (queues) => {
        const rounds = await getReviewPractice(queues.source);
        if (active) setState((current) => (current ? { ...current, ...queues, rounds } : current));
      })
      .catch((e: unknown) => Alert.alert('Could not load reviews', e instanceof Error ? e.message : String(e)));
    return () => {
      active = false;
    };
  }, [queuesRevision]);

  const failed = (e: unknown) => Alert.alert('Could not save setting', e instanceof Error ? e.message : String(e));
  /** A new writing source: only the writing queues load again. */
  const changeSource = (source: WritingSettings['source']) => {
    updateWritingSettings({ source })
      .then((settings) => getReviewWritingQueues(settings, listsRef.current))
      .then(async (writing) => {
        const rounds = await getReviewPractice(writing.source);
        setState((current) => (current ? { ...current, ...writing, rounds } : current));
      })
      .catch(failed);
  };

  const sourceKey = state ? encodeWritingSource(state.source) : 'all';
  const sourceOptions: Option<string>[] = [
    { value: 'all', label: 'All kanji' },
    ...JLPT_LEVELS.map((level) => ({ value: `jlpt:${level}`, label: `JLPT N${level}` })),
    // Kanji review takes kanji lists only; word lists (and My words) are the word side's, in Practice. A list chosen
    // before stays, so the chip names it.
    ...(state?.lists ?? [])
      .filter((list) => list.kanjiCount > 0 || `list:${list.id}` === sourceKey)
      .map((list) => ({ value: `list:${list.id}`, label: `List: ${list.name}` })),
  ];
  const sourceLabel = sourceOptions.find((o) => o.value === sourceKey)?.label ?? 'All kanji';
  const count = (queue?: { due: unknown[]; fresh: unknown[] }) => ({ due: queue?.due.length ?? 0, fresh: queue?.fresh.length ?? 0 });
  const writing = count(state?.queue);
  const cards = count(state?.cards);
  const mine = count(state?.myWords);
  const totals = reviewTotals(writing, cards, mine);
  // Due reviews past a daily limit or a writing pile (Review settings): they wait, not all of them for tomorrow only.
  const waiting = state ? state.queue.waiting + state.cards.waiting + state.myWords.waiting : 0;
  const started = stats ? stats.totalKanji - stats.newCount : 0;
  const { verb, split } = studyWords(totals);
  const rounds = state?.rounds;
  const doneToday = rounds ? rounds.done.writing + rounds.done.cards + rounds.done.myWords : 0;
  // "All done" is for a day with reviews in it; a day that had none due says just that.
  const nothingDue = totals.left === 0 && started > 0 && doneToday === 0;
  const headline = reviewHeadline(totals.left, started);
  const tail = waiting > 0 ? ` · ${waiting} wait for later` : '';

  const noKanji = started === 0;
  const practiceDetail = state ? practiceChoiceDetail(state.practice, state.lists) : undefined;

  const slipping = state ? `${state.slipping} ${state.slipping === 1 ? 'card keeps' : 'cards keep'} slipping` : '';
  const trouble = state?.trouble ?? [];

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      {/* Nothing is said until the queues are read, so no headline flashes past. */}
      <View style={styles.head}>
        {!state ? null : totals.left > 0 ? (
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel={[`${totals.left} ${verb}`, split?.replace(' · ', ', ')].filter(Boolean).join(', ')}
            style={styles.total}
          >
            <Text style={[styles.numeral, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
              {totals.left}
            </Text>
            <Text style={[styles.totalLabel, { color: colors.text }]}>{verb}</Text>
          </View>
        ) : nothingDue ? (
          <Text style={[styles.totalLabel, { color: colors.text }]} accessibilityRole="header">
            Nothing due
          </Text>
        ) : (
          <Text style={[styles.headlineJa, { color: colors.text }]} accessibilityRole="header">
            {headline.ja}
          </Text>
        )}
        {state && split ? <Text style={[styles.headlineEn, { color: colors.textSecondary }]}>{split}</Text> : null}
        {state && (!nothingDue || waiting > 0) ? (
          <Text style={[styles.headlineEn, { color: colors.textSecondary }]} lineBreakStrategyIOS="push-out">
            {nothingDue
              ? `${waiting} wait for later`
              : `${totals.left > 0 ? `About ${totals.minutes} ${totals.minutes === 1 ? 'minute' : 'minutes'}` : headline.en}${tail}`}
          </Text>
        ) : null}
      </View>

      <Section title="Study queues" action={<InfoButton title="How reviewing works" text={REVIEW_INFO} />}>
        <View>
          <QueueRow
            title="Writing"
            last
            queue={state ? writing : null}
            done={rounds?.done.writing}
            available={rounds?.available.writing}
            disabled={!state}
            onPress={() =>
              totals.writing === 0 ? setCountFor('writing') : router.push({ pathname: '/session', params: { source: sourceKey } })
            }
          />
          {/* The writing source sits with Writing: a button of its own inside the row's block. */}
          <View style={[styles.writingExtra, { borderBottomColor: colors.border }]}>
            <Pressable
              onPress={() => setPickingSource(true)}
              accessibilityRole="button"
              accessibilityLabel={`Kanji source: ${sourceLabel}`}
              style={({ pressed }) => [styles.source, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <ListFilter color={colors.indigo} size={IconSize.sm} />
              <Text style={[styles.sourceLabel, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
                {sourceLabel}
              </Text>
              <ChevronDown color={colors.indigo} size={IconSize.sm} />
            </Pressable>
            {state && state.dueOutside > 0 ? (
              <Pressable
                onPress={() => router.push({ pathname: '/session', params: { source: 'all', dueOnly: '1' } })}
                accessibilityRole="button"
                accessibilityLabel={`Review all ${state.allDue} due`}
                style={({ pressed }) => [styles.outside, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              >
                <Text style={[styles.outsideText, { color: colors.textSecondary }]}>
                  {state.dueOutside} more due outside {sourceLabel}
                </Text>
                <Text style={[styles.outsideAction, { color: colors.indigoText }]}>Review all {state.allDue} due</Text>
              </Pressable>
            ) : null}
          </View>
          <QueueRow
            title="Kanji"
            // Nothing to count before the first kanji: neither done nor left.
            queue={state && !(noKanji && totals.flashcards === 0) ? cards : null}
            done={rounds?.done.cards}
            available={rounds?.available.cards}
            detail={noKanji ? 'After your first kanji' : undefined}
            disabled={!state || (totals.flashcards === 0 && noKanji)}
            onPress={() => (totals.flashcards === 0 ? setCountFor('flashcards') : router.push('/flashcards'))}
          />
          {!state ? null : state.myWordsCount > 0 ? (
            <QueueRow
              title="My words"
              queue={mine}
              done={rounds?.done.myWords}
              available={rounds?.available.myWords}
              onPress={() =>
                totals.myWords === 0 ? setCountFor('myWords') : router.push({ pathname: '/flashcards', params: { deck: 'mine' } })
              }
            />
          ) : (
            <QueueRow
              title="My words"
              queue={null}
              detail="No words yet"
              onPress={() => router.push(routes.myWords())}
            />
          )}
        </View>
      </Section>

      <Section title="Extra practice">
        <View>
          <ListRow
            title="Choose a drill"
            detail={practiceDetail}
            disabled={!state}
            onPress={() => setPracticeOpen(true)}
          />
          {trouble.length > 0 ? (
            <ListRow
              title="Tricky kanji"
              titleNode={
                <>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>Tricky kanji</Text>
                  <Text style={[styles.glyphs, { color: colors.text }]}>
                    {trouble
                      .slice(0, 3)
                      .map((k) => k.literal)
                      .join(' ')}
                  </Text>
                </>
              }
              value={`${trouble.length} to revisit`}
              accessibilityLabel={`Tricky kanji: ${trouble.length} to revisit`}
              onPress={() => router.push(routes.tricky())}
            />
          ) : null}
          {state && state.slipping > 0 ? (
            <ListRow
              title={slipping}
              detail="A note may help"
              accessibilityLabel={slipping}
              onPress={() => router.push({ pathname: '/flashcards', params: { slipping: '1' } })}
            />
          ) : null}
          <ListRow title="Study history" onPress={() => router.push(routes.stats())} />
        </View>
      </Section>

      <OptionSheet
        visible={pickingSource}
        title="Kanji come from"
        options={sourceOptions}
        selected={sourceKey}
        onSelect={(value) => {
          setPickingSource(false);
          changeSource(writingSourceSettingFor(decodeWritingSource(value), state?.lists ?? []));
        }}
        onClose={() => setPickingSource(false)}
      />
      <PracticeSheet
        visible={practiceOpen}
        lists={(state?.lists ?? []).filter((list) => list.wordCount > 0)}
        onSaved={(practice) => setState((current) => (current ? { ...current, practice } : current))}
        onStart={() => router.push('/practice-session')}
        onClose={() => setPracticeOpen(false)}
      />
      <ReviewSettingsSheet
        visible={settingsOpen}
        onChanged={() => setQueuesRevision((r) => r + 1)}
        onClose={() => setSettingsOpen(false)}
      />
      <PracticeCountSheet
        visible={countFor !== null}
        noun={countFor === 'writing' ? 'kanji' : countFor === 'myWords' ? 'words' : 'cards'}
        max={countFor ? rounds?.available[countFor === 'flashcards' ? 'cards' : countFor] : undefined}
        onStart={(count) =>
          router.push(
            countFor === 'flashcards'
              ? { pathname: '/flashcards', params: { mode: 'practice', count } }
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

const REVIEW_INFO = [
  'Writing: write each kanji from its meaning, then check yourself.',
  'Kanji: recall a kanji you started, then rate how well you knew it.',
  'My words: words you add or put in a list, with their own daily limit.',
  'Practice: extra practice whenever you like. It never moves kanji up.',
];

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  // Holds its room while the queues load.
  head: {
    minHeight: 72,
    justifyContent: 'center',
  },
  total: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: Spacing.ms,
  },
  numeral: {
    ...TextStyles.numeral,
  },
  totalLabel: {
    ...TextStyles.sectionTitle,
    fontSize: Type.lg,
  },
  headlineJa: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
    lineHeight: 40,
  },
  headlineEn: {
    ...TextStyles.rowDetail,
    fontVariant: ['tabular-nums'],
  },
  writingExtra: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  source: {
    flexDirection: 'row',
    // Set high in its 44 pt target, close under Writing's own lines.
    alignItems: 'flex-start',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    minHeight: 44,
    paddingTop: Spacing.xs,
    paddingRight: Spacing.sm,
  },
  sourceLabel: {
    ...TextStyles.rowDetail,
    flexShrink: 1,
  },
  outside: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    alignContent: 'center',
    columnGap: Spacing.sm,
    minHeight: 44,
    paddingVertical: Spacing.xs,
  },
  outsideText: {
    ...TextStyles.meta,
    flexShrink: 1,
  },
  outsideAction: {
    ...TextStyles.meta,
    fontWeight: '600',
  },
  rowTitle: {
    ...TextStyles.rowTitle,
  },
  glyphs: {
    ...TextStyles.jpRow,
  },
});
