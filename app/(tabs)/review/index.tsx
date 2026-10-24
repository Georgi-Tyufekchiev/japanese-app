import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import {
  BookOpen,
  ChevronDown,
  Headphones,
  Layers,
  Pencil,
  PencilLine,
  Settings2,
  Shuffle,
  SquareDashed,
  TriangleAlert,
} from 'lucide-react-native';
import { useCallback, useLayoutEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { BoxLadder } from '@/components/BoxLadder';
import { Card } from '@/components/Card';
import { FadeIn } from '@/components/Motion';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';
import { MixSheet } from '@/components/review/MixSheet';
import { PracticeTile } from '@/components/review/PracticeTile';
import { ReviewSettingsSheet } from '@/components/review/ReviewSettingsSheet';
import { TodayTile } from '@/components/review/TodayTile';
import { Fonts, Spacing } from '@/constants/theme';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useTheme } from '@/hooks/useTheme';
import {
  getCustomLists,
  getDrillSettings,
  getFlashcardQueue,
  getFlashcardSettings,
  getMixedFlashcards,
  getMixSettings,
  getTroubleKanji,
  getUiSettings,
  getWritingQueue,
  getWritingSettings,
  updateDrillSettings,
  updateFlashcardSettings,
  updateMixSettings,
  updateUiSettings,
  updateWritingSettings,
} from '@/services/db';
import { useBrowserStore } from '@/store/browserStore';
import { useCanvasStore } from '@/store/canvasStore';
import { JLPT_LEVELS, LEITNER_RULE, type CustomList, type LeitnerBox, type TroubleKanji } from '@/types/kanji';
import {
  decodeWritingSource,
  DRILL_DIFFICULTIES,
  encodeWritingSource,
  type DrillDifficulty,
  type DrillSettings,
  type Flashcard,
  type FlashcardQueue,
  type FlashcardSettings,
  type MixSettings,
  type WritingQueue,
  type WritingSettings,
} from '@/types/review';
import { reviewHeadline } from '@/utils/encouragement';
import { estimateMinutes } from '@/utils/today';

interface ReviewState {
  settings: WritingSettings;
  lists: CustomList[];
  queue: WritingQueue;
  cardSettings: FlashcardSettings;
  cards: FlashcardQueue;
  trouble: TroubleKanji[];
  showIntro: boolean;
  drill: DrillSettings;
  mix: MixSettings;
  /** What the mixed review would hold now, per kind. */
  mixCards: { kanji: Flashcard[]; verbs: Flashcard[]; adjectives: Flashcard[] };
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

/** Practice tiles per row: three on a phone, more on a tablet. */
function practiceColumns(width: number): number {
  if (width >= 1000) return 5;
  if (width >= 600) return 4;
  return 3;
}
const TILE_GAP = 10;

/**
 * Review hub: a cheerful headline, today's writing review and flashcards as two tiles, a grid of practice
 * modes (mixed review, word drills, problem kanji) and writing progress. Settings live behind the gear.
 */
export default function ReviewScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { stats } = useDashboardStats();
  const setBrowserFilter = useBrowserStore((s) => s.setFilter);
  const browseBox = (box: LeitnerBox) => {
    setBrowserFilter('box', box);
    router.navigate('/kanji');
  };
  const [state, setState] = useState<ReviewState | null>(null);
  const [pickingSource, setPickingSource] = useState(false);
  const [pickingDifficulty, setPickingDifficulty] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mixOpen, setMixOpen] = useState(false);
  // Which practice is asking "how many?" before it starts.
  const [countFor, setCountFor] = useState<'writing' | 'flashcards' | null>(null);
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
          <Settings2 color={colors.indigo} size={22} />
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
        };
        const [queue, cards, trouble, ui, drill, mixCards] = await Promise.all([
          getWritingQueue(source, settings.dailyNewLimit),
          getFlashcardQueue(cardSettings),
          getTroubleKanji(),
          getUiSettings(),
          getDrillSettings(),
          getMixedFlashcards(mix),
        ]);
        if (active) {
          setState({
            settings: { ...settings, source },
            lists,
            queue,
            cardSettings,
            cards,
            trouble,
            showIntro: !ui.reviewIntroDismissed,
            drill,
            mix,
            mixCards,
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
  const change = (changes: Partial<WritingSettings>) => {
    if (changes.strokeFeedback !== undefined) useCanvasStore.getState().setStrokeFeedback(changes.strokeFeedback);
    save(updateWritingSettings(changes));
  };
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
  const writingLeft = due + fresh;
  const cardsLeft = cardsDue + cardsNew;
  const started = stats ? stats.totalKanji - stats.newCount : 0;
  const mixTotal = state ? state.mixCards.kanji.length + state.mixCards.verbs.length + state.mixCards.adjectives.length : 0;
  const headline = reviewHeadline(writingLeft + cardsLeft, started);
  const minutes = estimateMinutes(writingLeft, cardsLeft);

  const columns = practiceColumns(width);
  const tileWidth = Math.floor((width - Spacing.md * 2 - TILE_GAP * (columns - 1)) / columns);
  const noKanji = started === 0;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <FadeIn style={styles.headline}>
        <Text style={[styles.headlineJa, { color: colors.text }]}>{headline.ja}</Text>
        <Text style={[styles.headlineEn, { color: colors.textSecondary }]}>
          {state && writingLeft + cardsLeft > 0
            ? `${writingLeft + cardsLeft} to review today · about ${minutes} min`
            : headline.en}
        </Text>
      </FadeIn>

      {state?.showIntro ? (
        <Card title="How reviewing works">
          <IntroLine
            title="Writing review"
            body="Write each kanji from its meaning and readings, then check yourself. Passing moves it up a box (reviewed less often); failing sends it back to the first."
          />
          <IntroLine
            title="Flashcards"
            body="See a kanji or word and recall its readings and meaning; rate how well you knew it and the next date is picked for you."
          />
          <IntroLine
            title="Practice"
            body="Mixed review, word drills and problem kanji: extra practice whenever you like. Drills never move kanji up, so they can't skip reviews."
          />
          <Pressable
            onPress={() => setIntroDismissed(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.gotIt, { borderColor: colors.indigo, opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={[styles.gotItLabel, { color: colors.indigo }]}>Got it</Text>
          </Pressable>
        </Card>
      ) : null}

      <FadeIn delay={60} style={styles.today}>
        <TodayTile
          icon={Pencil}
          title="Writing"
          color={colors.indigo}
          tint={colors.indigoSoft}
          left={state ? writingLeft : null}
          detail={`${due} due · ${fresh} new`}
          action={writingLeft === 0 ? 'Practice more' : 'Start'}
          disabled={!state}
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
            accessibilityLabel={`Study from ${sourceLabel}. Change`}
            style={[styles.source, { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.sourceLabel, { color: colors.indigo }]} numberOfLines={1}>
              {sourceLabel}
            </Text>
            <ChevronDown color={colors.indigo} size={14} />
          </Pressable>
        </TodayTile>
        <TodayTile
          icon={Layers}
          title="Flashcards"
          color={colors.sage}
          tint={colors.sageSoft}
          left={state ? cardsLeft : null}
          detail={noKanji ? 'After your first kanji' : `${cardsDue} due · ${cardsNew} new`}
          action={cardsLeft === 0 ? 'Practice more' : 'Study'}
          disabled={!state || (cardsLeft === 0 && noKanji)}
          onPress={() => (cardsLeft === 0 ? setCountFor('flashcards') : router.push('/flashcards'))}
        />
      </FadeIn>

      <FadeIn delay={120} style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Practice</Text>
          <Pressable
            onPress={() => setPickingDifficulty(true)}
            disabled={!state}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Drill difficulty: ${state ? DIFFICULTY_LABELS[state.drill.difficulty] : ''}. Change`}
            style={[styles.difficulty, { backgroundColor: colors.indigoSoft }]}
          >
            <Text style={[styles.difficultyLabel, { color: colors.indigo }]}>
              {state ? DIFFICULTY_LABELS[state.drill.difficulty] : '–'}
            </Text>
            <ChevronDown color={colors.indigo} size={14} />
          </Pressable>
        </View>
        <View style={styles.grid}>
          <PracticeTile
            icon={Shuffle}
            title="Mixed review"
            detail={mixTotal > 0 ? `${mixTotal} cards ready` : 'Kanji, verbs & adjectives'}
            color={colors.amber}
            tint={colors.amberSoft}
            width={tileWidth}
            disabled={!state}
            onPress={() => setMixOpen(true)}
          />
          <PracticeTile
            icon={PencilLine}
            title="Compounds"
            detail="Write whole words, kanji by kanji"
            color={colors.indigo}
            tint={colors.indigoSoft}
            width={tileWidth}
            disabled={noKanji}
            onPress={() => router.push('/drills/compounds')}
          />
          <PracticeTile
            icon={SquareDashed}
            title="Fill the gap"
            detail="Find the missing kanji"
            color={colors.sage}
            tint={colors.sageSoft}
            width={tileWidth}
            disabled={noKanji}
            onPress={() => router.push('/drills/cloze')}
          />
          <PracticeTile
            icon={BookOpen}
            title="Readings"
            detail="How is this word read?"
            color={colors.amber}
            tint={colors.amberSoft}
            width={tileWidth}
            disabled={noKanji}
            onPress={() => router.push('/drills/reading')}
          />
          <PracticeTile
            icon={Headphones}
            title="Listening"
            detail="Hear a word, pick it out"
            color={colors.indigo}
            tint={colors.indigoSoft}
            width={tileWidth}
            disabled={noKanji}
            onPress={() => router.push('/drills/listening')}
          />
          {state && state.trouble.length > 0 ? (
            <PracticeTile
              icon={TriangleAlert}
              title="Problem kanji"
              detail={`${state.trouble.length} to revisit: ${state.trouble
                .slice(0, 3)
                .map((k) => k.literal)
                .join(' ')}`}
              color={colors.vermilion}
              tint={colors.vermilionSoft}
              width={tileWidth}
              onPress={() => router.push('/kanji/trouble', { withAnchor: true })}
            />
          ) : null}
        </View>
        {noKanji ? (
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            Drills use the kanji you have started: begin with a writing review.
          </Text>
        ) : null}
      </FadeIn>

      <FadeIn delay={180}>
        <Card title="Writing progress">
          {stats ? <BoxLadder byBox={stats.byLeitnerBox} newCount={stats.newCount} onPressBox={browseBox} /> : null}
          <Text style={[styles.note, { color: colors.textSecondary }]}>{LEITNER_RULE} Tap a step to see its kanji.</Text>
        </Card>
      </FadeIn>

      <OptionSheet
        visible={pickingSource}
        title="Study from"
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
        writing={state?.settings ?? null}
        cards={state?.cardSettings ?? null}
        onChangeWriting={change}
        onChangeCards={(changes) => save(updateFlashcardSettings(changes))}
        onShowIntro={() => {
          setSettingsOpen(false);
          setIntroDismissed(false);
        }}
        onClose={() => setSettingsOpen(false)}
      />
      <PracticeCountSheet
        visible={countFor !== null}
        noun={countFor === 'flashcards' ? 'cards' : 'kanji'}
        onStart={(count) =>
          router.push(
            countFor === 'flashcards'
              ? { pathname: '/flashcards', params: { mode: 'practice', count } }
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
    gap: Spacing.lg,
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
    fontSize: 28,
  },
  headlineEn: {
    fontFamily: Fonts.latin,
    fontSize: 15,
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
    borderRadius: 10,
    marginTop: 2,
  },
  sourceLabel: {
    flexShrink: 1,
    fontFamily: Fonts.ui,
    fontSize: 12,
  },
  section: {
    gap: Spacing.sm + 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  difficulty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: 12,
  },
  difficultyLabel: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: TILE_GAP,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
  introLine: {
    gap: 2,
  },
  introTitle: {
    fontFamily: Fonts.latin,
    fontSize: 16,
  },
  introBody: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
  gotIt: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  gotItLabel: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
  },
});
