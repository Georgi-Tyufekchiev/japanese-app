import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronDown, ChevronRight, Layers, Pencil, Shuffle } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { BoxLadder } from '@/components/BoxLadder';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';
import { Stepper } from '@/components/Stepper';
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
  DAILY_NEW_LIMIT_MAX,
  decodeWritingSource,
  DRILL_DIFFICULTIES,
  encodeWritingSource,
  FLASHCARD_NEW_MAX,
  MIX_KIND_MAX,
  type DrillDifficulty,
  type DrillSettings,
  type FlashcardQueue,
  type Flashcard,
  type FlashcardSettings,
  type MixSettings,
  type WritingQueue,
  type WritingSettings,
} from '@/types/review';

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

const MIX_KINDS = [
  { key: 'kanji', label: 'Kanji', listKey: null },
  { key: 'verbs', label: 'Verbs', listKey: 'verbListId' },
  { key: 'adjectives', label: 'Adjectives', listKey: 'adjectiveListId' },
] as const;
type MixListKey = 'verbListId' | 'adjectiveListId';

const DIFFICULTY_LABELS: Record<DrillDifficulty, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const DIFFICULTY_NOTES: Record<DrillDifficulty, string> = {
  easy: 'Beginner words, a clue for each kanji, wrong answers that look different, simple sentences.',
  normal: 'Clues behind a Hint button, one lookalike among the choices.',
  hard: 'No clues, lookalike choices, any sentence.',
};

/**
 * Review hub: writing reviews (Leitner), flashcards (SM-2) and word practice, with what is due and
 * the daily pace of each.
 */
export default function ReviewScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { stats } = useDashboardStats();
  const setBrowserFilter = useBrowserStore((s) => s.setFilter);
  const browseBox = (box: LeitnerBox) => {
    setBrowserFilter('box', box);
    router.navigate('/kanji');
  };
  const [state, setState] = useState<ReviewState | null>(null);
  const [pickingSource, setPickingSource] = useState(false);
  // Which kind's list is being picked for the mixed review.
  const [pickingMixList, setPickingMixList] = useState<MixListKey | null>(null);
  // Which practice is asking "how many?" before it starts.
  const [countFor, setCountFor] = useState<'writing' | 'flashcards' | null>(null);
  // Bumped after a settings change so the queue preview reloads.
  const [revision, setRevision] = useState(0);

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
        // A deleted list (or one without words any more) is no longer offered for the mixed review.
        const usable = (id: number | null) => (lists.some((l) => l.id === id && l.wordCount > 0) ? id : null);
        const mix = {
          ...savedMix,
          verbListId: usable(savedMix.verbListId),
          adjectiveListId: usable(savedMix.adjectiveListId),
        };
        // A deleted list falls back to all kanji.
        const saved = settings.source;
        const source =
          saved.kind === 'list' && !lists.some((l) => l.id === saved.listId) ? ({ kind: 'all' } as const) : saved;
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
  const change = (changes: Partial<WritingSettings>) => save(updateWritingSettings(changes));
  const setIntroDismissed = (reviewIntroDismissed: boolean) => save(updateUiSettings({ reviewIntroDismissed }));
  const changeCards = (changes: Partial<FlashcardSettings>) => save(updateFlashcardSettings(changes));
  const changeMix = (changes: Partial<MixSettings>) => save(updateMixSettings(changes));

  const sourceOptions: Option<string>[] = [
    { value: 'all', label: 'All kanji' },
    ...JLPT_LEVELS.map((level) => ({ value: `jlpt:${level}`, label: `JLPT N${level}` })),
    ...(state?.lists ?? []).map((list) => ({ value: `list:${list.id}`, label: `List: ${list.name}` })),
  ];
  const sourceKey = state ? encodeWritingSource(state.settings.source) : 'all';
  const sourceLabel = sourceOptions.find((o) => o.value === sourceKey)?.label ?? 'All kanji';
  const due = state?.queue.due.length ?? 0;
  const mixLists = (state?.lists ?? []).filter((list) => list.wordCount > 0);
  const mixListName = (key: MixListKey) => mixLists.find((list) => list.id === state?.mix[key])?.name ?? null;
  const mixTotal = state ? MIX_KINDS.reduce((sum, kind) => sum + state.mixCards[kind.key].length, 0) : 0;
  const fresh = state?.queue.fresh.length ?? 0;
  const limit = state?.settings.dailyNewLimit ?? 0;
  const cardsDue = state?.cards.due.length ?? 0;
  const cardsNew = state?.cards.fresh.length ?? 0;
  const started = stats ? stats.totalKanji - stats.newCount : 0;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      {state?.showIntro ? (
        <Card title="How reviewing works">
          <IntroLine
            title="Writing review"
            body="Write each kanji from its meaning and readings, then check yourself. Passing moves it up a Leitner box (reviewed less often); failing sends it back to Box 1."
          />
          <IntroLine
            title="Flashcards"
            body="See a kanji or word and recall its readings and meaning. Built from the kanji you are writing; rate how well you knew it and SM-2 picks the next date."
          />
          <IntroLine
            title="Word practice"
            body="Extra practice with whole words and sentences. It never moves kanji up, so it can't skip reviews."
          />
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            Easiest start: the Study button on the Dashboard does today&apos;s writing and flashcards in one go.
          </Text>
          <Pressable
            onPress={() => setIntroDismissed(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.gotIt, { borderColor: colors.indigo, opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={[styles.gotItLabel, { color: colors.indigo }]}>Got it</Text>
          </Pressable>
        </Card>
      ) : null}

      <Card title="Writing review">
        <Pressable
          onPress={() => setPickingSource(true)}
          style={[styles.source, { borderColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel={`Study from ${sourceLabel}. Change`}
        >
          <Text style={[styles.sourceLabel, { color: colors.textSecondary }]}>Study from</Text>
          <Text style={[styles.sourceValue, { color: colors.text }]} numberOfLines={1}>
            {sourceLabel}
          </Text>
          <ChevronDown color={colors.textSecondary} size={16} />
        </Pressable>

        <View style={styles.counts}>
          <View style={styles.count}>
            <Text style={[styles.countValue, { color: colors.text }]}>{state ? due : '–'}</Text>
            <Text style={[styles.countLabel, { color: colors.textSecondary }]}>due today</Text>
          </View>
          <View style={styles.count}>
            <Text style={[styles.countValue, { color: colors.text }]}>{state ? fresh : '–'}</Text>
            <Text style={[styles.countLabel, { color: colors.textSecondary }]}>new kanji</Text>
          </View>
        </View>
        {state && state.queue.newToday > 0 ? (
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            {state.queue.newToday} of {limit} new kanji already started today.
          </Text>
        ) : null}

        <Pressable
          onPress={() =>
            due + fresh === 0 ? setCountFor('writing') : router.push({ pathname: '/session', params: { source: sourceKey } })
          }
          disabled={!state}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.start,
            { backgroundColor: colors.indigo, opacity: !state ? 0.4 : pressed ? 0.8 : 1 },
          ]}
        >
          <Pencil color="#FFFFFF" size={18} />
          <Text style={styles.startLabel}>
            {due + fresh === 0 ? 'Done for today · Practice more' : `Start · ${due + fresh} kanji`}
          </Text>
        </Pressable>
      </Card>

      <Card title="Flashcards">
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          Recognition: see a kanji or word, recall its readings and meaning. Scheduled with SM-2.
        </Text>
        <View style={styles.counts}>
          <View style={styles.count}>
            <Text style={[styles.countValue, { color: colors.text }]}>{state ? cardsDue : '–'}</Text>
            <Text style={[styles.countLabel, { color: colors.textSecondary }]}>due today</Text>
          </View>
          <View style={styles.count}>
            <Text style={[styles.countValue, { color: colors.text }]}>{state ? cardsNew : '–'}</Text>
            <Text style={[styles.countLabel, { color: colors.textSecondary }]}>new cards</Text>
          </View>
        </View>
        <Pressable
          onPress={() => (cardsDue + cardsNew === 0 ? setCountFor('flashcards') : router.push('/flashcards'))}
          disabled={!state || (cardsDue + cardsNew === 0 && started === 0)}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.start,
            {
              backgroundColor: colors.indigo,
              opacity: !state || (cardsDue + cardsNew === 0 && started === 0) ? 0.4 : pressed ? 0.8 : 1,
            },
          ]}
        >
          <Layers color="#FFFFFF" size={18} />
          <Text style={styles.startLabel}>
            {cardsDue + cardsNew === 0
              ? started === 0
                ? 'Start writing some kanji first'
                : 'Done for today · Practice more'
              : `Study · ${cardsDue + cardsNew} cards`}
          </Text>
        </Pressable>
        <View style={styles.settingRow}>
          <View style={styles.settingText}>
            <Text style={[styles.settingName, { color: colors.text }]}>New cards per day</Text>
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {state && cardsNew < state.cardSettings.newPerDay - state.cards.newToday
                ? `Only ${cardsNew} new ${cardsNew === 1 ? 'card is' : 'cards are'} available. Start more kanji in writing review to add more.`
                : 'Started kanji first, then their words.'}
            </Text>
          </View>
          <Stepper
            value={state ? state.cardSettings.newPerDay : null}
            min={0}
            max={FLASHCARD_NEW_MAX}
            step={5}
            onChange={(newPerDay) => changeCards({ newPerDay })}
            label="new cards per day"
          />
        </View>
        <View style={styles.settingRow}>
          <View style={styles.settingText}>
            <Text style={[styles.settingName, { color: colors.text }]}>Word cards</Text>
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              Also study common words made only of kanji you have started.
            </Text>
          </View>
          <Switch
            value={state?.cardSettings.includeWords ?? true}
            onValueChange={(includeWords) => changeCards({ includeWords })}
            disabled={!state}
            trackColor={{ true: colors.indigo }}
          />
        </View>
      </Card>

      <Card title="Mixed review">
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          Kanji, verbs and adjectives as flashcards in one go, each from its own source. Cards due today come first
          and are rated normally, then ones you haven&apos;t reviewed yet; cards not due yet fill in as practice.
        </Text>
        {MIX_KINDS.map((kind) => {
          const cards = state?.mixCards[kind.key] ?? [];
          const dueNow = cards.filter((c) => !c.practice && !c.isNew).length;
          const listName = kind.listKey ? mixListName(kind.listKey) : null;
          return (
            <View key={kind.key} style={styles.settingRow}>
              <View style={styles.settingText}>
                <Text style={[styles.settingName, { color: colors.text }]}>{kind.label}</Text>
                {kind.listKey ? (
                  <Pressable
                    onPress={() => setPickingMixList(kind.listKey)}
                    disabled={!state || mixLists.length === 0}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`${kind.label} from ${listName ?? 'no list'}. Change`}
                    style={styles.mixList}
                  >
                    <Text style={[styles.mixListName, { color: colors.indigo }]} numberOfLines={1}>
                      {mixLists.length === 0 ? 'No list with words yet' : (listName ?? 'Pick a list')}
                    </Text>
                    {mixLists.length > 0 ? <ChevronRight color={colors.indigo} size={14} /> : null}
                  </Pressable>
                ) : null}
                {state && (!kind.listKey || listName) ? (
                  <Text style={[styles.note, { color: colors.textSecondary }]}>
                    {`${cards.length} ready · ${dueNow} due today${kind.listKey ? '' : ' · from kanji you have started'}`}
                  </Text>
                ) : null}
              </View>
              <Stepper
                value={state ? state.mix[kind.key] : null}
                min={0}
                max={MIX_KIND_MAX}
                onChange={(count) => changeMix({ [kind.key]: count })}
                label={`${kind.label.toLowerCase()} in the mixed review`}
              />
            </View>
          );
        })}
        <Pressable
          onPress={() => router.push({ pathname: '/flashcards', params: { mix: '1' } })}
          disabled={mixTotal === 0}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.start,
            { backgroundColor: colors.indigo, opacity: mixTotal === 0 ? 0.4 : pressed ? 0.8 : 1 },
          ]}
        >
          <Shuffle color="#FFFFFF" size={18} />
          <Text style={styles.startLabel}>{mixTotal === 0 ? 'Nothing to mix yet' : `Start · ${mixTotal} cards`}</Text>
        </Pressable>
      </Card>

      {state && state.trouble.length > 0 ? (
        <Pressable
          onPress={() => router.push('/kanji/trouble', { withAnchor: true })}
          accessibilityRole="button"
          accessibilityLabel={`${state.trouble.length} problem kanji. Show all`}
        >
          {({ pressed }) => (
            <Card title="Problem kanji" style={{ opacity: pressed ? 0.7 : 1 }}>
              <View style={styles.troubleRow}>
                <Text style={[styles.troubleLiterals, { color: colors.text }]} numberOfLines={1}>
                  {state.trouble
                    .slice(0, 8)
                    .map((k) => k.literal)
                    .join(' ')}
                </Text>
                <ChevronRight color={colors.textSecondary} size={18} />
              </View>
              <Text style={[styles.note, { color: colors.textSecondary }]}>
                Missed often and still in Box 1–2. Open one for tips.
              </Text>
            </Card>
          )}
        </Pressable>
      ) : null}

      <Card title="Word practice">
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          {started === 0
            ? 'Uses kanji you have started. Do a writing review first.'
            : `Uses the ${started} kanji you have started.`}
        </Text>
        <View style={styles.difficulty} accessibilityRole="radiogroup" accessibilityLabel="Word practice difficulty">
          {DRILL_DIFFICULTIES.map((level) => {
            const selected = state?.drill.difficulty === level;
            return (
              <Pressable
                key={level}
                onPress={() => save(updateDrillSettings({ difficulty: level }))}
                disabled={!state}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={[
                  styles.difficultyOption,
                  { borderColor: colors.indigo, backgroundColor: selected ? colors.indigo : 'transparent' },
                ]}
              >
                <Text style={[styles.difficultyLabel, { color: selected ? '#FFFFFF' : colors.indigo }]}>
                  {DIFFICULTY_LABELS[level]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {state ? (
          <Text style={[styles.note, { color: colors.textSecondary }]}>{DIFFICULTY_NOTES[state.drill.difficulty]}</Text>
        ) : null}
        <PracticeRow
          title="Compound words"
          detail="Write whole words, one kanji at a time. A miss sends that kanji back to Box 1."
          disabled={started === 0}
          onPress={() => router.push('/drills/compounds')}
        />
        <PracticeRow
          title="Fill the gap"
          detail="Find the kanji missing from a word or sentence. Practice only."
          disabled={started === 0}
          onPress={() => router.push('/drills/cloze')}
        />
        <PracticeRow
          title="Readings"
          detail="See a word in kanji, choose how it is read. Practice only."
          disabled={started === 0}
          onPress={() => router.push('/drills/reading')}
        />
        <PracticeRow
          title="Listening"
          detail="Hear a word, find it among four. Practice only."
          disabled={started === 0}
          onPress={() => router.push('/drills/listening')}
        />
      </Card>

      <Card title="Writing settings">
        <View style={styles.settingRow}>
          <View style={styles.settingText}>
            <Text style={[styles.settingName, { color: colors.text }]}>New kanji per day</Text>
            <Text style={[styles.note, { color: colors.textSecondary }]}>Never-practised kanji added to reviews.</Text>
          </View>
          <Stepper
            value={state ? limit : null}
            min={0}
            max={DAILY_NEW_LIMIT_MAX}
            onChange={(dailyNewLimit) => change({ dailyNewLimit })}
            label="new kanji per day"
          />
        </View>
        <View style={styles.settingRow}>
          <View style={styles.settingText}>
            <Text style={[styles.settingName, { color: colors.text }]}>Stroke feedback</Text>
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              After Reveal, point out strokes drawn backwards or in a different order. Never judges length or
              neatness.
            </Text>
          </View>
          <Switch
            value={state?.settings.strokeFeedback ?? true}
            onValueChange={(strokeFeedback) => {
              useCanvasStore.getState().setStrokeFeedback(strokeFeedback);
              change({ strokeFeedback });
            }}
            disabled={!state}
            trackColor={{ true: colors.indigo }}
          />
        </View>
        <View style={styles.settingRow}>
          <View style={styles.settingText}>
            <Text style={[styles.settingName, { color: colors.text }]}>Auto-advance</Text>
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              Go straight to the next kanji after Pass or Fail.
            </Text>
          </View>
          <Switch
            value={state?.settings.autoAdvance ?? false}
            onValueChange={(autoAdvance) => change({ autoAdvance })}
            disabled={!state}
            trackColor={{ true: colors.indigo }}
          />
        </View>
      </Card>

      <Card title="Writing progress">
        {stats ? <BoxLadder byBox={stats.byLeitnerBox} newCount={stats.newCount} onPressBox={browseBox} /> : null}
        <Text style={[styles.note, { color: colors.textSecondary }]}>{LEITNER_RULE} Tap a step to see its kanji.</Text>
      </Card>

      {state && !state.showIntro ? (
        <Pressable onPress={() => setIntroDismissed(false)} accessibilityRole="button" hitSlop={8}>
          <Text style={[styles.howItWorks, { color: colors.indigo }]}>How reviewing works</Text>
        </Pressable>
      ) : null}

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
      <OptionSheet<number>
        visible={pickingMixList !== null}
        title={pickingMixList === 'adjectiveListId' ? 'Adjectives from' : 'Verbs from'}
        options={mixLists.map((list) => ({ value: list.id, label: `${list.name} · ${list.wordCount} words` }))}
        selected={pickingMixList ? (state?.mix[pickingMixList] ?? NaN) : NaN}
        onSelect={(listId) => {
          if (pickingMixList) changeMix({ [pickingMixList]: listId });
        }}
        onClose={() => setPickingMixList(null)}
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
      <Text style={[styles.settingName, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.introBody, { color: colors.textSecondary }]}>{body}</Text>
    </View>
  );
}

function PracticeRow({
  title,
  detail,
  disabled,
  onPress,
}: {
  title: string;
  detail: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.practiceRow,
        { borderTopColor: colors.border, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 },
      ]}
    >
      <View style={styles.settingText}>
        <Text style={[styles.settingName, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.note, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
      <ChevronRight color={colors.textSecondary} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mixList: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  mixListName: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '500',
  },
  introLine: {
    gap: 2,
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
  howItWorks: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    textAlign: 'center',
  },
  troubleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  troubleLiterals: {
    flex: 1,
    fontFamily: Fonts.kanji,
    fontSize: 26,
    letterSpacing: 4,
  },
  practiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sourceLabel: {
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
  sourceValue: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: 16,
    textAlign: 'right',
  },
  counts: {
    flexDirection: 'row',
    gap: Spacing.xl,
    paddingVertical: Spacing.xs,
  },
  count: {
    gap: 0,
  },
  countValue: {
    fontFamily: Fonts.latin,
    fontSize: 36,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
  },
  countLabel: {
    fontFamily: Fonts.latin,
    fontSize: 13,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
  start: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: Spacing.xs,
  },
  startLabel: {
    color: '#FFFFFF',
    fontFamily: Fonts.latin,
    fontSize: 17,
    fontWeight: '600',
  },
  difficulty: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  difficultyOption: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.xs + 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  difficultyLabel: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  settingText: {
    flex: 1,
    gap: 2,
  },
  settingName: {
    fontFamily: Fonts.latin,
    fontSize: 16,
  },
});
