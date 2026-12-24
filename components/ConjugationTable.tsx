import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { headSegments } from '@/components/reference/headRuby';
import { Fonts, IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { splitForm, type ConjugatedForm } from '@/utils/conjugation';

/** Below this many points per unit of text size, and for forms longer than this, the form takes its own line. */
const NARROW = 360;
const LONG_FORM = 9;

interface ConjugationTableProps {
  forms: ConjugatedForm[];
  /** The dictionary word, to tell the unchanged stem from the ending. */
  base: { written: string; reading: string };
  /** Show the forms in kana (words usually written in kana, like わかる). */
  kana: boolean;
}

/**
 * A verb's or adjective's forms: the basic ones a beginner needs first, the rest behind "More forms".
 * Each form shows its kanji spelling with the reading over the kanji and can be spoken. The part that stays
 * like the dictionary word is plain and the ending is coloured (書 + かない, 静か + な); forms that break
 * their group's rule (行って, よくない) are amber and tagged.
 */
export function ConjugationTable({ forms, base, kana }: ConjugationTableProps) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const basic = forms.filter((f) => f.basic);
  const more = forms.filter((f) => !f.basic);
  const shown = expanded ? forms : basic;
  // Beside its label a form has half the line; on a narrow phone or at large text it goes under it, whole.
  const { width, fontScale } = useWindowDimensions();
  const stack = (form: ConjugatedForm) => width / fontScale < NARROW || form.written.length > LONG_FORM;

  return (
    <View>
      {shown.map((form, index) => (
        <View
          key={form.key}
          style={[styles.row, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}
        >
          <View style={stack(form) ? styles.stacked : styles.beside}>
            <View style={stack(form) ? undefined : styles.label}>
              <Text style={[styles.name, { color: colors.text }]}>
                {form.label}
                {form.irregular ? <Text style={[styles.irregular, { color: colors.amberText }]}>  irregular</Text> : null}
              </Text>
              <Text style={[styles.meaning, { color: colors.textSecondary }]}>{form.meaning}</Text>
            </View>
            <View style={stack(form) ? undefined : styles.form}>
              <FormText
                form={kana ? form.reading : form.written}
                reading={kana ? undefined : form.reading}
                base={kana ? base.reading : base.written}
                accent={form.irregular ? colors.amberText : colors.indigoText}
              />
            </View>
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

/**
 * 書 + かない: the unchanged part plain, the ending in the accent colour; `reading` (when it differs) goes over the
 * kanji alone. `lead` draws it large in Mincho, as a row's Japanese, its ending heavier so it is not told apart by
 * colour alone.
 */
export function FormText({
  form,
  reading,
  base,
  accent,
  lead = false,
}: {
  form: string;
  reading?: string;
  base: string;
  accent: string;
  lead?: boolean;
}) {
  const { colors } = useTheme();
  const { stem, ending } = splitForm(base, form);
  const text = [lead ? styles.lead : styles.written, { color: colors.text }];
  const tail = [{ color: accent }, lead && styles.leadEnding];
  if (!reading || reading === form) {
    return (
      <Text style={text} selectable>
        {stem}
        <Text style={tail}>{ending}</Text>
      </Text>
    );
  }
  const segments = headSegments(form, reading);
  // Where each segment starts in the form, to know which of its characters are the ending.
  const starts = segments.map((_, i) => segments.slice(0, i).reduce((length, s) => length + s.text.length, 0));
  return (
    <View style={styles.ruby} accessible accessibilityLabel={`${form}, ${reading}`}>
      {segments.map((segment, index) => {
        const plain = segment.text.slice(0, Math.max(0, stem.length - starts[index]));
        return (
          <View key={index} style={styles.unit}>
            <Text style={[styles.reading, { color: colors.textSecondary }]}>{segment.reading ?? ' '}</Text>
            <Text style={text} selectable>
              {plain}
              <Text style={tail}>{segment.text.slice(plain.length)}</Text>
            </Text>
          </View>
        );
      })}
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
  beside: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  stacked: {
    flex: 1,
    alignItems: 'flex-start',
    gap: Spacing.xs,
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
  ruby: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
  },
  unit: {
    alignItems: 'center',
  },
  lead: {
    ...TextStyles.jpRow,
  },
  leadEnding: {
    fontFamily: Fonts.kanjiBold,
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
