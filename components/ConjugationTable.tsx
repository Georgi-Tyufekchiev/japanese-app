import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { splitForm, type ConjugatedForm } from '@/utils/conjugation';

interface ConjugationTableProps {
  forms: ConjugatedForm[];
  /** The dictionary word, to tell the unchanged stem from the ending. */
  base: { written: string; reading: string };
  /** Show the forms in kana (words usually written in kana, like わかる). */
  kana: boolean;
}

/**
 * A verb's or adjective's forms: the basic ones a beginner needs first, the rest behind "More forms".
 * Each form shows its kanji spelling with the reading underneath and can be spoken. The part that stays
 * like the dictionary word is plain and the ending is coloured (書 + かない, 静か + な); forms that break
 * their group's rule (行って, よくない) are amber and tagged.
 */
export function ConjugationTable({ forms, base, kana }: ConjugationTableProps) {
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
            <Text style={[styles.name, { color: colors.text }]}>
              {form.label}
              {form.irregular ? <Text style={[styles.irregular, { color: colors.amberText }]}>  irregular</Text> : null}
            </Text>
            <Text style={[styles.meaning, { color: colors.textSecondary }]}>{form.meaning}</Text>
          </View>
          <View style={styles.form}>
            <FormText
              form={kana ? form.reading : form.written}
              base={kana ? base.reading : base.written}
              accent={form.irregular ? colors.amberText : colors.indigoText}
            />
            {!kana && form.reading !== form.written ? (
              <Text style={[styles.reading, { color: colors.textSecondary }]}>{form.reading}</Text>
            ) : null}
          </View>
          <AudioButton text={form.reading} size={IconSize.md} label={`Pronounce ${form.label}: ${form.reading}`} />
        </View>
      ))}
      {more.length > 0 ? (
        <Pressable
          onPress={() => setExpanded((e) => !e)}
          accessibilityRole="button"
          hitSlop={8}
          style={({ pressed }) => [styles.toggle, { borderTopColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Text style={[styles.toggleLabel, { color: colors.indigoText }]}>
            {expanded ? 'Fewer forms' : `More forms (${more.length}) · for later`}
          </Text>
          {expanded ? (
            <ChevronUp color={colors.indigoText} size={IconSize.sm} />
          ) : (
            <ChevronDown color={colors.indigoText} size={IconSize.sm} />
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

/** 書 + かない: the unchanged part plain, the ending in the accent colour. */
export function FormText({ form, base, accent }: { form: string; base: string; accent: string }) {
  const { colors } = useTheme();
  const { stem, ending } = splitForm(base, form);
  return (
    <Text style={[styles.written, { color: colors.text }]} selectable>
      {stem}
      <Text style={{ color: accent }}>{ending}</Text>
    </Text>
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
    fontSize: Type.md,
    fontWeight: '600',
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  irregular: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  form: {
    alignItems: 'flex-end',
    maxWidth: '55%',
  },
  written: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingTop: Spacing.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  toggleLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
});
