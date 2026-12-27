import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { FilledButton } from '@/components/FilledButton';
import { FilterChip } from '@/components/FilterSheet';
import { InfoButton } from '@/components/InfoButton';
import { SectionTitle } from '@/components/SectionTitle';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  getDrillSettings,
  getPracticeSessionPools,
  practiceReadyOf,
  practiceSessionSize,
  updateDrillSettings,
  type PracticePools,
} from '@/services/db';
import type { CustomList } from '@/types/kanji';
import {
  PRACTICE_COUNTS,
  PRACTICE_FORMAT_LABELS,
  PRACTICE_FORMATS,
  type PracticeFormat,
  type DrillSettings,
  type PracticeSource,
} from '@/types/review';

type SourceKind = PracticeSource['kind'];

const SOURCE_LABELS: Record<SourceKind, string> = { started: 'Started kanji', mine: 'My words', lists: 'Lists' };

const RULES = [
  'Practice never does due or new cards.',
  'A card counts once a day.',
  'A missed compound kanji goes back to Starting.',
];

const LAST_ON = 'At least one stays on';

interface PracticeSheetProps {
  visible: boolean;
  /** The learner's lists that have words (the Lists source offers these). */
  lists: CustomList[];
  /** Start the session. Called once the sheet has finished closing, never while it is open. */
  onStart: () => void;
  onClose: () => void;
  /** The choices were saved (only when they changed): the Practice row's detail shows them. */
  onSaved: (settings: DrillSettings) => void;
}

/**
 * The one Practice sheet (docs/practice.md 2): where to practise from, how many, and which formats. The choices
 * are remembered in the `drills` setting; Start saves them, closes the sheet and starts the session from its
 * dismissal.
 */
export function PracticeSheet({ visible, lists, onStart, onClose, onSaved }: PracticeSheetProps) {
  const { colors } = useTheme();
  const [loaded, setLoaded] = useState(false);
  const [kind, setKind] = useState<SourceKind>('started');
  const [listIds, setListIds] = useState<number[]>([]);
  const [formats, setFormats] = useState<PracticeFormat[]>([...PRACTICE_FORMATS]);
  const [count, setCount] = useState(20);
  // What each format has, with the source it was read for.
  const [counted, setCounted] = useState<{ key: string; pools: PracticePools } | null>(null);
  const startPending = useRef(false);
  // The choices as they were read on opening: closing saves only when they changed.
  const opened = useRef<string | null>(null);

  // Each opening starts from nothing: the choices and counts are read again.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setLoaded(false);
      setCounted(null);
    }
  }

  // The sheet opens on the remembered choices.
  useEffect(() => {
    if (!visible) return;
    let active = true;
    getDrillSettings()
      .then((settings) => {
        if (!active) return;
        const usable = lists.filter((list) => settings.source.kind === 'lists' && settings.source.listIds.includes(list.id));
        setKind(settings.source.kind === 'lists' && usable.length === 0 ? 'mine' : settings.source.kind);
        setListIds(usable.map((list) => list.id));
        setFormats(settings.formats);
        setCount(settings.count);
        opened.current = JSON.stringify(settings);
        setLoaded(true);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
    // lists is read once per opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const source: PracticeSource = kind === 'lists' ? { kind, listIds } : { kind };
  const sourceKey = JSON.stringify(source);

  // What each format has for this source, on open and on each change of source (null while it is counted).
  useEffect(() => {
    if (!visible || !loaded) return;
    let active = true;
    getPracticeSessionPools(JSON.parse(sourceKey) as PracticeSource)
      .then((pools) => {
        if (active) setCounted({ key: sourceKey, pools });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [visible, loaded, sourceKey]);
  const pools = counted?.key === sourceKey ? counted.pools : null;
  const ready = pools ? practiceReadyOf(pools) : null;

  const choices = (): DrillSettings => ({ source, formats, count });
  const unchanged = () => opened.current === JSON.stringify(choices());

  const close = () => {
    if (loaded && !unchanged()) {
      updateDrillSettings(choices())
        .then(onSaved)
        .catch(() => undefined);
    }
    onClose();
  };

  const chooseSource = (next: SourceKind) => {
    setKind(next);
    // Lists starts with the first list on, so there is always at least one.
    if (next === 'lists' && listIds.length === 0 && lists.length > 0) setListIds([lists[0].id]);
  };

  const toggleList = (id: number) =>
    setListIds((current) =>
      current.includes(id) ? (current.length > 1 ? current.filter((x) => x !== id) : current) : [...current, id],
    );

  // The last chip that is on stays on.
  const toggleFormat = (format: PracticeFormat) =>
    setFormats((current) =>
      current.includes(format)
        ? current.length > 1
          ? current.filter((x) => x !== format)
          : current
        : PRACTICE_FORMATS.filter((x) => x === format || current.includes(x)),
    );

  // What the session would really hold; null when that depends on its shuffle, so no number is promised.
  const total = pools ? practiceSessionSize(pools, formats, count) : null;
  const empty = ready !== null && formats.every((format) => ready[format] === 0);

  const start = () => {
    (unchanged() ? Promise.resolve(null) : updateDrillSettings(choices()))
      .then((saved) => {
        if (saved) onSaved(saved);
        startPending.current = true;
        onClose();
      })
      .catch((e: unknown) => Alert.alert('Could not save choices', e instanceof Error ? e.message : String(e)));
  };

  return (
    <BottomSheet
      visible={visible}
      title="Practice"
      onClose={close}
      onDismiss={() => {
        if (!startPending.current) return;
        startPending.current = false;
        onStart();
      }}
      headerAction={<InfoButton title="Practice" accessibilityLabel="About practice" text={RULES} />}
    >
      {loaded ? (
        <>
          <ScrollView contentContainerStyle={styles.sections}>
            <View style={styles.section}>
              <SectionTitle>From</SectionTitle>
              <View style={styles.chips} accessibilityRole="radiogroup">
                {(['started', 'mine', 'lists'] as const)
                  .filter((option) => option !== 'lists' || lists.length > 0)
                  .map((option) => (
                    <FilterChip
                      key={option}
                      label={SOURCE_LABELS[option]}
                      selected={kind === option}
                      onPress={() => chooseSource(option)}
                    />
                  ))}
              </View>
              {kind === 'lists' ? (
                <View style={styles.chips}>
                  {lists.map((list) => (
                    <FilterChip
                      key={list.id}
                      label={list.name}
                      multi
                      selected={listIds.includes(list.id)}
                      accessibilityHint={listIds.length === 1 && listIds.includes(list.id) ? LAST_ON : undefined}
                      onPress={() => toggleList(list.id)}
                    />
                  ))}
                </View>
              ) : null}
            </View>

            <View style={styles.section}>
              <SectionTitle>How many</SectionTitle>
              <View style={styles.chips} accessibilityRole="radiogroup">
                {PRACTICE_COUNTS.map((n) => (
                  <FilterChip
                    key={n}
                    label={String(n)}
                    selected={count === n}
                    onPress={() => setCount(n)}
                  />
                ))}
              </View>
            </View>

            <View style={styles.section}>
              <SectionTitle>Formats</SectionTitle>
              <View style={styles.chips}>
                {PRACTICE_FORMATS.map((format) => {
                  const none = ready !== null && ready[format] === 0;
                  const label = PRACTICE_FORMAT_LABELS[format];
                  return (
                    <FilterChip
                      key={format}
                      label={label}
                      multi
                      selected={formats.includes(format)}
                      disabled={none}
                      accessibilityHint={formats.length === 1 && formats.includes(format) ? LAST_ON : undefined}
                      accessibilityLabel={none ? `${label}, none for this source` : label}
                      onPress={() => toggleFormat(format)}
                    />
                  );
                })}
              </View>
            </View>
          </ScrollView>
          {empty ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>Nothing to practise here yet.</Text>
          ) : null}
          <FilledButton
            label={total === null ? 'Start' : `Start · ${total}`}
            disabled={ready === null || empty}
            onPress={start}
            style={styles.start}
          />
        </>
      ) : (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.textSecondary} />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sections: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    gap: Spacing.lg,
  },
  section: {
    gap: Spacing.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  empty: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  start: {
    marginHorizontal: Spacing.md,
  },
  loading: {
    minHeight: 160,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
