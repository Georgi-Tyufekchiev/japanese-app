import { CircleHelp } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { SettingRow } from '@/components/SettingRow';

import { IconSize, Spacing, SWITCH_ON, TextStyles, Type } from '@/constants/theme';

import { UnderlineBar } from './LyricLine';
import { R } from './palette';
import { Sheet } from './Sheet';

interface ReelsSettingsSheetProps {
  sound: boolean;
  onSound: (on: boolean) => void;
  furigana: boolean;
  onFurigana: (on: boolean) => void;
  questions: boolean;
  /** Left out where there are no questions to switch. */
  onQuestions?: (on: boolean) => void;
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
    <SettingRow name={label} divider>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: SWITCH_ON, false: R.border }} accessibilityLabel={label} />
    </SettingRow>
  );
}

/** Sound, Furigana, Questions (this session only), the song's Timing, and what the underlines mean. */
export function ReelsSettingsSheet({ sound, onSound, furigana, onFurigana, questions, onQuestions, timing, onTiming, onClose, bottomInset, reduceMotion }: ReelsSettingsSheetProps) {
  const [legend, setLegend] = useState(false);
  return (
    <Sheet title="Settings" onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion}>
      <SwitchRow label="Sound" value={sound} onChange={onSound} />
      <SwitchRow label="Furigana" value={furigana} onChange={onFurigana} />
      {onQuestions ? <SwitchRow label="Questions" value={questions} onChange={onQuestions} /> : null}
      <ListRow title="Timing" value={timing} onPress={onTiming} accessibilityLabel={`Timing, ${timing}`} />
      <ListRow
        title="Underlines"
        trailing={<CircleHelp size={IconSize.md} color={R.textSecondary} />}
        chevron={false}
        expanded={legend}
        onPress={() => setLegend((on) => !on)}
        accessibilityLabel="About underlines"
        last
      />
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
    ...TextStyles.rowDetail,
    color: R.textSecondary,
  },
});
