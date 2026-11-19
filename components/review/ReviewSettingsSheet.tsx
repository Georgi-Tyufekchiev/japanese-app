import { FileDown } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { SettingRow } from '@/components/SettingRow';
import { Stepper } from '@/components/Stepper';
import { Fonts, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  FSRS_KINDS,
  getCalibration,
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
  type WritingSettings,
  PRODUCTION_RETENTION_RANGE,
  PRODUCTION_SHARE_MAX,
} from '@/types/review';

import { ReviewSheet } from './ReviewSheet';

interface ReviewSettingsSheetProps {
  visible: boolean;
  onClose: () => void;
  /** After a setting was saved, e.g. to reload what is due. */
  onChanged?: () => void;
  /** Shows the "How reviewing works" introduction (only where it lives, on the Review tab). */
  onShowIntro?: () => void;
}

/**
 * Daily pace and options for writing reviews and flashcards. Loads and saves its own settings, so the
 * Review tab (gear) and Settings (the gear on Today) open the same sheet.
 */
const RETENTION_KINDS: readonly RetentionKind[] = ['writing', 'kanji', 'word', 'production'];

/** What the schedule's fit says to do about the target, once enough reviews count; nothing while it fits. */
function fitText(calibration: Calibration | undefined): string {
  const verdict = calibration ? calibrationVerdict(calibration, MEASURED_RETENTION_MIN) : null;
  if (verdict === 'optimistic') return ' You remember less than the schedule expects: a higher target would help.';
  if (verdict === 'cautious') return ' You remember more than the schedule expects: a lower target would save reviews.';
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

  // Optimized FSRS parameters per kind, and reviews logged since (all reviews while on the defaults).
  const [fsrs, setFsrs] = useState<{ kind: FsrsKind; optimized: OptimizedParameters | null; since: number }[]>([]);
  const [loadingParameters, setLoadingParameters] = useState(false);
  // How well the schedule's predictions matched them (getCalibration), per kind.
  const [calibrated, setCalibrated] = useState<Partial<Record<RetentionKind, Calibration>>>({});
  // How often reviews were really remembered lately (getMeasuredRetention), per kind.
  const [measured, setMeasured] = useState<Partial<Record<RetentionKind, { counted: number; rate: number | null }>>>({});
  const [revision, setRevision] = useState(0);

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
    ])
      .then(([w, c, parameters, since, retention, calibrations]) => {
        if (!active) return;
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
          `Now scheduling ${loaded.map((kind) => FSRS_KIND_LABELS[kind].toLowerCase()).join(' and ')} with your optimized parameters. Every memory was recomputed from its history; due dates stay.`,
        );
        setRevision((r) => r + 1);
        onChanged?.();
      })
      .catch((e: unknown) => Alert.alert('Could not load parameters', e instanceof Error ? e.message : String(e)))
      .finally(() => setLoadingParameters(false));
  };

  const confirmDefaults = (kind: FsrsKind) =>
    Alert.alert(`Default parameters for ${FSRS_KIND_LABELS[kind].toLowerCase()}?`, 'Memories are recomputed with FSRS’s defaults.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Use defaults',
        style: 'destructive',
        onPress: () => {
          resetFsrsParameters(kind)
            .then(() => {
              setRevision((r) => r + 1);
              onChanged?.();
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
        onChanged?.();
      })
      .catch(failed);
  };
  const changeCards = (changes: Partial<FlashcardSettings>) => {
    updateFlashcardSettings(changes)
      .then((next) => {
        setCards(next);
        onChanged?.();
      })
      .catch(failed);
  };

  return (
    <ReviewSheet visible={visible} title="Review settings" onClose={onClose}>
      <Card title="Writing review">
        <SettingRow name="New kanji per day" note="Never-practised kanji added to your reviews.">
          <Stepper
            value={writing?.dailyNewLimit ?? null}
            min={0}
            max={DAILY_NEW_LIMIT_MAX}
            onChange={(dailyNewLimit) => changeWriting({ dailyNewLimit })}
            label="new kanji per day"
          />
        </SettingRow>
        <SettingRow
          name="Desired retention"
          note={`How sure you want to be of writing a kanji when it comes up. Higher means more reviews.${
            measuredText(measured.writing) ? ` Remembered over the last 90 days: ${measuredText(measured.writing)}.${fitText(calibrated.writing)}` : ''
          }`}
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
        <SettingRow name="Most reviews a day" note="Due kanji past this wait for the next day, the weakest first. Off by default.">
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
        <SettingRow
          name="Fewer new under a backlog"
          note="While many reviews are due, new kanji are halved, then stop, until the pile is down. Learn more new still works."
        >
          <Switch
            value={writing?.newWhenBacklog ?? true}
            onValueChange={(newWhenBacklog) => changeWriting({ newWhenBacklog })}
            disabled={!writing}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
        <SettingRow name="Stroke feedback" note="After Reveal, point out strokes drawn backwards or out of order.">
          <Switch
            value={writing?.strokeFeedback ?? true}
            onValueChange={(strokeFeedback) => changeWriting({ strokeFeedback })}
            disabled={!writing}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
        <SettingRow name="Auto-advance" note="Go straight to the next kanji after Pass or Fail.">
          <Switch
            value={writing?.autoAdvance ?? false}
            onValueChange={(autoAdvance) => changeWriting({ autoAdvance })}
            disabled={!writing}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
      </Card>

      <Card title="Flashcards">
        <SettingRow name="New cards per day" note="Started kanji first, then their words.">
          <Stepper
            value={cards?.newPerDay ?? null}
            min={0}
            max={FLASHCARD_NEW_MAX}
            onChange={(newPerDay) => changeCards({ newPerDay })}
            label="new cards per day"
          />
        </SettingRow>
        <SettingRow
          name="New My words per day"
          note="Words you added (★ on a word page, a list, an import). A limit of their own, so they never take kanji cards' places."
        >
          <Stepper
            value={cards?.myWordsNewPerDay ?? null}
            min={0}
            max={FLASHCARD_NEW_MAX}
            onChange={(myWordsNewPerDay) => changeCards({ myWordsNewPerDay })}
            label="new My words per day"
          />
        </SettingRow>
        <SettingRow
          name="Most reviews a day"
          note="Both decks together. Due cards past this wait for the next day, the weakest first. Off by default."
        >
          <Stepper
            value={cards?.maxReviewsPerDay ?? null}
            min={0}
            max={MAX_REVIEWS_PER_DAY_MAX}
            step={10}
            format={(v) => (v === 0 ? 'No limit' : String(v))}
            onChange={(maxReviewsPerDay) => changeCards({ maxReviewsPerDay })}
            label="most flashcard reviews a day"
          />
        </SettingRow>
        <SettingRow
          name="Fewer new under a backlog"
          note="While many cards are due, new cards are halved, then stop, until the pile is down. Learn more new still works."
        >
          <Switch
            value={cards?.newWhenBacklog ?? true}
            onValueChange={(newWhenBacklog) => changeCards({ newWhenBacklog })}
            disabled={!cards}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
        <SettingRow
          name="Desired retention"
          note={`How sure you want to be of remembering a card when it comes up. Higher means more reviews.${
            measuredText(measured.kanji) || measuredText(measured.word)
              ? ` Remembered over the last 90 days: ${[measuredText(measured.kanji, 'kanji cards '), measuredText(measured.word, 'word cards ')]
                  .filter(Boolean)
                  .join(', ')}.${fitText(calibrated.word ?? calibrated.kanji)}`
              : ''
          }`}
        >
          <Stepper
            value={cards ? Math.round(cards.retention * 100) : null}
            min={RETENTION_RANGE[0] * 100}
            max={RETENTION_RANGE[1] * 100}
            format={(v) => `${v}%`}
            onChange={(percent) => changeCards({ retention: percent / 100 })}
            label="desired retention"
          />
        </SettingRow>
        <SettingRow name="Word cards" note="Also study common words made only of kanji you have started.">
          <Switch
            value={cards?.includeWords ?? true}
            onValueChange={(includeWords) => changeCards({ includeWords })}
            disabled={!cards}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
        <SettingRow
          name="Reading on card fronts"
          note="Show furigana over a word, or a kanji's readings, from the start. Otherwise tap ふりがな or 🔊 on the card when you need a hint."
        >
          <Switch value={cardFrontReading} onValueChange={changeCardFrontReading} trackColor={{ true: colors.indigo }} />
        </SettingRow>
        <SettingRow
          name="Listening cards"
          note="Word cards sometimes ask by ear: hear the word, recall what it means. Same card, same schedule."
        >
          <Switch
            value={cards?.listeningCards ?? false}
            onValueChange={(listeningCards) => changeCards({ listeningCards })}
            disabled={!cards}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
        <SettingRow
          name="English to Japanese"
          note="A word you read well (a week of memory) also gets a card asking the other way: see the meaning, say the Japanese. It has a memory of its own, so a word you can read but not say comes back sooner."
        >
          <Switch
            value={cards?.productionCards ?? true}
            onValueChange={(productionCards) => changeCards({ productionCards })}
            disabled={!cards}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
        {cards?.productionCards ? (
          <>
            <SettingRow
              name="English to Japanese target"
              note={`How sure you want to be of saying a word when it comes up. Lower than the reading cards' keeps these reviews few.${
                measuredText(measured.production) ? ` Remembered over the last 90 days: ${measuredText(measured.production)}.${fitText(calibrated.production)}` : ''
              }`}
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
            <SettingRow
              name="English to Japanese a day"
              note="At most this share of the day's reading reviews (never fewer than 5). The rest wait for another day."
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
              note="A word counts as known only when you can say it too (a few weeks of memory). Fewer words count as known at first. Words you mark known stay known."
            >
              <Switch
                value={cards.knownNeedsProduction}
                onValueChange={(knownNeedsProduction) => changeCards({ knownNeedsProduction })}
                trackColor={{ true: colors.indigo }}
              />
            </SettingRow>
          </>
        ) : null}
      </Card>

      <Card title="Words">
        <SettingRow
          name="Verbs in the ます form"
          note="Show verbs as 食べます in reviews and flashcards. Turn off once you know the dictionary form (食べる)."
        >
          <Switch
            value={politeVerbs}
            onValueChange={changePoliteVerbs}
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
        <SettingRow
          name="Furigana in list reviews"
          note="Readings over the words in a list's Meanings review. Also toggled with ふりがな during a review."
        >
          <Switch value={listFurigana} onValueChange={changeListFurigana} trackColor={{ true: colors.indigo }} />
        </SettingRow>
      </Card>

      <Card title="FSRS parameters">
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Optimize them on the PC from a backup once you have about 1,000 reviews of a kind, then every month or
          two (docs/fsrs-optimization.md). Until then FSRS’s defaults work well.
        </Text>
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
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    textAlign: 'center',
  },
});
