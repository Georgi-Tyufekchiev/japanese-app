import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronDown } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { DistributionBars } from '@/components/DistributionBars';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { TodayCard } from '@/components/TodayCard';
import { Fonts, Spacing } from '@/constants/theme';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useTheme } from '@/hooks/useTheme';
import {
  getCustomLists,
  getKanjiOfTheDay,
  getTodayPlan,
  getUiSettings,
  updateUiSettings,
  type TodayPlan,
} from '@/services/db';
import { JLPT_LEVELS, LEITNER_RULE, leitnerName, type CustomList, type KanjiSummary } from '@/types/kanji';
import { decodeWritingSource, encodeWritingSource, type WritingSource } from '@/types/review';

export default function DashboardScreen() {
  const { colors } = useTheme();
  const { stats, error } = useDashboardStats();
  const router = useRouter();
  const [plan, setPlan] = useState<TodayPlan | null>(null);
  const [kanjiOfTheDay, setKanjiOfTheDay] = useState<KanjiSummary | null>(null);
  const [dailySource, setDailySource] = useState<WritingSource>({ kind: 'all' });
  const [lists, setLists] = useState<CustomList[]>([]);
  const [pickingSource, setPickingSource] = useState(false);
  const [revision, setRevision] = useState(0);

  // Refresh after every session: counts, streak and the day may all have changed.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getTodayPlan(), getUiSettings(), getCustomLists()])
        .then(async ([today, ui, allLists]) => {
          // A deleted list falls back to all kanji.
          const saved = ui.kanjiOfTheDaySource;
          const source =
            saved.kind === 'list' && !allLists.some((l) => l.id === saved.listId) ? ({ kind: 'all' } as const) : saved;
          const kanji = await getKanjiOfTheDay(source);
          if (!active) return;
          setPlan(today);
          setDailySource(source);
          setLists(allLists);
          setKanjiOfTheDay(kanji);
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

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.hero, { color: colors.text }]}>漢字</Text>

      {plan ? <TodayCard plan={plan} /> : null}

      {kanjiOfTheDay ? (
        <Pressable
          onPress={() => router.push({ pathname: '/kanji/[literal]', params: { literal: kanjiOfTheDay.literal } })}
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
                  style={[styles.sourceChip, { borderColor: colors.border }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Kanji of the day from ${sourceLabel}. Change`}
                >
                  <Text style={[styles.sourceChipLabel, { color: colors.textSecondary }]} numberOfLines={1}>
                    {sourceLabel.replace(/^JLPT /, '').replace(/^List: /, '')}
                  </Text>
                  <ChevronDown color={colors.textSecondary} size={14} />
                </Pressable>
              }
            >
              <View style={styles.daily}>
                <Text style={[styles.dailyLiteral, { color: colors.text }]}>{kanjiOfTheDay.literal}</Text>
                <View style={styles.dailyText}>
                  <Text style={[styles.dailyMeaning, { color: colors.text }]} numberOfLines={2}>
                    {kanjiOfTheDay.meanings.slice(0, 3).join(', ')}
                  </Text>
                  <Text style={[styles.dailyReadings, { color: colors.textSecondary }]} numberOfLines={1}>
                    {[...kanjiOfTheDay.onyomi.slice(0, 2), ...kanjiOfTheDay.kunyomi.slice(0, 2)].join('、')}
                  </Text>
                  <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>
                    {[kanjiOfTheDay.jlpt ? `N${kanjiOfTheDay.jlpt}` : null, leitnerName(kanjiOfTheDay.leitnerBox)]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              </View>
            </Card>
          )}
        </Pressable>
      ) : null}

      <View style={styles.tiles}>
        <Card style={styles.tile}>
          <Text style={[styles.tileValue, { color: colors.text }]}>{stats.totalKanji.toLocaleString()}</Text>
          <Text style={[styles.tileLabel, { color: colors.textSecondary }]}>Total kanji</Text>
          <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>
            {stats.joyoCount.toLocaleString()} Jōyō · {stats.jinmeiyoCount.toLocaleString()} Jinmeiyō
          </Text>
        </Card>
        <Card style={styles.tile}>
          <Text style={[styles.tileValue, { color: colors.text }]}>{practised.toLocaleString()}</Text>
          <Text style={[styles.tileLabel, { color: colors.textSecondary }]}>Practised</Text>
          <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>{stats.writingDueCount} writing · {stats.flashcardDueCount} flashcards due</Text>
        </Card>
      </View>

      <Card title="JLPT levels">
        <DistributionBars
          items={stats.byJlpt.map(({ level, count }) => ({
            key: String(level),
            label: level ? `N${level}` : 'Other',
            count,
          }))}
        />
      </Card>

      <Card title="Writing progress">
        <DistributionBars
          labelWidth={76}
          items={[
            { key: 'new', label: 'New', count: stats.newCount },
            ...stats.byLeitnerBox.map(({ box, count }) => ({ key: String(box), label: leitnerName(box), count })),
          ]}
        />
        <Text style={[styles.tileDetail, { color: colors.textSecondary }]}>{LEITNER_RULE}</Text>
      </Card>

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
    gap: 2,
    maxWidth: 140,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  sourceChipLabel: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: 13,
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
  hero: {
    fontFamily: Fonts.kanji,
    fontSize: 44,
    marginVertical: Spacing.sm,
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
