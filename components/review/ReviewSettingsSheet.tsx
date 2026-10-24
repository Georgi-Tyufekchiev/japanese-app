import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text } from 'react-native';

import { Card } from '@/components/Card';
import { SettingRow } from '@/components/SettingRow';
import { Stepper } from '@/components/Stepper';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  getFlashcardSettings,
  getWritingSettings,
  updateFlashcardSettings,
  updateUiSettings,
  updateWritingSettings,
} from '@/services/db';
import { RETENTION_RANGE } from '@/services/srs/fsrs';
import { useCanvasStore } from '@/store/canvasStore';
import { useDisplayStore } from '@/store/displayStore';
import {
  DAILY_NEW_LIMIT_MAX,
  FLASHCARD_NEW_MAX,
  type FlashcardSettings,
  type WritingSettings,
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
 * Review tab (gear) and the Settings tab open the same sheet.
 */
export function ReviewSettingsSheet({ visible, onClose, onChanged, onShowIntro }: ReviewSettingsSheetProps) {
  const { colors } = useTheme();
  const [writing, setWriting] = useState<WritingSettings | null>(null);
  const [cards, setCards] = useState<FlashcardSettings | null>(null);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    Promise.all([getWritingSettings(), getFlashcardSettings()])
      .then(([w, c]) => {
        if (!active) return;
        setWriting(w);
        setCards(c);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [visible]);

  const politeVerbs = useDisplayStore((s) => s.politeVerbs);
  const changePoliteVerbs = (on: boolean) => {
    useDisplayStore.getState().setPoliteVerbs(on);
    updateUiSettings({ politeVerbs: on }).catch(failed);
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
          note="How sure you want to be of writing a kanji when it comes up. Higher means more reviews."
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
          name="Desired retention"
          note="How sure you want to be of remembering a card when it comes up. Higher means more reviews."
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

      {onShowIntro ? (
        <Pressable onPress={onShowIntro} accessibilityRole="button" hitSlop={8}>
          <Text style={[styles.link, { color: colors.indigo }]}>How reviewing works</Text>
        </Pressable>
      ) : null}
    </ReviewSheet>
  );
}

const styles = StyleSheet.create({
  link: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    textAlign: 'center',
  },
});
