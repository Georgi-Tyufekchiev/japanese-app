import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { FormText } from '@/components/ConjugationTable';
import { OptionSheet } from '@/components/OptionSheet';
import { RubyText } from '@/components/RubyText';
import { Section } from '@/components/Section';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getLearnerVerbs } from '@/services/db/words';
import type { Word } from '@/types/kanji';
import { usuallyKana } from '@/utils/grammarNotes';
import { MODEL_VERBS, VERB_FORM_ROWS, VERB_GROUPS, verbFormCells, type TableVerb } from '@/utils/verbForms';

/** The model verbs with furigana, for the groups. */
const MODEL_RUBY: Record<string, string> = { 書く: '書[か]く', 食べる: '食[た]べる', する: 'する', 来る: '来[く]る' };

/**
 * Verb forms: the three groups with a model verb each, the main forms of one model verb at a time (built by
 * utils/conjugation.ts, each row opening its grammar point), and the same table for one of the learner's own verbs.
 */
export default function VerbFormsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [model, setModel] = useState(MODEL_VERBS[0].written);
  const [verbs, setVerbs] = useState<Word[]>([]);
  const [mine, setMine] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const openPattern = (id: string) => router.push({ pathname: '/lessons/grammar/[id]', params: { id } });

  useEffect(() => {
    let active = true;
    void getLearnerVerbs(50)
      .then((found) => {
        if (!active) return;
        const shown = found.filter((w) => w.conjugation !== null && verbFormCells(tableVerb(w)) !== null);
        setVerbs(shown);
        setMine(shown[0]?.id ?? null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const modelVerb = MODEL_VERBS.find((v) => v.written === model) ?? MODEL_VERBS[0];
  const myVerb = verbs.find((w) => w.id === mine);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Section title="Groups">
        {VERB_GROUPS.map((group, index) => (
          <View key={group.title} style={[styles.groupRow, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <Text style={[styles.groupName, { color: colors.text }]}>{group.title}</Text>
            <View style={styles.groupVerbs}>
              {group.verbs.map((verb) => (
                <RubyText key={verb.written} text={MODEL_RUBY[verb.written] ?? verb.written} fontSize={Type.lg} accessibilityLabel={`${verb.written}, ${verb.meaning}`} />
              ))}
            </View>
          </View>
        ))}
      </Section>

      <Section title="Forms">
        <SegmentedControl
          segments={MODEL_VERBS.map((v) => ({ key: v.written, label: v.written }))}
          selected={model}
          onSelect={setModel}
          accessibilityLabel="Model verb"
        />
        <FormsTable key={modelVerb.written} verb={modelVerb} kana={false} onPattern={openPattern} />
      </Section>

      {myVerb ? (
        <Section
          title="Your verb"
          action={
            verbs.length > 1 ? (
              <Pressable
                onPress={() => setPicking(true)}
                accessibilityRole="button"
                accessibilityLabel="Choose your verb"
                hitSlop={12}
                style={({ pressed }) => ({ opacity: pressed ? PRESSED_OPACITY : 1 })}
              >
                <Text style={[styles.change, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
                  Change
                </Text>
              </Pressable>
            ) : undefined
          }
        >
          <View style={styles.mine}>
            <RubyText segments={myVerb.furigana} fontSize={Type.xl} />
            <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={1}>
              {myVerb.meaning}
            </Text>
          </View>
          <FormsTable key={myVerb.id} verb={tableVerb(myVerb)} kana={usuallyKana(myVerb.senses)} onPattern={openPattern} />
        </Section>
      ) : null}

      <OptionSheet
        visible={picking}
        title="Your verb"
        options={verbs.map((w) => ({ value: w.id, label: `${usuallyKana(w.senses) ? w.reading : `${w.word} ${w.reading}`} · ${w.meaning}` }))}
        selected={mine ?? -1}
        onSelect={setMine}
        onClose={() => setPicking(false)}
      />
    </ScrollView>
  );
}

const tableVerb = (word: Word): TableVerb => ({ written: word.word, reading: word.reading, code: word.conjugation ?? '' });

/**
 * A verb's forms, one row per form: its name (opening its grammar point), the form with the changed ending coloured
 * and the reading under it, and a button to hear it. Forms that break the group's rule are amber, as on the word page.
 */
function FormsTable({ verb, kana, onPattern }: { verb: TableVerb; kana: boolean; onPattern: (id: string) => void }) {
  const { colors } = useTheme();
  const cells = verbFormCells(verb);
  if (!cells) return null;
  const base = kana ? verb.reading : verb.written;
  return (
    <View>
      {VERB_FORM_ROWS.map((row, index) => {
        const form = cells[index];
        const name = (
          <>
            <Text style={[styles.name, { color: row.patternId ? colors.indigoText : colors.text }]}>{row.name}</Text>
            <Text style={[styles.use, { color: colors.textSecondary }]}>{form.meaning}</Text>
          </>
        );
        return (
          <View key={row.key} style={[styles.row, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            {row.patternId ? (
              <Pressable
                onPress={() => onPattern(row.patternId!)}
                accessibilityRole="button"
                accessibilityLabel={`${row.name}, ${form.meaning}, grammar point`}
                style={({ pressed }) => [styles.head, styles.linkHead, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              >
                <View style={styles.headText}>{name}</View>
                <ChevronRight color={colors.indigoText} size={IconSize.sm} />
              </Pressable>
            ) : (
              <View style={styles.head}>{name}</View>
            )}
            <View style={styles.form}>
              <FormText form={kana ? form.reading : form.written} base={base} accent={form.irregular ? colors.amberText : colors.indigoText} />
              {!kana && form.reading !== form.written ? (
                <Text style={[styles.reading, { color: colors.textSecondary }]}>{form.reading}</Text>
              ) : null}
            </View>
            <AudioButton text={form.reading} size={IconSize.md} label={`Pronounce ${row.name}: ${form.reading}`} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    minHeight: 44,
    paddingVertical: Spacing.sm,
  },
  groupName: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  groupVerbs: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  head: {
    flex: 1,
  },
  linkHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
  },
  headText: {
    flexShrink: 1,
  },
  name: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
  },
  use: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  form: {
    alignItems: 'flex-end',
    maxWidth: '55%',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  mine: {
    gap: 2,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  change: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
});
