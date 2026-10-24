import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FilledButton } from '@/components/FilledButton';
import { Stepper } from '@/components/Stepper';
import { Fonts, Spacing } from '@/constants/theme';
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
  const insets = useSafeAreaInsets();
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
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + Spacing.md }]}>
        <Text style={[styles.title, { color: colors.textSecondary }]}>How many {noun}?</Text>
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
                <Text style={[styles.chipLabel, { color: selected ? colors.indigo : colors.text }]}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>Or exactly</Text>
          <Stepper value={count} min={1} max={PRACTICE_ROUND_MAX} onChange={setCount} label={`${noun} to practise`} />
        </View>
        <FilledButton label={`Practise ${count} ${noun}`} onPress={start} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },
  title: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  chips: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  chip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipLabel: {
    fontFamily: Fonts.latin,
    fontSize: 17,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLabel: {
    fontFamily: Fonts.latin,
    fontSize: 16,
  },
});
