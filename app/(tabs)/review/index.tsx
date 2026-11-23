import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { ChevronDown, Layers, ListFilter, Pencil, RotateCcw, Settings2, Shuffle, Star, Target } from 'lucide-react-native';
import { useCallback, useLayoutEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { FadeIn } from '@/components/Motion';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';
import { PracticeSheet } from '@/components/review/PracticeSheet';
import { QueueRow } from '@/components/review/QueueRow';
import { ReviewRow } from '@/components/review/ReviewRow';
import { ReviewSettingsSheet } from '@/components/review/ReviewSettingsSheet';
import { Section } from '@/components/Section';
import { Fonts, HEADER_BUTTON_INSET, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useTheme } from '@/hooks/useTheme';
import { useDataRevision } from '@/store/dataRevision';
import {
  countMyWords,
  countSlippingCards,
  getCustomLists,
  getDrillSettings,
  getFlashcardQueue,
  getFlashcardSettings,
  getTroubleKanji,
  getUiSettings,
  getWritingQueue,
  getWritingSettings,
  updateUiSettings,
  updateWritingSettings,
} from '@/services/db';
import { JLPT_LEVELS, type CustomList, type TroubleKanji } from '@/types/kanji';
import {
  decodeWritingSource,
  encodeWritingSource,
  type DrillSettings,
  type FlashcardQueue,
  type FlashcardSettings,
  type WritingQueue,
  type WritingSettings,
  type WritingSource,
} from '@/types/review';
import { reviewHeadline } from '@/utils/encouragement';
import { usableWritingSource, writingSourceSettingFor } from '@/utils/listRefs';
import { practiceChoiceDetail } from '@/utils/practiceChoice';
import { estimateMinutes } from '@/utils/today';

interface ReviewState {
  settings: WritingSettings;
  /** The writing source as the session uses it (`usableWritingSource`). */
  source: WritingSource;
  lists: CustomList[];
  queue: WritingQueue;
  /** Kanji due today outside the chosen source (0 for All kanji): the session can't reach them. */
  dueOutside: number;
  /** What "Review all due" serves: every source's due kanji, within the daily review limit. */
  allDue: number;
  cardSettings: FlashcardSettings;
  /** The Kanji queue: kanji recognition cards (the `main` deck). */
  cards: FlashcardQueue;
  /** The Words queue: My words' cards (the `mine` deck). */
  myWords: FlashcardQueue;
  /** How many words are in My words (the tile shows once there are any). */
  myWordsCount: number;
  trouble: TroubleKanji[];
  /** Flashcards that keep slipping (SLIP_LAPSES). */
  slipping: number;
  showIntro: boolean;
  /** The Practice sheet's remembered choices, for the Practice row. */
  practice: DrillSettings;
}

const FADE_STEP = 40;

/**
 * Review, "what can I practise?": a cheerful headline, today's queues (Writing, Kanji, Words) as rows, then one
 * Practice row (it opens the Practice sheet, docs/practice.md) with tricky kanji and cards that keep slipping under
 * it when there are any. Writing progress (the box ladder) and the JLPT rings live at the top of the Kanji tab.
 * Settings live behind the gear.
 */
export default function ReviewScreen() {
  const router = useRouter();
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
        const [settings, lists, cardSettings, practice] = await Promise.all([
          getWritingSettings(),
          getCustomLists(),
          getFlashcardSettings(),
          getDrillSettings(),
        ]);
        // The saved list by name; one that is gone falls back to all kanji (as Today counts it).
        const source = usableWritingSource(settings.source, lists);
        const [queue, allDue, cards, myWords, myWordsCount, trouble, slipping, ui] = await Promise.all([
          getWritingQueue(source, settings.dailyNewLimit),
          source.kind === 'all' ? null : getWritingQueue({ kind: 'all' }, 0),
          getFlashcardQueue(cardSettings),
          getFlashcardQueue(cardSettings, new Date(), 'mine'),
          countMyWords(),
          getTroubleKanji(),
          countSlippingCards(),
          getUiSettings(),
        ]);
        const inSource = new Set(queue.due.map((k) => k.id));
        if (active) {
          setState({
            settings,
            source,
            lists,
            queue,
            // What "Review all due" serves (the all-kanji queue's due, within the review limit) that this source doesn't.
            dueOutside: allDue ? allDue.due.filter((k) => !inSource.has(k.id)).length : 0,
            allDue: allDue ? allDue.due.length : queue.due.length,
            cardSettings,
            cards,
            myWords,
            myWordsCount,
            trouble,
            slipping,
            showIntro: !ui.reviewIntroDismissed,
            practice,
          });
        }
      })().catch((e: unknown) => Alert.alert('Could not load reviews', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the revisions only trigger a reload
    }, [revision, dataRevision]),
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
  const sourceKey = state ? encodeWritingSource(state.source) : 'all';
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
  const headline = reviewHeadline(writingLeft + cardsLeft + myLeft, started);
  const minutes = estimateMinutes(writingLeft, cardsLeft + myLeft);

  const noKanji = started === 0;
  const practiceDetail = state ? practiceChoiceDetail(state.practice, state.lists) : undefined;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <FadeIn style={styles.headline}>
        <Text style={[styles.headlineJa, { color: colors.text }]}>{headline.ja}</Text>
        <Text style={[styles.headlineEn, { color: colors.textSecondary }]} lineBreakStrategyIOS="push-out">
          {state && writingLeft + cardsLeft + myLeft > 0
            ? `${writingLeft + cardsLeft + myLeft} to review today · about ${minutes} min`
            : headline.en}
          {waiting > 0 ? ` · ${waiting} wait for tomorrow` : ''}
        </Text>
      </FadeIn>

      {state?.showIntro ? (
        <Section title="How reviewing works">
          <IntroLine
            title="Writing review"
            body="Write each kanji from its meaning, then check yourself."
          />
          <IntroLine
            title="Kanji"
            body="Recall a kanji you started, then rate how well you knew it."
          />
          <IntroLine
            title="Words"
            body="Words you add or put in a list, with their own daily limit."
          />
          <IntroLine
            title="Practice"
            body="Extra practice whenever you like. It never moves kanji up."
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
            accessibilityLabel={`Kanji source: ${sourceLabel}`}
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
            accessibilityLabel={`Review all ${state.allDue} due`}
            style={({ pressed }) => [styles.underRow, styles.outside, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <Text style={[styles.outsideText, { color: colors.textSecondary }]}>
              {state.dueOutside} more due outside {sourceLabel}
            </Text>
            <Text style={[styles.outsideAction, { color: colors.indigoText }]}>
              Review all {state.allDue} due
            </Text>
          </Pressable>
        ) : null}
        <QueueRow
          icon={Layers}
          title="Kanji"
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
              title="Words"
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
              title="Words"
              accent="amber"
              left={null}
              detail="No words yet"
              action="Add words"
              onPress={() => router.navigate('/words/my-words', { withAnchor: true })}
            />
          )
        ) : null}
      </FadeIn>

      {/* One Practice row and one sheet; the amber rows are guidance, shown only when there is something. */}
      <FadeIn delay={FADE_STEP * 2} style={styles.rows}>
        <ReviewRow
          icon={Shuffle}
          title="Practice"
          detail={practiceDetail}
          disabled={!state}
          accessibilityLabel={practiceDetail ? `Practice: ${practiceDetail}` : 'Practice'}
          onPress={() => setPracticeOpen(true)}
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
            accessibilityLabel={`${state.slipping} ${state.slipping === 1 ? 'card keeps' : 'cards keep'} slipping`}
            onPress={() => router.push({ pathname: '/flashcards', params: { slipping: '1' } })}
          />
        ) : null}
      </FadeIn>

      <OptionSheet
        visible={pickingSource}
        title="Kanji come from"
        options={sourceOptions}
        selected={sourceKey}
        onSelect={(value) => {
          setPickingSource(false);
          change({ source: writingSourceSettingFor(decodeWritingSource(value), state?.lists ?? []) });
        }}
        onClose={() => setPickingSource(false)}
      />
      <PracticeSheet
        visible={practiceOpen}
        lists={(state?.lists ?? []).filter((list) => list.wordCount > 0)}
        onSaved={() => setRevision((r) => r + 1)}
        onStart={() => router.push('/practice-session')}
        onClose={() => setPracticeOpen(false)}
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
    paddingHorizontal: Spacing.sm + Spacing.xs,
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
