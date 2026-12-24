import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { BilingualRow } from '@/components/BilingualRow';
import { FormText } from '@/components/ConjugationTable';
import { OptionSheet } from '@/components/OptionSheet';
import { ReferencePage } from '@/components/reference/ReferencePage';
import { RubyText } from '@/components/RubyText';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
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
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const [model, setModel] = useState(MODEL_VERBS[0].written);
  const [verbs, setVerbs] = useState<Word[]>([]);
  const [mine, setMine] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const openPattern = (id: string) => router.push(routes.pattern(id));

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

  const groups = (
    <View>
      {VERB_GROUPS.map((group, index) => (
        <BilingualRow
          key={group.title}
          japanese={group.verbs.map((verb) => MODEL_RUBY[verb.written] ?? verb.written).join('・')}
          english={group.title}
          last={index === VERB_GROUPS.length - 1}
          accessibilityLabel={`${group.title}: ${group.verbs.map((verb) => `${verb.written}, ${verb.meaning}`).join('; ')}`}
        />
      ))}
    </View>
  );

  const forms = (
    <View style={styles.forms}>
      <SegmentedControl
        segments={MODEL_VERBS.map((v) => ({ key: v.written, label: v.written }))}
        selected={model}
        onSelect={setModel}
        accessibilityLabel="Model verb"
      />
      <FormsTable key={modelVerb.written} verb={modelVerb} kana={false} onPattern={openPattern} />
    </View>
  );

  const parts = [
    { title: 'Groups', content: groups },
    { title: 'Forms', content: forms },
    ...(myVerb
      ? [
          {
            title: 'Your verb',
            action:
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
              ) : undefined,
            content: (
              <View style={styles.forms}>
                <View style={styles.mine}>
                  <RubyText segments={myVerb.furigana} fontSize={Type.xxl} />
                  <Text style={[styles.meaning, { color: colors.textSecondary }]}>{myVerb.meaning}</Text>
                </View>
                <FormsTable key={myVerb.id} verb={tableVerb(myVerb)} kana={usuallyKana(myVerb.senses)} onPattern={openPattern} />
              </View>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <ReferencePage parts={parts} />
      <OptionSheet
        visible={picking}
        title="Your verb"
        options={verbs.map((w) => ({ value: w.id, label: `${usuallyKana(w.senses) ? w.reading : `${w.word} ${w.reading}`} · ${w.meaning}` }))}
        selected={mine ?? -1}
        onSelect={setMine}
        onClose={() => setPicking(false)}
      />
    </>
  );
}

const tableVerb = (word: Word): TableVerb => ({ written: word.word, reading: word.reading, code: word.conjugation ?? '' });

/**
 * A verb's forms, one row per form: the form in Mincho with its changed ending coloured and heavier and its reading over
 * it, its name under it (the row opens its grammar point), and a button to hear it. A form that breaks the group's rule
 * is amber and says "irregular", as on the word page.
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
        const { patternId } = row;
        const body = (
          <>
            <View style={styles.formText}>
              <FormText
                form={kana ? form.reading : form.written}
                reading={kana ? undefined : form.reading}
                base={base}
                accent={form.irregular ? colors.amberText : colors.indigoText}
                lead
              />
              <Text style={[styles.use, { color: colors.textSecondary }]}>
                <Text style={[styles.name, { color: colors.text }]}>{row.name}</Text>
                {` · ${form.meaning}`}
                {form.irregular ? <Text style={[styles.name, { color: colors.amberText }]}> · irregular</Text> : null}
              </Text>
            </View>
          </>
        );
        return (
          <View key={row.key} style={[styles.row, index < VERB_FORM_ROWS.length - 1 && [styles.line, { borderBottomColor: colors.border }]]}>
            {patternId ? (
              <Pressable
                onPress={() => onPattern(patternId)}
                accessibilityRole="button"
                accessibilityLabel={`${row.name}: ${form.written}, ${form.meaning}${form.irregular ? ', irregular' : ''}, grammar point`}
                style={({ pressed }) => [styles.main, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              >
                {body}
                <ChevronRight color={colors.textSecondary} size={IconSize.sm} />
              </Pressable>
            ) : (
              <View style={[styles.main, styles.noLink]} accessible accessibilityLabel={`${row.name}: ${form.written}, ${form.meaning}`}>
                {body}
              </View>
            )}
            <AudioButton text={form.reading} size={IconSize.md} label={`Pronounce ${row.name}: ${form.reading}`} box={44} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  forms: {
    gap: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  line: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 72,
    paddingVertical: Spacing.ms,
  },
  // Where a chevron would be, so every form's button stands in one column.
  noLink: {
    paddingRight: IconSize.sm + Spacing.sm,
  },
  formText: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontWeight: '600',
  },
  use: {
    ...TextStyles.rowDetail,
  },
  mine: {
    gap: 2,
    alignItems: 'flex-start',
  },
  meaning: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  change: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
});
