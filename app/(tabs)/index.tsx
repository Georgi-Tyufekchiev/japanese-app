import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { ChevronDown, ChevronRight, CloudUpload, ListFilter, Target } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { GiftIcon } from '@/components/journey/Gifts';
import { FadeIn, Sway } from '@/components/Motion';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { Section } from '@/components/Section';
import { TodayCard } from '@/components/TodayCard';
import { OfTheDay } from '@/components/today/OfTheDay';
import { QuietRow, QuietRows } from '@/components/today/QuietRows';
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
import { getLyricOfTheDay, getSentenceOfTheDay } from '@/services/dailyLines';
import { useDataRevision } from '@/store/dataRevision';
import {
  countTroubleKanji,
  exportUserDataToJson,
  getCustomLists,
  getJourney,
  getKanjiOfTheDay,
  getLastBackupAt,
  getUiSettings,
  updateUiSettings,
  type JourneyData,
  type TodayPlan,
} from '@/services/db';
import { JLPT_LEVELS, leitnerName, type CustomList, type KanjiSummary } from '@/types/kanji';
import { decodeWritingSource, encodeWritingSource, type WritingSource } from '@/types/review';
import { backupAgeText, needsBackup } from '@/utils/backupReminder';
import type { DailyLyric, DailySentence } from '@/utils/dailyLines';
import { greeting } from '@/utils/encouragement';
import { usableWritingSource, writingSourceSettingFor } from '@/utils/listRefs';
import { giftsFor } from '@/utils/gifts';
import { legsWalked } from '@/utils/journey';

/** Each block of the page fades in this much after the one above it. */
const FADE_STEP = 40;

/**
 * The Today tab answers "what do I do now?": the greeting, then today's plan with its one Study button, the kanji of
 * the day, and the quiet rows (Tricky kanji, a backup reminder when one is due). Kanji and words are the app's main
 * idea, so lessons and grammar live in the Lessons tab and the breakdown in the Words tab.
 * Sections on the page, no boxes. One rhythm: the greeting and today's status (streak, progress, done line, Tama) are
 * one lead group (`Spacing.lg` inside), then `Spacing.xl` between Sections, each with its SectionTitle; every row you
 * can tap ends in the same small grey chevron, and the only rules on the page are the hairlines between the quiet
 * rows. How far along the kanji are (the JLPT rings, the box ladder) is at the top of the Kanji tab.
 */
export default function TodayScreen() {
  const { colors, isDark } = useTheme();
  // A sync, a restore or coming back to the front (perhaps on a new day): load again while the tab is open.
  const dataRevision = useDataRevision((s) => s.revision);
  const { stats, error: statsError, reload: reloadStats } = useDashboardStats(dataRevision);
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
  // The Tricky kanji row: a failed count leaves it out, so the plan never waits on it.
  const [troubleCount, setTroubleCount] = useState(0);
  // Sentence and Lyric of the day: read after the plan is on screen, and a failure only leaves them out.
  const [sentenceOfTheDay, setSentenceOfTheDay] = useState<DailySentence | null>(null);
  const [lyricOfTheDay, setLyricOfTheDay] = useState<DailyLyric | null>(null);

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

      {kanjiOfTheDay ? (
        <FadeIn delay={FADE_STEP * 2}>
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

      {sentenceOfTheDay || lyricOfTheDay ? (
        <FadeIn delay={FADE_STEP * 3}>
          <OfTheDay
            sentence={sentenceOfTheDay}
            lyric={lyricOfTheDay}
            onOpenWord={(id) => router.push({ pathname: '/words/[id]', params: { id: String(id) } }, { withAnchor: true })}
            onOpenLyric={(link) => router.push(link as Href)}
          />
        </FadeIn>
      ) : null}

      {troubleCount > 0 || showBackup ? (
        <FadeIn delay={FADE_STEP * 4}>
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
            {showBackup ? (
              // Amber icon and title carry it; the button is the row's action.
              <View style={styles.backup}>
                <CloudUpload color={colors.amber} size={IconSize.md} />
                <View style={styles.backupText}>
                  <Text style={[styles.backupTitle, { color: colors.amberText }]}>Backup</Text>
                  <Text style={[styles.backupDetail, { color: colors.textSecondary }]}>
                    {backupAgeText(lastBackupAt, new Date())}
                  </Text>
                </View>
                <FilledButton label="Back up" size="small" variant="outline" color={colors.amber} onPress={backUpNow} />
              </View>
            ) : null}
          </QuietRows>
        </FadeIn>
      ) : null}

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
