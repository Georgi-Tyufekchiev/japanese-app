import { ChevronDown, ChevronUp, FileDown } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { FilterChip } from '@/components/FilterSheet';
import { InfoButton } from '@/components/InfoButton';
import { SettingRow } from '@/components/SettingRow';
import { Stepper } from '@/components/Stepper';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  FSRS_KINDS,
  getCalibration,
  getCustomLists,
  getFlashcardSettings,
  getFsrsParameters,
  getMeasuredRetention,
  getWritingSettings,
  MEASURED_RETENTION_MIN,
  pickAndLoadFsrsParameters,
  resetFsrsParameters,
  reviewsSinceOptimized,
  updateFlashcardSettings,
  updateUiSettings,
  updateWritingSettings,
  type FsrsKind,
  type OptimizedParameters,
  type RetentionKind,
} from '@/services/db';
import { calibrationVerdict, type Calibration } from '@/services/srs/calibration';
import { RETENTION_RANGE } from '@/services/srs/fsrs';
import { useCanvasStore } from '@/store/canvasStore';
import { useDisplayStore } from '@/store/displayStore';
import {
  DAILY_NEW_LIMIT_MAX,
  MAX_REVIEWS_PER_DAY_MAX,
  FLASHCARD_NEW_MAX,
  type FlashcardSettings,
  type PriorityLists,
  type WritingSettings,
  PRODUCTION_RETENTION_RANGE,
  PRODUCTION_SHARE_MAX,
} from '@/types/review';

import { ReviewSheet } from './ReviewSheet';

interface ReviewSettingsSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Once the sheet has closed, when a setting was saved while it was open (e.g. to reload what is due). */
  onChanged?: () => void;
  /** Shows the "How reviewing works" introduction (only where it lives, on the Review tab). */
  onShowIntro?: () => void;
}

/**
 * Daily pace and options for writing reviews and flashcards. Loads and saves its own settings, so the
 * Review tab (gear) and Settings (the gear on Today) open the same sheet.
 *
 * Everyday controls sit in three cards, one per review queue (Writing, Kanji, Words). The rest (retention,
 * backlog, English to Japanese pacing, FSRS parameters) is behind one "Advanced" row.
 */
const RETENTION_KINDS: readonly RetentionKind[] = ['writing', 'kanji', 'word', 'production'];

/** The priority lists after a tap on the list `name` (`names`: every list, in order). Every list on is `'all'`. */
function toggledList(current: PriorityLists, name: string, names: string[]): PriorityLists {
  const on = current === 'all' ? names : names.filter((n) => current.some((c) => c.toLowerCase() === n.toLowerCase()));
  const next = on.includes(name) ? on.filter((n) => n !== name) : [...on, name];
  return names.every((n) => next.includes(n)) ? 'all' : names.filter((n) => next.includes(n));
}

/** How the schedule's fit compares with what was measured, once enough reviews count; nothing while it fits. */
function fitText(calibration: Calibration | undefined): string {
  const verdict = calibration ? calibrationVerdict(calibration, MEASURED_RETENTION_MIN) : null;
  if (verdict === 'optimistic') return ' · less than expected';
  if (verdict === 'cautious') return ' · more than expected';
  return '';
}

/** "Measured 87% over 90 days" once enough reviews count, else nothing. */
function measuredText(measured: { counted: number; rate: number | null } | undefined, what = ''): string {
  if (!measured || measured.rate === null || measured.counted < MEASURED_RETENTION_MIN) return '';
  return `${what}${Math.round(measured.rate * 100)}%`;
}

export function ReviewSettingsSheet({ visible, onClose, onChanged, onShowIntro }: ReviewSettingsSheetProps) {
  const { colors } = useTheme();
  const [writing, setWriting] = useState<WritingSettings | null>(null);
  const [cards, setCards] = useState<FlashcardSettings | null>(null);
  // The learner's list names, for "Lists first".
  const [listNames, setListNames] = useState<string[]>([]);

  // Optimized FSRS parameters per kind, and reviews logged since (all reviews while on the defaults).
  const [fsrs, setFsrs] = useState<{ kind: FsrsKind; optimized: OptimizedParameters | null; since: number }[]>([]);
  const [loadingParameters, setLoadingParameters] = useState(false);
  // How well the schedule's predictions matched them (getCalibration), per kind.
  const [calibrated, setCalibrated] = useState<Partial<Record<RetentionKind, Calibration>>>({});
  // How often reviews were really remembered lately (getMeasuredRetention), per kind.
  const [measured, setMeasured] = useState<Partial<Record<RetentionKind, { counted: number; rate: number | null }>>>({});
  const [revision, setRevision] = useState(0);
  // The less-used settings sit behind one row, closed until opened.
  const [advancedOpen, setAdvancedOpen] = useState(false);
  // A setting was saved while the sheet is open: `onChanged` runs once when it closes, not per tap.
  const changed = useRef(false);
  const noteChanged = () => {
    changed.current = true;
  };
  useEffect(() => {
    if (visible || !changed.current) return;
    changed.current = false;
    onChanged?.();
  }, [visible, onChanged]);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    Promise.all([
      getWritingSettings(),
      getFlashcardSettings(),
      getFsrsParameters(),
      Promise.all(FSRS_KINDS.map((kind) => reviewsSinceOptimized(kind))),
      Promise.all(RETENTION_KINDS.map((kind) => getMeasuredRetention(kind))),
      Promise.all(RETENTION_KINDS.map((kind) => getCalibration(kind))),
      getCustomLists(),
    ])
      .then(([w, c, parameters, since, retention, calibrations, lists]) => {
        if (!active) return;
        setListNames(lists.map((list) => list.name));
        setCalibrated(Object.fromEntries(RETENTION_KINDS.map((kind, i) => [kind, calibrations[i]])));
        setMeasured(Object.fromEntries(RETENTION_KINDS.map((kind, i) => [kind, retention[i]])));
        setWriting(w);
        setCards(c);
        setFsrs(FSRS_KINDS.map((kind, i) => ({ kind, optimized: parameters[kind], since: since[i] })));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [visible, revision]);

  const loadParameters = () => {
    setLoadingParameters(true);
    pickAndLoadFsrsParameters()
      .then((loaded) => {
        if (!loaded) return;
        Alert.alert(
          'Parameters loaded',
          `Now used for ${loaded.map((kind) => FSRS_KIND_LABELS[kind].toLowerCase()).join(' and ')}.`,
        );
        setRevision((r) => r + 1);
        noteChanged();
      })
      .catch((e: unknown) => Alert.alert('Could not load parameters', e instanceof Error ? e.message : String(e)))
      .finally(() => setLoadingParameters(false));
  };

  const confirmDefaults = (kind: FsrsKind) =>
    Alert.alert(`Default parameters for ${FSRS_KIND_LABELS[kind].toLowerCase()}?`, 'Memories are recomputed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Use defaults',
        style: 'destructive',
        onPress: () => {
          resetFsrsParameters(kind)
            .then(() => {
              setRevision((r) => r + 1);
              noteChanged();
            })
            .catch(failed);
        },
      },
    ]);

  const politeVerbs = useDisplayStore((s) => s.politeVerbs);
  const changePoliteVerbs = (on: boolean) => {
    useDisplayStore.getState().setPoliteVerbs(on);
    updateUiSettings({ politeVerbs: on }).catch(failed);
  };
  const cardFrontReading = useDisplayStore((s) => s.cardFrontReading);
  const changeCardFrontReading = (on: boolean) => {
    useDisplayStore.getState().setCardFrontReading(on);
    updateUiSettings({ cardFrontReading: on }).catch(failed);
  };
  const listFurigana = useDisplayStore((s) => s.listFurigana);
  const changeListFurigana = (on: boolean) => {
    useDisplayStore.getState().setListFurigana(on);
    updateUiSettings({ listFurigana: on }).catch(failed);
  };
  const failed = (e: unknown) => Alert.alert('Could not save setting', e instanceof Error ? e.message : String(e));
  const changeWriting = (changes: Partial<WritingSettings>) => {
    if (changes.strokeFeedback !== undefined) useCanvasStore.getState().setStrokeFeedback(changes.strokeFeedback);
    updateWritingSettings(changes)
      .then((next) => {
        setWriting(next);
        noteChanged();
      })
      .catch(failed);
  };
  const changeCards = (changes: Partial<FlashcardSettings>) => {
    updateFlashcardSettings(changes)
      .then((next) => {
        setCards(next);
        noteChanged();
      })
      .catch(failed);
  };

  return (
    <ReviewSheet visible={visible} title="Review settings" onClose={onClose}>
      {cards && listNames.length > 0 ? (
        <Card
          title="Lists first"
          action={
            <InfoButton
              title="Lists first"
              text="Kanji and words of these lists come first in writing, Kanji and Words: due ones, then new ones, then Practice more. When they are done, the rest as usual."
            />
          }
        >
          <View style={styles.chips}>
            <FilterChip
              label="All lists"
              multi
              selected={cards.priorityLists === 'all'}
              onPress={() => changeCards({ priorityLists: cards.priorityLists === 'all' ? [] : 'all' })}
            />
            {listNames.map((name) => (
              <FilterChip
                key={name}
                label={name}
                multi
                selected={
                  cards.priorityLists === 'all' ||
                  cards.priorityLists.some((n) => n.toLowerCase() === name.toLowerCase())
                }
                onPress={() => changeCards({ priorityLists: toggledList(cards.priorityLists, name, listNames) })}
              />
            ))}
          </View>
        </Card>
      ) : null}

      <Card title="Writing">
        <SettingRow name="New kanji per day">
          <Stepper
            value={writing?.dailyNewLimit ?? null}
            min={0}
            max={DAILY_NEW_LIMIT_MAX}
            onChange={(dailyNewLimit) => changeWriting({ dailyNewLimit })}
            label="new kanji per day"
          />
        </SettingRow>
        <SettingRow
          name="Most reviews a day"
          info="Due kanji past this wait for the next day, the weakest first. No limit is the default."
        >
          <Stepper
            value={writing?.maxReviewsPerDay ?? null}
            min={0}
            max={MAX_REVIEWS_PER_DAY_MAX}
            step={10}
            format={(v) => (v === 0 ? 'No limit' : String(v))}
            onChange={(maxReviewsPerDay) => changeWriting({ maxReviewsPerDay })}
            label="most writing reviews a day"
          />
        </SettingRow>
        <SettingRow name="Stroke feedback" note="Marks backwards or out-of-order strokes after Reveal">
          <Switch
            value={writing?.strokeFeedback ?? true}
            onValueChange={(strokeFeedback) => changeWriting({ strokeFeedback })}
            disabled={!writing}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
        <SettingRow name="Auto-advance" note="Straight to the next kanji after grading">
          <Switch
            value={writing?.autoAdvance ?? false}
            onValueChange={(autoAdvance) => changeWriting({ autoAdvance })}
            disabled={!writing}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
      </Card>

      <Card title="Kanji">
        <SettingRow name="New cards per day">
          <Stepper
            value={cards?.newPerDay ?? null}
            min={0}
            max={FLASHCARD_NEW_MAX}
            onChange={(newPerDay) => changeCards({ newPerDay })}
            label="new kanji cards per day"
          />
        </SettingRow>
        {/* One cap covers both card queues, so it sits once, here under the first of the two. */}
        <SettingRow
          name="Most reviews a day"
          note="Kanji and Words together"
          info="Due cards past this wait for the next day, the weakest first. No limit is the default."
        >
          <Stepper
            value={cards?.maxReviewsPerDay ?? null}
            min={0}
            max={MAX_REVIEWS_PER_DAY_MAX}
            step={10}
            format={(v) => (v === 0 ? 'No limit' : String(v))}
            onChange={(maxReviewsPerDay) => changeCards({ maxReviewsPerDay })}
            label="most card reviews a day"
          />
        </SettingRow>
      </Card>

      <Card title="Words">
        <SettingRow
          name="New words per day"
          info="Words in My words: starred, put in a list or imported. They never take places from kanji cards."
        >
          <Stepper
            value={cards?.myWordsNewPerDay ?? null}
            min={0}
            max={FLASHCARD_NEW_MAX}
            onChange={(myWordsNewPerDay) => changeCards({ myWordsNewPerDay })}
            label="new words per day"
          />
        </SettingRow>
        <SettingRow name="Listening cards" note="Sometimes ask by ear">
          <Switch
            value={cards?.listeningCards ?? false}
            onValueChange={(listeningCards) => changeCards({ listeningCards })}
            disabled={!cards}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
        <SettingRow name="Reading on card fronts" note="Show readings from the start">
          <Switch value={cardFrontReading} onValueChange={changeCardFrontReading} trackColor={{ true: colors.indigo }} />
        </SettingRow>
        <SettingRow
          name="English to Japanese"
          note="Also asks the other way: meaning to Japanese"
          info="A word you read well (a week of memory) also gets a card asking the other way. It has its own memory, so a word you can read but not say comes back sooner."
        >
          <Switch
            value={cards?.productionCards ?? true}
            onValueChange={(productionCards) => changeCards({ productionCards })}
            disabled={!cards}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
        <SettingRow name="Verbs in the ます form" note="In reviews and flashcards">
          <Switch value={politeVerbs} onValueChange={changePoliteVerbs} trackColor={{ true: colors.indigo }} />
        </SettingRow>
        <SettingRow name="Furigana in list reviews" note="In a list's Meanings review">
          <Switch value={listFurigana} onValueChange={changeListFurigana} trackColor={{ true: colors.indigo }} />
        </SettingRow>
      </Card>

      <Pressable
        onPress={() => setAdvancedOpen(!advancedOpen)}
        accessibilityRole="button"
        accessibilityLabel="Advanced"
        accessibilityState={{ expanded: advancedOpen }}
        style={({ pressed }) => [styles.more, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
      >
        <Text style={[styles.moreLabel, { color: colors.textSecondary }]}>Advanced</Text>
        {advancedOpen ? (
          <ChevronUp color={colors.textSecondary} size={IconSize.sm} />
        ) : (
          <ChevronDown color={colors.textSecondary} size={IconSize.sm} />
        )}
      </Pressable>

      {advancedOpen ? (
        <>
          <Card title="Desired retention">
            <SettingRow
              name="Writing"
              note={
                measuredText(measured.writing)
                  ? `Remembered ${measuredText(measured.writing)} over 90 days${fitText(calibrated.writing)}`
                  : undefined
              }
              info="How sure you want to be of writing a kanji when it comes up. Higher means more reviews."
            >
              <Stepper
                value={writing ? Math.round(writing.retention * 100) : null}
                min={RETENTION_RANGE[0] * 100}
                max={RETENTION_RANGE[1] * 100}
                format={(v) => `${v}%`}
                onChange={(percent) => changeWriting({ retention: percent / 100 })}
                label="desired retention for writing"
              />
            </SettingRow>
            <SettingRow
              name="Kanji and Words"
              note={
                measuredText(measured.kanji) || measuredText(measured.word)
                  ? `Remembered over 90 days: ${[measuredText(measured.kanji, 'kanji cards '), measuredText(measured.word, 'word cards ')]
                      .filter(Boolean)
                      .join(', ')}${fitText(calibrated.word ?? calibrated.kanji)}`
                  : undefined
              }
              info="How sure you want to be of remembering a card when it comes up. Higher means more reviews."
            >
              <Stepper
                value={cards ? Math.round(cards.retention * 100) : null}
                min={RETENTION_RANGE[0] * 100}
                max={RETENTION_RANGE[1] * 100}
                format={(v) => `${v}%`}
                onChange={(percent) => changeCards({ retention: percent / 100 })}
                label="desired retention for cards"
              />
            </SettingRow>
            {cards?.productionCards ? (
              <SettingRow
                name="English to Japanese"
                note={
                  measuredText(measured.production)
                    ? `Remembered ${measuredText(measured.production)} over 90 days${fitText(calibrated.production)}`
                    : undefined
                }
                info="How sure you want to be of saying a word when it comes up. A lower target than the reading cards keeps these reviews few."
              >
                <Stepper
                  value={Math.round(cards.productionRetention * 100)}
                  min={PRODUCTION_RETENTION_RANGE[0] * 100}
                  max={PRODUCTION_RETENTION_RANGE[1] * 100}
                  format={(v) => `${v}%`}
                  onChange={(percent) => changeCards({ productionRetention: percent / 100 })}
                  label="English to Japanese target retention"
                />
              </SettingRow>
            ) : null}
          </Card>

          <Card title="Fewer new under a backlog">
            <SettingRow
              name="Writing"
              info="While many reviews are due, new kanji are halved, then stop, until the pile is down. Learn more new still works."
            >
              <Switch
                value={writing?.newWhenBacklog ?? true}
                onValueChange={(newWhenBacklog) => changeWriting({ newWhenBacklog })}
                disabled={!writing}
                trackColor={{ true: colors.indigo }}
                accessibilityLabel="Fewer new writing kanji under a backlog"
              />
            </SettingRow>
            <SettingRow
              name="Kanji and Words"
              info="While many cards are due, new cards are halved, then stop, until the pile is down. Learn more new still works."
            >
              <Switch
                value={cards?.newWhenBacklog ?? true}
                onValueChange={(newWhenBacklog) => changeCards({ newWhenBacklog })}
                disabled={!cards}
                trackColor={{ true: colors.indigo }}
                accessibilityLabel="Fewer new cards under a backlog"
              />
            </SettingRow>
          </Card>

          {cards?.productionCards ? (
            <Card title="English to Japanese">
              <SettingRow
                name="A day"
                note="Share of reading reviews per day"
                info="At most this share of the day's reading reviews, never fewer than 5. The rest wait for another day."
              >
                <Stepper
                  value={cards.productionShare}
                  min={0}
                  max={PRODUCTION_SHARE_MAX}
                  step={5}
                  format={(v) => (v === 0 ? 'No limit' : `${v}%`)}
                  onChange={(productionShare) => changeCards({ productionShare })}
                  label="share of English to Japanese reviews a day"
                />
              </SettingRow>
              <SettingRow
                name="Known needs English to Japanese"
                note="Counts as known once you can say it too"
                info="A word counts as known only when you can say it too (a few weeks of memory). Words you mark known stay known."
              >
                <Switch
                  value={cards.knownNeedsProduction}
                  onValueChange={(knownNeedsProduction) => changeCards({ knownNeedsProduction })}
                  trackColor={{ true: colors.indigo }}
                />
              </SettingRow>
            </Card>
          ) : null}

          <Card
            title="FSRS parameters"
            action={
              <InfoButton
                title="FSRS parameters"
                text="Optimize them on the PC from a backup once you have about 1,000 reviews of a kind, then every month or two. Until then the defaults work well. Steps: docs/fsrs-optimization.md."
              />
            }
          >
            {fsrs.map(({ kind, optimized, since }) => (
              <SettingRow
                key={kind}
                name={FSRS_KIND_LABELS[kind]}
                note={
                  optimized
                    ? `Optimized ${optimized.optimizedAt.slice(0, 10)} from ${optimized.reviews.toLocaleString()} reviews · ${since.toLocaleString()} new since`
                    : `FSRS defaults · ${since.toLocaleString()} reviews so far${since >= OPTIMIZE_AT ? ' · ready to optimize' : ''}`
                }
                onPress={optimized ? () => confirmDefaults(kind) : undefined}
                accessibilityLabel={optimized ? `${FSRS_KIND_LABELS[kind]}: optimized. Use defaults instead` : undefined}
              />
            ))}
            <FilledButton
              label={loadingParameters ? 'Loading…' : 'Load parameters file'}
              icon={FileDown}
              variant="outline"
              size="small"
              disabled={loadingParameters}
              onPress={loadParameters}
            />
          </Card>
        </>
      ) : null}

      {onShowIntro ? (
        <Pressable onPress={onShowIntro} accessibilityRole="button" hitSlop={8}>
          <Text style={[styles.link, { color: colors.indigoText }]}>How reviewing works</Text>
        </Pressable>
      ) : null}
    </ReviewSheet>
  );
}

/** Reviews of a kind after which optimizing is worth it. */
const OPTIMIZE_AT = 1000;

const FSRS_KIND_LABELS: Record<FsrsKind, string> = { writing: 'Writing reviews', flashcards: 'Flashcards' };

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
    paddingHorizontal: Spacing.xs,
  },
  moreLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    textAlign: 'center',
  },
});
