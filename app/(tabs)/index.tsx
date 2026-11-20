import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronDown, ChevronRight, CloudUpload, ListFilter, MessageSquareQuote, Target } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BreakdownShortcut } from '@/components/BreakdownShortcut';
import { FilledButton } from '@/components/FilledButton';
import { GiftIcon } from '@/components/journey/Gifts';
import { GrammarSheet } from '@/components/GrammarSheet';
import { FadeIn, Sway } from '@/components/Motion';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { Section } from '@/components/Section';
import { TodayCard } from '@/components/TodayCard';
import { LessonBlock } from '@/components/today/LessonBlock';
import { QuietRow, QuietRows } from '@/components/today/QuietRows';
import { ReminderBlock } from '@/components/today/ReminderBlock';
import {
  Fonts,
  IconSize,
  jlptColor,
  jlptTextColor,
  leitnerColor,
  leitnerTextColor,
  MaxScale,
  PRESSED_OPACITY,
  Radius,
  Spacing,
  Type,
  withAlpha,
} from '@/constants/theme';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useTheme } from '@/hooks/useTheme';
import {
  countSavedLinesSince,
  countTroubleKanji,
  exportUserDataToJson,
  getCustomLists,
  getGrammarSettings,
  getJourney,
  getKanjiOfTheDay,
  getLessonSummary,
  getUiSettings,
  updateUiSettings,
  type JourneyData,
  type LessonSummary,
  type TodayPlan,
} from '@/services/db';
import { localDateString } from '@/services/srs/dates';
import { JLPT_LEVELS, leitnerName, type CustomList, type KanjiSummary } from '@/types/kanji';
import { decodeWritingSource, encodeWritingSource, type WritingSource } from '@/types/review';
import { backupAgeText, needsBackup } from '@/utils/backupReminder';
import { greeting } from '@/utils/encouragement';
import { giftsFor } from '@/utils/gifts';
import { legsWalked } from '@/utils/journey';
import { reminderOfTheDay } from '@/utils/lessonPage';

/** How far back "new this week" on the Saved lines row looks. */
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Each block of the page fades in this much after the one above it. */
const FADE_STEP = 40;

/**
 * The Today tab answers "what do I do now?": the greeting, then today's plan with its one Study button, the learner's
 * lesson (how ready they are, with two quiet actions), a grammar reminder of the day, the kanji of the day, and the
 * quiet rows (Tricky kanji, Saved lines this week, a backup reminder when one is due, the sentence breakdown).
 * Sections on the page, no boxes. One rhythm: the greeting and today's status (streak, progress, done line, Tama) are
 * one lead group (`Spacing.lg` inside), then `Spacing.xl` between Sections, each with its SectionTitle; every row you
 * can tap ends in the same small grey chevron, and the only rules on the page are the hairlines between the quiet
 * rows. How far along the kanji are (the JLPT rings, the box ladder) is at the top of the Kanji tab.
 */
export default function TodayScreen() {
  const { colors, isDark } = useTheme();
  const { stats, error: statsError, reload: reloadStats } = useDashboardStats();
  const router = useRouter();
  const [plan, setPlan] = useState<TodayPlan | null>(null);
  const [journey, setJourney] = useState<JourneyData | null>(null);
  const [kanjiOfTheDay, setKanjiOfTheDay] = useState<KanjiSummary | null>(null);
  const [dailySource, setDailySource] = useState<WritingSource>({ kind: 'all' });
  const [lists, setLists] = useState<CustomList[]>([]);
  const [pickingSource, setPickingSource] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  // The lesson block and the quiet rows: a failed load leaves its part out, so the plan never waits on them.
  // `undefined` is "not loaded yet" (nothing is drawn for it); `null` is "no lesson set".
  const [lesson, setLesson] = useState<number | null | undefined>(undefined);
  const [lessonSummary, setLessonSummary] = useState<LessonSummary | null>(null);
  const [troubleCount, setTroubleCount] = useState(0);
  const [newLines, setNewLines] = useState(0);
  const [reminderOpen, setReminderOpen] = useState<string | null>(null);

  // Refresh after every session: counts, streak and the day may all have changed.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const since = new Date(Date.now() - WEEK_MS).toISOString();
      Promise.all([
        getJourney(),
        getUiSettings(),
        getCustomLists(),
        getGrammarSettings().catch(() => null),
        countTroubleKanji().catch(() => 0),
        countSavedLinesSince(since).catch(() => 0),
      ])
        .then(async ([journeyData, ui, allLists, grammar, tricky, savedLines]) => {
          // A deleted list falls back to all kanji.
          const saved = ui.kanjiOfTheDaySource;
          const source =
            saved.kind === 'list' && !allLists.some((l) => l.id === saved.listId) ? ({ kind: 'all' } as const) : saved;
          const myLesson = grammar?.lesson ?? null;
          const [kanji, summary] = await Promise.all([
            getKanjiOfTheDay(source),
            myLesson === null ? null : getLessonSummary(myLesson).catch(() => null),
          ]);
          if (!active) return;
          setLesson(myLesson);
          setLessonSummary(summary);
          setTroubleCount(tricky);
          setNewLines(savedLines);
          setPlan(journeyData.plan);
          setJourney(journeyData);
          setDailySource(source);
          setLists(allLists);
          setKanjiOfTheDay(kanji);
          setLastBackupAt(ui.lastBackupAt);
          setLoadError(null);
        })
        .catch((e: unknown) => {
          if (active) setLoadError(e instanceof Error ? e.message : String(e));
        });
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
  // Loads both again: the kanji totals and today's plan.
  const retry = () => {
    setLoadError(null);
    reloadStats();
    setRevision((r) => r + 1);
  };

  // The day's reminder depends on the date and the lesson alone (like the kanji of the day).
  const today = localDateString(new Date());
  const reminder = useMemo(() => reminderOfTheDay(lesson ?? null, today), [lesson, today]);

  const error = statsError ?? loadError;
  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.vermilionText }]}>{error}</Text>
        <FilledButton label="Retry" variant="outline" onPress={retry} />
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
  const hello = greeting(new Date().getHours());
  const left = plan
    ? plan.writing.due + plan.writing.fresh + plan.flashcards.due + plan.flashcards.fresh + plan.myWords.due + plan.myWords.fresh
    : 0;
  const gifts = journey ? giftsFor(legsWalked(journey.journey.studyDaysBefore)) : [];
  // Today's counts are the plan's alone (just below); the greeting only cheers a finished day.
  const subtitle =
    plan && left === 0 && plan.done.writing + plan.done.flashcards > 0 ? `${hello.en} · all done for today, nice work` : hello.en;
  const showBackup = lastBackupAt !== undefined && needsBackup(lastBackupAt, practised > 0, new Date());

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      // If a bar ever overlaps the page (a translucent tab bar), iOS insets the content and the indicator by it; with
      // the bar below the page, as now, this adds nothing and paddingBottom alone clears it.
      contentInsetAdjustmentBehavior="automatic"
    >
      {/* The lead: the greeting and today's status read as one group, closer together than the Sections below. */}
      <View style={styles.lead}>
        <FadeIn>
          <View style={styles.heroRow}>
            <View style={styles.heroText}>
              <Text style={[styles.hero, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
                {hello.ja}
              </Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
            </View>
            {/* Gifts Tama brought home for the Today tab (docs/journey.md). */}
            {gifts.includes('sensu') ? <GiftIcon gift="sensu" height={30} /> : null}
            {gifts.includes('furin') ? (
              <Sway>
                <GiftIcon gift="furin" height={58} />
              </Sway>
            ) : null}
          </View>
        </FadeIn>

        {plan ? (
          <FadeIn delay={FADE_STEP}>
            <TodayCard plan={plan} journey={journey} />
          </FadeIn>
        ) : null}
      </View>

      {lesson !== undefined ? (
        <FadeIn delay={FADE_STEP * 2}>
          <LessonBlock lesson={lesson} summary={lessonSummary} />
        </FadeIn>
      ) : null}

      {reminder ? (
        <FadeIn delay={FADE_STEP * 3}>
          <ReminderBlock pattern={reminder} onOpen={setReminderOpen} />
        </FadeIn>
      ) : null}

      {kanjiOfTheDay ? (
        <FadeIn delay={FADE_STEP * 4}>
          {/* The source chip sits in the title row, outside the glyph's own button, so VoiceOver reaches both. */}
          <Section
            title="Kanji of the day"
            action={
              <Pressable
                onPress={() => setPickingSource(true)}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.sourceChip,
                  { backgroundColor: colors.indigoSoft, borderColor: colors.indigo, opacity: pressed ? PRESSED_OPACITY : 1 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Kanji of the day from ${sourceLabel}. Change`}
              >
                <ListFilter color={colors.indigo} size={IconSize.sm} />
                <Text
                  style={[styles.sourceChipLabel, { color: colors.indigoText }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={MaxScale.label}
                >
                  {sourceLabel.replace(/^JLPT /, '').replace(/^List: /, '')}
                </Text>
                <ChevronDown color={colors.indigo} size={IconSize.sm} />
              </Pressable>
            }
          >
            <Pressable
              onPress={() =>
                router.push({ pathname: '/kanji/[literal]', params: { literal: kanjiOfTheDay.literal } }, { withAnchor: true })
              }
              accessibilityRole="button"
              accessibilityLabel={`Kanji of the day: ${kanjiOfTheDay.literal}, ${kanjiOfTheDay.meanings[0] ?? ''}`}
              accessibilityHint="Opens the kanji page"
              style={({ pressed }) => [styles.daily, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <Text style={[styles.dailyLiteral, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
                {kanjiOfTheDay.literal}
              </Text>
              <View style={styles.dailyText}>
                <Text style={[styles.dailyMeaning, { color: colors.text }]} numberOfLines={2} lineBreakStrategyIOS="push-out">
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
                          color: jlptTextColor(kanjiOfTheDay.jlpt, isDark),
                          backgroundColor: withAlpha(jlptColor(kanjiOfTheDay.jlpt, isDark), 0.16),
                        },
                      ]}
                      maxFontSizeMultiplier={MaxScale.label}
                    >
                      N{kanjiOfTheDay.jlpt}
                    </Text>
                  ) : null}
                  <Text
                    style={[
                      styles.dailyChip,
                      {
                        color: leitnerTextColor(kanjiOfTheDay.leitnerBox, isDark),
                        backgroundColor: withAlpha(leitnerColor(kanjiOfTheDay.leitnerBox, isDark), 0.16),
                      },
                    ]}
                    maxFontSizeMultiplier={MaxScale.label}
                  >
                    {leitnerName(kanjiOfTheDay.leitnerBox)}
                  </Text>
                </View>
              </View>
              <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
            </Pressable>
          </Section>
        </FadeIn>
      ) : null}

      {lesson !== undefined ? (
        <FadeIn delay={FADE_STEP * 5}>
          <QuietRows>
            {troubleCount > 0 ? (
              <QuietRow
                icon={Target}
                tone="amber"
                title="Tricky kanji"
                detail={`${troubleCount} to revisit`}
                accessibilityLabel={`Tricky kanji: ${troubleCount} to revisit`}
                onPress={() => router.push('/kanji/trouble', { withAnchor: true })}
              />
            ) : null}
            {newLines > 0 ? (
              <QuietRow
                icon={MessageSquareQuote}
                title="Saved lines"
                detail={`${newLines} new this week`}
                accessibilityLabel={`Saved lines: ${newLines} new this week`}
                onPress={() => router.push('/words/saved-lines')}
              />
            ) : null}
            {showBackup ? (
              // Amber icon and title carry it; the button is the row's action.
              <View style={styles.backup}>
                <CloudUpload color={colors.amber} size={IconSize.md} />
                <View style={styles.backupText}>
                  <Text style={[styles.backupTitle, { color: colors.amberText }]}>Keep your progress safe</Text>
                  <Text style={[styles.backupDetail, { color: colors.textSecondary }]}>
                    {backupAgeText(lastBackupAt, new Date())}. Save a backup to Files or iCloud Drive.
                  </Text>
                </View>
                <FilledButton label="Back up" size="small" variant="outline" color={colors.amber} onPress={backUpNow} />
              </View>
            ) : null}
            <BreakdownShortcut />
          </QuietRows>
        </FadeIn>
      ) : null}

      <GrammarSheet patternId={reminderOpen} onClose={() => setReminderOpen(null)} stack="lessons" />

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
    gap: Spacing.xs,
    maxWidth: 170,
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
  },
  sourceChipLabel: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
  },
  errorText: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    textAlign: 'center',
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  lead: {
    gap: Spacing.lg,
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
    fontSize: Type.display,
  },
  backup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    paddingVertical: Spacing.sm,
  },
  backupText: {
    flex: 1,
    gap: 2,
  },
  backupTitle: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  backupDetail: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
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
    fontSize: Type.xs,
    fontWeight: '700',
  },
  subtitle: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    marginTop: Spacing.xs,
  },
  daily: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  dailyLiteral: {
    fontFamily: Fonts.kanji,
    fontSize: 80,
    lineHeight: 96,
  },
  dailyText: {
    flex: 1,
    gap: Spacing.xs,
  },
  dailyMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    fontWeight: '500',
  },
  dailyReadings: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
  },
});
