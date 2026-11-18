import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { FilledButton } from '@/components/FilledButton';
import { SettingRow } from '@/components/SettingRow';
import { Stepper } from '@/components/Stepper';
import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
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
 * Starts on the learner's last pick (`practiceCount` in the ui settings) and saves the new one.
 */
export function PracticeCountSheet({ visible, noun, onStart, onClose }: PracticeCountSheetProps) {
  const { colors } = useTheme();
  const [count, setCount] = useState(PRACTICE_ROUND);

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
    onClose();
    onStart(count);
  };

  return (
    <BottomSheet visible={visible} title={`How many ${noun}?`} onClose={onClose}>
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
                style={[
                  styles.chip,
                  { borderColor: selected ? colors.indigo : colors.border },
                  selected && { backgroundColor: colors.indigoSoft },
                ]}
              >
                <Text style={[styles.chipLabel, { color: selected ? colors.indigoText : colors.text }]}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
        <SettingRow name="Or exactly">
          <Stepper value={count} min={1} max={PRACTICE_ROUND_MAX} onChange={setCount} label={`${noun} to practise`} />
        </SettingRow>
        <FilledButton label={`Practise ${count} ${noun}`} onPress={start} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.lg,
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
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  chipLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    fontWeight: '600',
  },
});
