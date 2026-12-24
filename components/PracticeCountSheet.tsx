import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { FilledButton } from '@/components/FilledButton';
import { SettingRow } from '@/components/SettingRow';
import { Stepper } from '@/components/Stepper';
import { Fonts, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getUiSettings, updateUiSettings } from '@/services/db';
import { PRACTICE_ROUND, PRACTICE_ROUND_MAX } from '@/types/review';

const QUICK_COUNTS = [5, 10, 20, 30, 50] as const;

interface PracticeCountSheetProps {
  visible: boolean;
  /** What is being practised, e.g. "kanji" or "cards". */
  noun: string;
  onStart: (count: number) => void;
  onClose: () => void;
}

/**
 * "How many?" before a practice round: quick picks plus a stepper for any number up to PRACTICE_ROUND_MAX.
 * Starts on the learner's last pick (`practiceCount` in the ui settings) and saves the new one. The round starts
 * once the sheet has finished closing (`onDismiss`), never while it is open, so a caller may navigate from `onStart`.
 */
export function PracticeCountSheet({ visible, noun, onStart, onClose }: PracticeCountSheetProps) {
  const { colors } = useTheme();
  const [count, setCount] = useState(PRACTICE_ROUND);
  // The start asked for, made with the caller's `onStart` of that moment (its choice may be cleared as the sheet closes).
  const pending = useRef<(() => void) | null>(null);
  // The title keeps its noun while the sheet slides away.
  const [shownNoun, setShownNoun] = useState(noun);
  if (visible && noun !== shownNoun) setShownNoun(noun);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    getUiSettings()
      .then((settings) => {
        if (active) setCount(settings.practiceCount);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [visible]);

  const start = () => {
    void updateUiSettings({ practiceCount: count }).catch(() => undefined);
    pending.current = () => onStart(count);
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      title={`How many ${shownNoun}?`}
      onClose={onClose}
      onDismiss={() => {
        const begin = pending.current;
        pending.current = null;
        begin?.();
      }}
    >
      <View style={styles.content}>
        <View style={styles.chips}>
          {QUICK_COUNTS.map((n) => {
            const selected = n === count;
            return (
              <Pressable
                key={n}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setCount(n);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.chip,
                  { borderColor: colors.textSecondary },
                  selected && [styles.selected, { borderColor: colors.indigo, backgroundColor: colors.indigoSoft }],
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.chipLabel, { color: selected ? colors.indigoText : colors.text }]}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
        <SettingRow name="Or exactly">
          <Stepper value={count} min={1} max={PRACTICE_ROUND_MAX} onChange={setCount} label={`${shownNoun} to practise`} />
        </SettingRow>
        <FilledButton label={`Practise ${count} ${shownNoun}`} onPress={start} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
    gap: Spacing.md,
  },
  chips: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  chip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  selected: {
    borderWidth: 2,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  chipLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    fontWeight: '600',
  },
});
