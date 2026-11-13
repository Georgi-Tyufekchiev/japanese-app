import { useFocusEffect, useRouter } from 'expo-router';
import { CalendarClock, ChevronDown, CloudUpload, ListFilter, PenLine } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AnimatedCount } from '@/components/AnimatedCount';
import { BoxLadder } from '@/components/BoxLadder';
import { BreakdownShortcut } from '@/components/BreakdownShortcut';
import { Card } from '@/components/Card';
import { DrawnKanji } from '@/components/DrawnKanji';
import { FilledButton } from '@/components/FilledButton';
import { GiftIcon } from '@/components/journey/Gifts';
import { JlptRings } from '@/components/JlptRings';
import { FadeIn, Sway } from '@/components/Motion';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { TodayCard } from '@/components/TodayCard';
import { Fonts, jlptColor, leitnerColor, Radius, Spacing, withAlpha } from '@/constants/theme';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useTheme } from '@/hooks/useTheme';
import {
  exportUserDataToJson,
  getCustomLists,
  getJourney,
  getKanjiDetails,
  getKanjiOfTheDay,
  getUiSettings,
  updateUiSettings,
  type JourneyData,
  type TodayPlan,
} from '@/services/db';
import { useBrowserStore } from '@/store/browserStore';
import {
  JLPT_LEVELS,
  LEITNER_RULE,
  leitnerName,
  type CustomList,
  type JlptLevel,
  type KanjiSummary,
  type LeitnerBox,
} from '@/types/kanji';
import { decodeWritingSource, encodeWritingSource, type WritingSource } from '@/types/review';
import { backupAgeText, needsBackup } from '@/utils/backupReminder';
import { greeting } from '@/utils/encouragement';
import { giftsFor } from '@/utils/gifts';
import { legsWalked } from '@/utils/journey';

export default function DashboardScreen() {
  const { colors, isDark } = useTheme();
  const { stats, error } = useDashboardStats();
  const router = useRouter();
  const setBrowserFilter = useBrowserStore((state) => state.setFilter);
  const [plan, setPlan] = useState<TodayPlan | null>(null);
  const [journey, setJourney] = useState<JourneyData | null>(null);
  const [kanjiOfTheDay, setKanjiOfTheDay] = useState<KanjiSummary | null>(null);
  const [dailyStrokes, setDailyStrokes] = useState<string[] | null>(null);
  // Bumped on every visit so the kanji of the day writes itself again.
  const [visit, setVisit] = useState(0);
  const [dailySource, setDailySource] = useState<WritingSource>({ kind: 'all' });
  const [lists, setLists] = useState<CustomList[]>([]);
  const [pickingSource, setPickingSource] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null | undefined>(undefined);
  const [revision, setRevision] = useState(0);

  // Refresh after every session: counts, streak and the day may all have changed.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getJourney(), getUiSettings(), getCustomLists()])
        .then(async ([journeyData, ui, allLists]) => {
          // A deleted list falls back to all kanji.
          const saved = ui.kanjiOfTheDaySource;
          const source =
            saved.kind === 'list' && !allLists.some((l) => l.id === saved.listId) ? ({ kind: 'all' } as const) : saved;
          const kanji = await getKanjiOfTheDay(source);
          const details = kanji ? await getKanjiDetails(kanji.literal) : null;
          if (!active) return;
          setPlan(journeyData.plan);
          setJourney(journeyData);
          setDailySource(source);
          setLists(allLists);
          setKanjiOfTheDay(kanji);
          setDailyStrokes(details?.strokePaths ?? null);
          setLastBackupAt(ui.lastBackupAt);
          setVisit((v) => v + 1);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- revision only triggers a reload
    }, [revision]),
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
    updateUiSettings({ kanjiOfTheDaySource: decodeWritingSource(value) })
      .then(() => setRevision((r) => r + 1))
      .catch((e: unknown) => Alert.alert('Could not save setting', e instanceof Error ? e.message : String(e)));
  };

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.vermilion, fontFamily: Fonts.latin }}>{error}</Text>
      </View>
    );
  }

  if (!stats) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  const practised = stats.totalKanji - stats.newCount;
  // From today's queues once loaded, so the tile counts what Study can review (the writing review's
  // source, buried flashcards held back), not every due kanji.
  const writingDue = plan ? plan.writing.due : stats.writingDueCount;
  const flashcardsDue = plan ? plan.flashcards.due + plan.myWords.due : stats.flashcardDueCount;
  const dueTotal = writingDue + flashcardsDue;
  const browseLevel = (level: JlptLevel) => {
    setBrowserFilter('jlpt', level);
    router.navigate('/kanji');
  };
  const browseBox = (box: LeitnerBox) => {
    setBrowserFilter('box', box);
    router.navigate('/kanji');
  };
  const hello = greeting(new Date().getHours());
  const left = plan
    ? plan.writing.due + plan.writing.fresh + plan.flashcards.due + plan.flashcards.fresh + plan.myWords.due + plan.myWords.fresh
    : 0;
  const gifts = journey ? giftsFor(legsWalked(journey.journey.studyDaysBefore)) : [];
  const subtitle = !plan
    ? hello.en
    : left > 0
      ? `${hello.en} · ${left} ${left === 1 ? 'review' : 'reviews'} waiting for you`
      : plan.done.writing + plan.done.flashcards > 0
        ? `${hello.en} · all done for today, nice work`
        : hello.en;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <FadeIn>
        <View style={styles.heroRow}>
          <View style={styles.heroText}>
            <Text style={[styles.hero, { color: colors.text }]}>{hello.ja}</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
          </View>
          {/* Gifts Tama brought home for the Dashboard (docs/journey.md). */}
          {gifts.includes('sensu') ? <GiftIcon gift="sensu" height={30} /> : null}
          {gifts.includes('furin') ? (
            <Sway>
              <GiftIcon gift="furin" height={58} />
            </Sway>
          ) : null}
        </View>
      </FadeIn>

      {plan ? (
        <FadeIn delay={80}>
          <TodayCard plan={plan} journey={journey} />
        </FadeIn>
      ) : null}

      {lastBackupAt !== undefined && needsBackup(lastBackupAt, practised > 0, new Date()) ? (
        <FadeIn delay={120}>
          <View style={[styles.backup, { backgroundColor: colors.amberSoft, borderColor: colors.amber }]}>
            <CloudUpload color={colors.amber} size={22} />
            <View style={styles.backupText}>
              <Text style={[styles.backupTitle, { color: colors.text }]}>Keep your progress safe</Text>
              <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>
                {backupAgeText(lastBackupAt, new Date())}. Save a backup to Files or iCloud Drive.
              </Text>
            </View>
            <FilledButton label="Back up" size="small" color={colors.amber} onPress={backUpNow} />
          </View>
        </FadeIn>
      ) : null}

      {kanjiOfTheDay ? (
        <FadeIn delay={160}>
          <Pressable
            onPress={() => router.push({ pathname: '/kanji/[literal]', params: { literal: kanjiOfTheDay.literal } }, { withAnchor: true })}
            accessibilityRole="button"
            accessibilityLabel={`Kanji of the day: ${kanjiOfTheDay.literal}, ${kanjiOfTheDay.meanings[0] ?? ''}`}
          >
            {({ pressed }) => (
              <Card
                title="Kanji of the day"
                style={{ opacity: pressed ? 0.7 : 1 }}
                action={
                  <Pressable
                    onPress={() => setPickingSource(true)}
                    hitSlop={8}
                    style={({ pressed }) => [
                      styles.sourceChip,
                      { backgroundColor: colors.indigoSoft, borderColor: colors.indigo, opacity: pressed ? 0.6 : 1 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Kanji of the day from ${sourceLabel}. Change`}
                  >
                    <ListFilter color={colors.indigo} size={14} />
                    <Text style={[styles.sourceChipLabel, { color: colors.indigo }]} numberOfLines={1}>
                      {sourceLabel.replace(/^JLPT /, '').replace(/^List: /, '')}
                    </Text>
                    <ChevronDown color={colors.indigo} size={14} />
                  </Pressable>
                }
              >
                <View style={styles.daily}>
                  {dailyStrokes ? (
                    <DrawnKanji key={`${kanjiOfTheDay.literal}-${visit}`} strokePaths={dailyStrokes} size={76} />
                  ) : (
                    <Text style={[styles.dailyLiteral, { color: colors.text }]}>{kanjiOfTheDay.literal}</Text>
                  )}
                  <View style={styles.dailyText}>
                    <Text style={[styles.dailyMeaning, { color: colors.text }]} numberOfLines={2}>
                      {kanjiOfTheDay.meanings.slice(0, 3).join(', ')}
                    </Text>
                    <Text style={[styles.dailyReadings, { color: colors.textSecondary }]} numberOfLines={1}>
                      {[...kanjiOfTheDay.onyomi.slice(0, 2), ...kanjiOfTheDay.kunyomi.slice(0, 2)].join('、')}
                    </Text>
                    <View style={styles.dailyChips}>
                      {kanjiOfTheDay.jlpt ? (
                        <Text
                          style={[
                            styles.dailyChip,
                            {
                              color: jlptColor(kanjiOfTheDay.jlpt, isDark),
                              backgroundColor: withAlpha(jlptColor(kanjiOfTheDay.jlpt, isDark), 0.16),
                            },
                          ]}
                        >
                          N{kanjiOfTheDay.jlpt}
                        </Text>
                      ) : null}
                      <Text
                        style={[
                          styles.dailyChip,
                          {
                            color: leitnerColor(kanjiOfTheDay.leitnerBox, isDark),
                            backgroundColor: withAlpha(leitnerColor(kanjiOfTheDay.leitnerBox, isDark), 0.16),
                          },
                        ]}
                      >
                        {leitnerName(kanjiOfTheDay.leitnerBox)}
                      </Text>
                    </View>
                  </View>
                </View>
              </Card>
            )}
          </Pressable>
        </FadeIn>
      ) : null}

      <FadeIn delay={240} style={styles.tiles}>
        <Card style={styles.tile}>
          <View style={[styles.tileIcon, { backgroundColor: colors.indigoSoft }]}>
            <PenLine color={colors.indigo} size={18} />
          </View>
          <AnimatedCount value={practised} style={[styles.tileValue, { color: colors.text }]} />
          <Text style={[styles.tileLabel, { color: colors.textSecondary }]}>Kanji started</Text>
          <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>
            of {stats.totalKanji.toLocaleString()} in the dictionary
          </Text>
        </Card>
        <Card style={styles.tile}>
          <View style={[styles.tileIcon, { backgroundColor: colors.amberSoft }]}>
            <CalendarClock color={colors.amber} size={18} />
          </View>
          <AnimatedCount value={dueTotal} style={[styles.tileValue, { color: colors.text }]} />
          <Text style={[styles.tileLabel, { color: colors.textSecondary }]}>Due today</Text>
          <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>
            {writingDue} writing · {flashcardsDue} flashcards
          </Text>
        </Card>
      </FadeIn>

      <FadeIn delay={280}>
        <BreakdownShortcut />
      </FadeIn>

      <FadeIn delay={320}>
        <Card title="Your JLPT journey">
          <JlptRings
            levels={stats.byJlpt.flatMap(({ level, count, started }) => (level ? [{ level, count, started }] : []))}
            onPress={browseLevel}
          />
          <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>
            Kanji started per level. Tap a level to browse it.
          </Text>
        </Card>
      </FadeIn>

      <FadeIn delay={400}>
        <Card title="Writing progress">
          <BoxLadder byBox={stats.byLeitnerBox} newCount={stats.newCount} onPressBox={browseBox} />
          <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>
            {LEITNER_RULE} Tap a step to see its kanji.
          </Text>
        </Card>
      </FadeIn>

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
  sourceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 170,
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
  },
  sourceChipLabel: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  heroText: {
    flex: 1,
  },
  hero: {
    fontFamily: Fonts.kanji,
    fontSize: 38,
    marginTop: Spacing.sm,
  },
  backup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
  },
  backupText: {
    flex: 1,
    gap: 2,
  },
  backupTitle: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
  },
  tileIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  dailyChips: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  dailyChip: {
    overflow: 'hidden',
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    fontFamily: Fonts.latin,
    fontSize: 12,
    fontWeight: '700',
  },
  subtitle: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    marginBottom: Spacing.xs,
  },
  daily: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  dailyLiteral: {
    fontFamily: Fonts.kanji,
    fontSize: 56,
    lineHeight: 70,
  },
  dailyText: {
    flex: 1,
    gap: 2,
  },
  dailyMeaning: {
    fontFamily: Fonts.latin,
    fontSize: 17,
    fontWeight: '500',
  },
  dailyReadings: {
    fontFamily: Fonts.ui,
    fontSize: 14,
  },
  tiles: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  tile: {
    flex: 1,
    gap: 2,
  },
  tileValue: {
    fontFamily: Fonts.latin,
    fontSize: 32,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
  },
  tileLabel: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  tileDetail: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
});
