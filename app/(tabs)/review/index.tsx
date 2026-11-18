import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import {
  BookOpen,
  ChevronDown,
  Headphones,
  Languages,
  Layers,
  ListChecks,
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
import { Alert, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { FadeIn } from '@/components/Motion';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';
import { MixSheet } from '@/components/review/MixSheet';
import { PracticeTile } from '@/components/review/PracticeTile';
import { ReviewRow } from '@/components/review/ReviewRow';
import { ReviewSettingsSheet } from '@/components/review/ReviewSettingsSheet';
import { TodayTile } from '@/components/review/TodayTile';
import { SectionTitle } from '@/components/SectionTitle';
import { Fonts, IconSize, MaxScale, Radius, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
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

/** Practice tiles per row: two on a phone (the four drills make a square), four on a tablet (one row). */
function practiceColumns(width: number): number {
  return width >= 600 ? 4 : 2;
}
const TILE_GAP = 10;

/**
 * Review hub, "what do I do now?": a cheerful headline, today's writing review, flashcards and My words as tiles,
 * then practice (mixed review, English -> Japanese), the four drills, a line each for tricky kanji and cards that keep
 * slipping, and a link to the lists. Writing progress (the box ladder) and the JLPT rings live at the top of the Kanji tab. Settings live behind the gear.
 */
export default function ReviewScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { stats } = useDashboardStats();
  const [state, setState] = useState<ReviewState | null>(null);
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

  const columns = practiceColumns(width);
  const rowWidth = width - Spacing.md * 2;
  const tileWidth = Math.floor((rowWidth - TILE_GAP * (columns - 1)) / columns);
  // Mixed review and English -> Japanese share the row on a phone (Mixed review alone takes it all).
  const leading = state && state.produceReady ? 2 : 1;
  const leadWidth = columns === 2 ? Math.floor((rowWidth - TILE_GAP * (leading - 1)) / leading) : tileWidth;
  const noKanji = started === 0;
  const changeSource = { name: 'changeSource', label: 'Change source' };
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
        <Card title="How reviewing works">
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
        </Card>
      ) : null}

      <FadeIn delay={60} style={styles.today}>
        <TodayTile
          icon={Pencil}
          title="Writing"
          accent="indigo"
          left={state ? writingLeft : null}
          detail={`${due} due · ${fresh} new`}
          action={writingLeft === 0 ? 'Practice more' : 'Start'}
          disabled={!state}
          accessibilityActions={[changeSource]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === changeSource.name) setPickingSource(true);
          }}
          onPress={() =>
            writingLeft === 0
              ? setCountFor('writing')
              : router.push({ pathname: '/session', params: { source: sourceKey } })
          }
        >
          <Pressable
            onPress={() => setPickingSource(true)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Kanji come from ${sourceLabel}. Change`}
            style={[styles.source, { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.sourceLabel, { color: colors.indigoText }]} numberOfLines={1} maxFontSizeMultiplier={MaxScale.label}>
              {sourceLabel}
            </Text>
            <ChevronDown color={colors.indigo} size={IconSize.sm} />
          </Pressable>
        </TodayTile>
        <TodayTile
          icon={Layers}
          title="Flashcards"
          accent="sage"
          left={state ? cardsLeft : null}
          detail={noKanji ? 'After your first kanji' : `${cardsDue} due · ${cardsNew} new`}
          action={cardsLeft === 0 ? 'Practice more' : 'Study'}
          disabled={!state || (cardsLeft === 0 && noKanji)}
          onPress={() => (cardsLeft === 0 ? setCountFor('flashcards') : router.push('/flashcards'))}
        />
      </FadeIn>
      {state && state.dueOutside > 0 ? (
        <Pressable
          onPress={() => router.push({ pathname: '/session', params: { source: 'all', dueOnly: '1' } })}
          accessibilityRole="button"
          accessibilityLabel={`${state.dueOutside} more due outside ${sourceLabel}. Review all ${state.queue.due.length + state.dueOutside} due`}
          style={({ pressed }) => [styles.outside, { backgroundColor: colors.indigoSoft, opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={[styles.outsideText, { color: colors.textSecondary }]}>
            {state.dueOutside} more {state.dueOutside === 1 ? 'kanji is' : 'kanji are'} due outside {sourceLabel}.
          </Text>
          <Text style={[styles.outsideAction, { color: colors.indigoText }]}>
            Review all {state.queue.due.length + state.dueOutside} due
          </Text>
        </Pressable>
      ) : null}
      {state ? (
        <FadeIn delay={90} style={styles.today}>
          {state.myWordsCount > 0 ? (
            <TodayTile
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
            <TodayTile
              icon={Star}
              title="My words"
              accent="amber"
              left={null}
              empty="★"
              detail="Tap ★ on a word, or import"
              action="Add words"
              onPress={() => router.navigate('/words/my-words')}
            />
          )}
        </FadeIn>
      ) : null}

      <FadeIn delay={120} style={styles.section}>
        <SectionTitle>Practice</SectionTitle>
        <View style={styles.grid}>
          <PracticeTile
            icon={Shuffle}
            title="Mixed review"
            detail={mixCount > 0 ? `${mixCount} cards ready` : 'Kanji, words from your lists'}
            accent="amber"
            width={leadWidth}
            disabled={!state}
            onPress={() => setMixOpen(true)}
          />
          {state && state.produceReady ? (
            <PracticeTile
              icon={Languages}
              title="English → Japanese"
              detail="Say it in Japanese"
              accent="sage"
              width={leadWidth}
              onPress={() => setCountFor('production')}
            />
          ) : null}
        </View>
      </FadeIn>

      <FadeIn delay={150} style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Drills</Text>
          <Pressable
            onPress={() => setPickingDifficulty(true)}
            disabled={!state}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Drill difficulty: ${state ? DIFFICULTY_LABELS[state.drill.difficulty] : ''}. Change`}
            style={[styles.difficulty, { backgroundColor: colors.indigoSoft }]}
          >
            <Text style={[styles.difficultyLabel, { color: colors.indigoText }]}>
              {state ? DIFFICULTY_LABELS[state.drill.difficulty] : '–'}
            </Text>
            <ChevronDown color={colors.indigo} size={IconSize.sm} />
          </Pressable>
        </View>
        <View style={styles.grid}>
          <PracticeTile
            icon={PencilLine}
            title="Compounds"
            detail="Write whole words, kanji by kanji"
            accent="indigo"
            width={tileWidth}
            disabled={noKanji}
            onPress={() => router.push('/drills/compounds')}
          />
          <PracticeTile
            icon={SquareDashed}
            title="Fill the gap"
            detail="Find the missing kanji"
            width={tileWidth}
            disabled={noKanji}
            onPress={() => router.push('/drills/cloze')}
          />
          <PracticeTile
            icon={BookOpen}
            title="Readings"
            detail="How is this word read?"
            width={tileWidth}
            disabled={noKanji}
            onPress={() => router.push('/drills/reading')}
          />
          <PracticeTile
            icon={Headphones}
            title="Listening"
            detail="Hear a word, pick it out"
            width={tileWidth}
            disabled={noKanji}
            onPress={() => router.push('/drills/listening')}
          />
        </View>
        {noKanji ? (
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            Drills use the kanji you have started: begin with a writing review.
          </Text>
        ) : null}
      </FadeIn>

      <FadeIn delay={180} style={styles.rows}>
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
        <ReviewRow
          icon={ListChecks}
          title="Lists"
          detail={listsDetail}
          accessibilityLabel={`Lists: ${listsDetail}`}
          onPress={() => router.push('/kanji/lists', { withAnchor: true })}
        />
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
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  gear: {
    paddingHorizontal: Spacing.md,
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
  today: {
    flexDirection: 'row',
    gap: TILE_GAP,
  },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 2,
    maxWidth: '100%',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    marginTop: 2,
  },
  sourceLabel: {
    flexShrink: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  section: {
    gap: Spacing.sm + 2,
  },
  rows: {
    gap: Spacing.sm,
  },
  outside: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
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
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...SECTION_TITLE_STYLE,
  },
  difficulty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
  },
  difficultyLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: TILE_GAP,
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
