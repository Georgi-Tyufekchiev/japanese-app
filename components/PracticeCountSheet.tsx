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
  /** The most a round can hold now: quick picks and the number asked stay within it. */
  max?: number;
  onStart: (count: number) => void;
  onClose: () => void;
}

/**
 * "How many?" before a practice round: quick picks plus a stepper for any number up to PRACTICE_ROUND_MAX.
 * Starts on the learner's last pick (`practiceCount` in the ui settings) and saves the new one. The round starts
 * once the sheet has finished closing (`onDismiss`), never while it is open, so a caller may navigate from `onStart`.
 */
export function PracticeCountSheet({ visible, noun, max = PRACTICE_ROUND_MAX, onStart, onClose }: PracticeCountSheetProps) {
  const { colors } = useTheme();
  const [count, setCount] = useState(PRACTICE_ROUND);
  // Only a number picked here is remembered: the cap never overwrites the last pick.
  const picked = useRef(false);
  // The start asked for, made with the caller's `onStart` of that moment (its choice may be cleared as the sheet closes).
  const pending = useRef<(() => void) | null>(null);
  // The title keeps its noun while the sheet slides away.
  const [shownNoun, setShownNoun] = useState(noun);
  if (visible && noun !== shownNoun) setShownNoun(noun);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    picked.current = false;
    getUiSettings()
      .then((settings) => {
        if (active && !picked.current) setCount(settings.practiceCount);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [visible]);

  const limit = Math.max(1, Math.min(max, PRACTICE_ROUND_MAX));
  const shown = Math.min(count, limit);
  const pick = (n: number) => {
    picked.current = true;
    setCount(n);
  };

  const start = () => {
    if (picked.current) void updateUiSettings({ practiceCount: count }).catch(() => undefined);
    pending.current = () => onStart(shown);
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
          {QUICK_COUNTS.filter((n) => n <= limit).map((n) => {
            const selected = n === shown;
            return (
              <Pressable
                key={n}
                onPress={() => {
                  void Haptics.selectionAsync();
                  pick(n);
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
          <Stepper value={shown} min={1} max={limit} onChange={pick} label={`${shownNoun} to practise`} />
        </SettingRow>
        <FilledButton
          label={`Practise ${shown} ${shown === 1 ? shownNoun.replace(/s$/, '') : shownNoun}`}
          onPress={start}
        />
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
