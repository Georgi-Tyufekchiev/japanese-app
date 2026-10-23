import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { ConjugatedForm } from '@/utils/conjugation';

interface ConjugationTableProps {
  forms: ConjugatedForm[];
  /** Show the forms in kana (words usually written in kana, like わかる). */
  kana: boolean;
}

/**
 * A verb's or adjective's forms: the basic ones a beginner needs first, the rest behind "More forms".
 * Each form shows its kanji spelling with the reading underneath and can be spoken.
 */
export function ConjugationTable({ forms, kana }: ConjugationTableProps) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const basic = forms.filter((f) => f.basic);
  const more = forms.filter((f) => !f.basic);
  const shown = expanded ? forms : basic;

  return (
    <View>
      {shown.map((form, index) => (
        <View
          key={form.key}
          style={[styles.row, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}
        >
          <View style={styles.label}>
            <Text style={[styles.name, { color: colors.text }]}>{form.label}</Text>
            <Text style={[styles.meaning, { color: colors.textSecondary }]}>{form.meaning}</Text>
          </View>
          <View style={styles.form}>
            <Text style={[styles.written, { color: colors.text }]} selectable>
              {kana ? form.reading : form.written}
            </Text>
            {!kana && form.reading !== form.written ? (
              <Text style={[styles.reading, { color: colors.textSecondary }]}>{form.reading}</Text>
            ) : null}
          </View>
          <AudioButton text={form.reading} size={18} label={`Pronounce ${form.label}: ${form.reading}`} />
        </View>
      ))}
      {more.length > 0 ? (
        <Pressable
          onPress={() => setExpanded((e) => !e)}
          accessibilityRole="button"
          hitSlop={8}
          style={({ pressed }) => [styles.toggle, { borderTopColor: colors.border, opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={[styles.toggleLabel, { color: colors.indigo }]}>
            {expanded ? 'Fewer forms' : `More forms (${more.length}) · for later`}
          </Text>
          {expanded ? <ChevronUp color={colors.indigo} size={16} /> : <ChevronDown color={colors.indigo} size={16} />}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  label: {
    flex: 1,
  },
  name: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
  form: {
    alignItems: 'flex-end',
    maxWidth: '55%',
  },
  written: {
    fontFamily: Fonts.ui,
    fontSize: 18,
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: 11,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: Spacing.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  toggleLabel: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
});
