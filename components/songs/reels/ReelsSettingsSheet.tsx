import { ChevronRight, CircleHelp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Fonts, IconSize, Spacing, Type } from '@/constants/theme';

import { UnderlineBar } from './LyricLine';
import { R } from './palette';
import { SHARED } from './shared';
import { Sheet } from './Sheet';

interface ReelsSettingsSheetProps {
  sound: boolean;
  onSound: (on: boolean) => void;
  furigana: boolean;
  onFurigana: (on: boolean) => void;
  questions: boolean;
  onQuestions: (on: boolean) => void;
  /** The offset in use ("+1.5 s"). */
  timing: string;
  onTiming: () => void;
  onClose: () => void;
  bottomInset: number;
  reduceMotion: boolean;
}

const LEGEND = [
  ['new', 'New word', 'Solid amber: new word'],
  ['saved', 'Saved, still learning', 'Dotted sage: saved, still learning'],
  ['none', 'No line: known', 'No line: known'],
] as const;

function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (on: boolean) => void }) {
  return (
    <View style={SHARED.row}>
      <Text style={SHARED.rowLabel}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: R.sageFill, false: R.border }} accessibilityLabel={label} />
    </View>
  );
}

/** Sound, Furigana, Questions (this session only), the song's Timing, and what the underlines mean. */
export function ReelsSettingsSheet({ sound, onSound, furigana, onFurigana, questions, onQuestions, timing, onTiming, onClose, bottomInset, reduceMotion }: ReelsSettingsSheetProps) {
  const [legend, setLegend] = useState(false);
  return (
    <Sheet title="Settings" onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion}>
      <SwitchRow label="Sound" value={sound} onChange={onSound} />
      <SwitchRow label="Furigana" value={furigana} onChange={onFurigana} />
      <SwitchRow label="Questions" value={questions} onChange={onQuestions} />
      <Pressable onPress={onTiming} accessibilityRole="button" accessibilityLabel={`Timing, ${timing}`} style={({ pressed }) => [SHARED.row, pressed && SHARED.pressed]}>
        <Text style={SHARED.rowLabel}>Timing</Text>
        <View style={styles.value}>
          <Text style={styles.valueText}>{timing}</Text>
          <ChevronRight size={IconSize.md} color={R.textSecondary} />
        </View>
      </Pressable>
      <Pressable
        onPress={() => setLegend((on) => !on)}
        accessibilityRole="button"
        accessibilityLabel="About underlines"
        accessibilityState={{ expanded: legend }}
        style={({ pressed }) => [SHARED.row, pressed && SHARED.pressed]}
      >
        <Text style={SHARED.rowLabel}>Underlines</Text>
        <CircleHelp size={IconSize.md} color={R.textSecondary} />
      </Pressable>
      {legend ? (
        <View style={styles.legend}>
          {LEGEND.map(([kind, label, spoken]) => (
            <View key={kind} style={styles.legendRow} accessible accessibilityLabel={spoken}>
              <View style={styles.sample}>
                <UnderlineBar kind={kind} chars={2} fontSize={Type.md} />
              </View>
              <Text style={styles.legendLabel}>{label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  value: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  valueText: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  legend: {
    gap: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sample: {
    width: Spacing.xl,
  },
  legendLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    color: R.textSecondary,
  },
});
