import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronDown, ChevronRight, Minus, Pencil, Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { DistributionBars } from '@/components/DistributionBars';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { Fonts, Spacing } from '@/constants/theme';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useTheme } from '@/hooks/useTheme';
import { getCustomLists, getWritingQueue, getWritingSettings, updateWritingSettings } from '@/services/db';
import { JLPT_LEVELS, LEITNER_RULE, leitnerName, type CustomList } from '@/types/kanji';
import {
  DAILY_NEW_LIMIT_MAX,
  decodeWritingSource,
  encodeWritingSource,
  type WritingQueue,
  type WritingSettings,
} from '@/types/review';

interface ReviewState {
  settings: WritingSettings;
  lists: CustomList[];
  queue: WritingQueue;
}

/** Writing review hub: choose what to study, see what is due, start a session, tune the daily pace. */
export default function ReviewScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { stats } = useDashboardStats();
  const [state, setState] = useState<ReviewState | null>(null);
  const [pickingSource, setPickingSource] = useState(false);
  // Bumped after a settings change so the queue preview reloads.
  const [revision, setRevision] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const [settings, lists] = await Promise.all([getWritingSettings(), getCustomLists()]);
        // A deleted list falls back to all kanji.
        const saved = settings.source;
        const source =
          saved.kind === 'list' && !lists.some((l) => l.id === saved.listId) ? ({ kind: 'all' } as const) : saved;
        const queue = await getWritingQueue(source, settings.dailyNewLimit);
        if (active) setState({ settings: { ...settings, source }, lists, queue });
      })().catch((e: unknown) => Alert.alert('Could not load reviews', e instanceof Error ? e.message : String(e)));
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- revision only triggers a reload
    }, [revision]),
  );

  const change = (changes: Partial<WritingSettings>) => {
    updateWritingSettings(changes)
      .then(() => setRevision((r) => r + 1))
      .catch((e: unknown) => Alert.alert('Could not save setting', e instanceof Error ? e.message : String(e)));
  };

  const sourceOptions: Option<string>[] = [
    { value: 'all', label: 'All kanji' },
    ...JLPT_LEVELS.map((level) => ({ value: `jlpt:${level}`, label: `JLPT N${level}` })),
    ...(state?.lists ?? []).map((list) => ({ value: `list:${list.id}`, label: `List: ${list.name}` })),
  ];
  const sourceKey = state ? encodeWritingSource(state.settings.source) : 'all';
  const sourceLabel = sourceOptions.find((o) => o.value === sourceKey)?.label ?? 'All kanji';
  const due = state?.queue.due.length ?? 0;
  const fresh = state?.queue.fresh.length ?? 0;
  const limit = state?.settings.dailyNewLimit ?? 0;
  const started = stats ? stats.totalKanji - stats.newCount : 0;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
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
          onPress={() => router.push({ pathname: '/session', params: { source: sourceKey } })}
          disabled={!state || due + fresh === 0}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.start,
            { backgroundColor: colors.indigo, opacity: !state || due + fresh === 0 ? 0.4 : pressed ? 0.8 : 1 },
          ]}
        >
          <Pencil color="#FFFFFF" size={18} />
          <Text style={styles.startLabel}>
            {due + fresh === 0 ? 'All done for today' : `Start · ${due + fresh} kanji`}
          </Text>
        </Pressable>
      </Card>

      <Card title="Word practice">
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          {started === 0
            ? 'Uses kanji you have started. Do a writing review first.'
            : `Uses the ${started} kanji you have started.`}
        </Text>
        <PracticeRow
          title="Compound words"
          detail="Write whole words, one kanji at a time. A miss sends that kanji back to Box 1."
          disabled={started === 0}
          onPress={() => router.push('/drills/compounds')}
        />
        <PracticeRow
          title="Fill the gap"
          detail="Find the kanji missing from a word or sentence, among lookalikes. Practice only."
          disabled={started === 0}
          onPress={() => router.push('/drills/cloze')}
        />
      </Card>

      <Card title="Session settings">
        <View style={styles.settingRow}>
          <View style={styles.settingText}>
            <Text style={[styles.settingName, { color: colors.text }]}>New kanji per day</Text>
            <Text style={[styles.note, { color: colors.textSecondary }]}>Never-practised kanji added to reviews.</Text>
          </View>
          <View style={[styles.stepper, { borderColor: colors.border }]}>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                change({ dailyNewLimit: Math.max(0, limit - 1) });
              }}
              disabled={!state || limit === 0}
              hitSlop={6}
              style={styles.stepperButton}
              accessibilityRole="button"
              accessibilityLabel="Fewer new kanji per day"
            >
              <Minus color={limit === 0 ? colors.border : colors.indigo} size={18} />
            </Pressable>
            <Text style={[styles.stepperValue, { color: colors.text }]}>{state ? limit : '–'}</Text>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                change({ dailyNewLimit: Math.min(DAILY_NEW_LIMIT_MAX, limit + 1) });
              }}
              disabled={!state || limit === DAILY_NEW_LIMIT_MAX}
              hitSlop={6}
              style={styles.stepperButton}
              accessibilityRole="button"
              accessibilityLabel="More new kanji per day"
            >
              <Plus color={limit === DAILY_NEW_LIMIT_MAX ? colors.border : colors.indigo} size={18} />
            </Pressable>
          </View>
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
        {stats ? (
          <DistributionBars
            labelWidth={76}
            items={[
              { key: 'new', label: 'New', count: stats.newCount },
              ...stats.byLeitnerBox.map(({ box, count }) => ({ key: String(box), label: leitnerName(box), count })),
            ]}
          />
        ) : null}
        <Text style={[styles.note, { color: colors.textSecondary }]}>{LEITNER_RULE}</Text>
      </Card>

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
    </ScrollView>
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
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stepperButton: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.sm,
  },
  stepperValue: {
    minWidth: 28,
    textAlign: 'center',
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
