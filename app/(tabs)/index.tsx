import { useFocusEffect, useNavigation, useRouter, type Href } from 'expo-router';
import { Flame } from 'lucide-react-native';
import { useCallback, useLayoutEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { FadeIn } from '@/components/Motion';
import { HeaderAction } from '@/components/navigation/HeaderAction';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { ErrorView, LoadingView } from '@/components/StateView';
import { openGuide } from '@/components/guide/thread';
import { startStudy, TodayCard } from '@/components/TodayCard';
import { GreetingRow } from '@/components/today/GreetingRow';
import { KanjiOfTheDay } from '@/components/today/KanjiOfTheDay';
import { OfTheDay } from '@/components/today/OfTheDay';
import { PrintBand } from '@/components/today/PrintBand';
import { ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getLyricOfTheDay, getSentenceOfTheDay } from '@/services/dailyLines';
import { useDataRevision } from '@/store/dataRevision';
import { useLessonPreview } from '@/store/lessonPreview';
import { getGuideToday, setGuideLength, type GuideToday } from '@/services/db/guide';
import {
  countTroubleKanji,
  exportUserDataToJson,
  getCustomLists,
  getJourney,
  getKanjiOfTheDay,
  getLastBackupAt,
  getLessonSummary,
  getUiSettings,
  updateUiSettings,
  type JourneyData,
  type TodayPlan,
} from '@/services/db';
import { JLPT_LEVELS, type CustomList, type KanjiSummary } from '@/types/kanji';
import { decodeWritingSource, encodeWritingSource, type WritingSource } from '@/types/review';
import { backupAgeText, needsBackup } from '@/utils/backupReminder';
import type { DailyLyric, DailySentence } from '@/utils/dailyLines';
import { greeting } from '@/utils/encouragement';
import { nextStep } from '@/utils/guide';
import { usableWritingSource, writingSourceSettingFor } from '@/utils/listRefs';
import { reviewTotals } from '@/utils/today';

/** The guided session on the card: null when it can't be read; `words` once the lesson's are counted. */
type GuideState = (GuideToday & { words?: { known: number; total: number } }) | null;

/**
 * The Today tab answers "what do I do now?": the print of where Tama has got to, the greeting with Tama, one card (the
 * lesson, today's pattern and the one Start of the guided session, docs/guided-session.md), the kanji, sentence and lyric of the day, then Tricky kanji and a
 * backup reminder when there is something. The streak is the header's action; the queues are on the Review tab.
 * Flat: no boxes, `Spacing.lg` between groups, a hairline under each row.
 */
export default function TodayScreen() {
  const { colors } = useTheme();
  // A sync, a restore or coming back to the front (perhaps on a new day): load again while the tab is open.
  const dataRevision = useDataRevision((s) => s.revision);
  const { stats, error: statsError, reload: reloadStats } = useDashboardStats(dataRevision);
  const router = useRouter();
  const routes = useStackRoutes();
  const navigation = useNavigation();
  const [plan, setPlan] = useState<TodayPlan | null>(null);
  const [journey, setJourney] = useState<JourneyData | null>(null);
  const [kanjiOfTheDay, setKanjiOfTheDay] = useState<KanjiSummary | null>(null);
  const [dailySource, setDailySource] = useState<WritingSource>({ kind: 'all' });
  const [lists, setLists] = useState<CustomList[]>([]);
  const [pickingSource, setPickingSource] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  // The Tricky kanji row: a failed count leaves it out, so the plan never waits on it.
  const [troubleCount, setTroubleCount] = useState(0);
  // Sentence and Lyric of the day: read after the plan is on screen, and a failure only leaves them out.
  const [sentenceOfTheDay, setSentenceOfTheDay] = useState<DailySentence | null>(null);
  const [lyricOfTheDay, setLyricOfTheDay] = useState<DailyLyric | null>(null);
  // Also after the plan (undefined while read), so the card doesn't change under the learner's thumb.
  const [guide, setGuide] = useState<GuideState | undefined>(undefined);
  const planReady = plan !== null;

  const streak = plan?.streak;
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: streak
        ? () => (
            <HeaderAction
              icon={Flame}
              label={`${streak.days} ${streak.days === 1 ? 'day' : 'days'}`}
              accessibilityLabel={`Study streak: ${streak.days} ${streak.days === 1 ? 'day' : 'days'}`}
              tone={streak.days > 0 ? 'amber' : 'muted'}
              // Filled once today counts.
              filled={streak.activeToday}
              onPress={() => router.push('/journey')}
            />
          )
        : undefined,
    });
  }, [navigation, router, streak]);

  // Refresh after every session: counts, streak and the day may all have changed.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        getJourney(),
        getUiSettings(),
        getCustomLists(),
        countTroubleKanji().catch(() => 0),
        getLastBackupAt().catch(() => null),
      ])
        .then(async ([journeyData, ui, allLists, tricky, backupAt]) => {
          // The saved list by name; one that is gone falls back to all kanji.
          const source = usableWritingSource(ui.kanjiOfTheDaySource, allLists);
          const kanji = await getKanjiOfTheDay(source);
          if (!active) return;
          setTroubleCount(tricky);
          setPlan(journeyData.plan);
          setJourney(journeyData);
          setDailySource(source);
          setLists(allLists);
          setKanjiOfTheDay(kanji);
          setLastBackupAt(backupAt);
          setLoadError(null);
        })
        .catch((e: unknown) => {
          if (active) setLoadError(e instanceof Error ? e.message : String(e));
        });
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the revisions only trigger a reload
    }, [revision, dataRevision]),
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getSentenceOfTheDay()
        .catch(() => null)
        .then((sentence) => {
          if (active) setSentenceOfTheDay(sentence);
        });
      getLyricOfTheDay()
        .catch(() => null)
        .then((lyric) => {
          if (active) setLyricOfTheDay(lyric);
        });
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the revision only triggers a reload
    }, [dataRevision]),
  );

  // Again on focus: a step done, words marked known or another lesson chosen all change the card.
  useFocusEffect(
    useCallback(() => {
      if (!planReady) return undefined;
      let active = true;
      getGuideToday()
        .then(async (today) => {
          if (!active) return;
          // The card first, so it is there while the words are counted.
          setGuide((now) => ({ ...today, words: now?.lesson === today.lesson ? now.words : undefined }));
          if (today.lesson === null) return;
          const { counts } = await getLessonSummary(today.lesson);
          if (active) setGuide({ ...today, words: { known: counts.wordsKnown, total: counts.wordsTotal } });
        })
        .catch(() => {
          if (active) setGuide((now) => now ?? null);
        });
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the revision only triggers a reload
    }, [planReady, dataRevision]),
  );

  const sourceOptions: Option<string>[] = [
    { value: 'all', label: 'All kanji' },
    ...JLPT_LEVELS.map((level) => ({ value: `jlpt:${level}`, label: `JLPT N${level}` })),
    ...lists.map((list) => ({ value: `list:${list.id}`, label: `List: ${list.name}` })),
  ];
  const sourceKey = encodeWritingSource(dailySource);
  const sourceLabel = sourceOptions.find((o) => o.value === sourceKey)?.label ?? 'All kanji';
  const backUpNow = () => {
    exportUserDataToJson()
      .then(() => setRevision((r) => r + 1))
      .catch((e: unknown) => Alert.alert('Export failed', e instanceof Error ? e.message : String(e)));
  };
  const chooseSource = (value: string) => {
    updateUiSettings({ kanjiOfTheDaySource: writingSourceSettingFor(decodeWritingSource(value), lists) })
      .then(() => setRevision((r) => r + 1))
      .catch((e: unknown) => Alert.alert('Could not save setting', e instanceof Error ? e.message : String(e)));
  };
  // Loads both again: the kanji totals and today's plan.
  const retry = () => {
    setLoadError(null);
    reloadStats();
    setRevision((r) => r + 1);
  };

  const error = statsError ?? loadError;
  if (error) return <ErrorView text={error} onRetry={retry} />;
  if (!stats) return <LoadingView />;

  const practised = stats.totalKanji - stats.newCount;
  const hello = greeting(new Date().getHours());
  const left = plan ? reviewTotals(plan.writing, plan.flashcards, plan.myWords).left : 0;
  // Today's counts are the plan's alone (below); the greeting only cheers a finished day.
  // Not while a guided session is there to start or finish (or not read yet).
  const underWay = guide === undefined || (guide?.day ? nextStep(guide.day) !== null : !!guide?.pattern);
  const subtitle =
    plan && left === 0 && !underWay && plan.done.writing + plan.done.flashcards > 0 ? `${hello.en} · all done for today, nice work` : hello.en;
  const showBackup = lastBackupAt !== undefined && needsBackup(lastBackupAt, practised > 0, new Date());
  const openLesson = () => {
    // The lesson the row names, not one left open as a preview.
    useLessonPreview.getState().setPreview(null);
    router.navigate('/lessons');
  };
  const startToday = (today: TodayPlan) =>
    void openGuide(router, today).then((opened) => (opened ? undefined : startStudy(router, today)));
  const chooseLength = (length: GuideToday['length']) => {
    setGuide((now) => (now ? { ...now, length } : now));
    setGuideLength(length).catch((e: unknown) => Alert.alert('Could not save setting', e instanceof Error ? e.message : String(e)));
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      // If a bar ever overlaps the page (a translucent tab bar), iOS insets the content and the indicator by it; with
      // the bar below the page, as now, this adds nothing and paddingBottom alone clears it.
      contentInsetAdjustmentBehavior="automatic"
    >
      <PrintBand journey={journey} />

      <View style={styles.page}>
        {/* The page's one entrance: the greeting and what to do now. */}
        <FadeIn style={styles.lead}>
          <GreetingRow greeting={hello.ja} subtitle={subtitle} journey={journey} />
          {plan && guide !== undefined ? <TodayCard plan={plan} guide={guide} onOpenLesson={openLesson} onLength={chooseLength} onStart={() => startToday(plan)} /> : null}
        </FadeIn>

        {kanjiOfTheDay ? (
          <KanjiOfTheDay
            kanji={kanjiOfTheDay}
            sourceLabel={sourceLabel}
            onPickSource={() => setPickingSource(true)}
            onOpen={() => router.push(routes.kanji.page(kanjiOfTheDay.literal))}
          />
        ) : null}

        <OfTheDay
          sentence={sentenceOfTheDay}
          lyric={lyricOfTheDay}
          onOpenWord={(id) => router.push(routes.word(id))}
          onOpenLyric={(link) => router.push(link as Href)}
        />

        {troubleCount > 0 || showBackup ? (
          <View>
            {troubleCount > 0 ? (
              <ListRow
                title="Tricky kanji"
                value={`${troubleCount} to revisit`}
                accessibilityLabel={`Tricky kanji: ${troubleCount} to revisit`}
                onPress={() => router.push(routes.tricky())}
              />
            ) : null}
            {showBackup ? (
              <ListRow
                title="Backup"
                titleNode={<Text style={[styles.backupTitle, { color: colors.amberText }]}>Backup</Text>}
                detail={backupAgeText(lastBackupAt, new Date())}
                accessory={<FilledButton label="Back up" size="small" variant="outline" onPress={backUpNow} />}
              />
            ) : null}
          </View>
        ) : null}
      </View>

      <OptionSheet
        visible={pickingSource}
        title="Kanji of the day from"
        options={sourceOptions}
        selected={sourceKey}
        onSelect={(value) => {
          setPickingSource(false);
          chooseSource(value);
        }}
        onClose={() => setPickingSource(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: Spacing.xl,
  },
  page: {
    ...ReadingColumn,
    padding: Spacing.md,
    gap: Spacing.lg,
  },
  lead: {
    gap: Spacing.md,
  },
  backupTitle: {
    ...TextStyles.rowTitle,
  },
});
