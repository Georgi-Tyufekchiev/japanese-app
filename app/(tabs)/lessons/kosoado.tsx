import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { BilingualRow } from '@/components/BilingualRow';
import { KosoadoDiagram } from '@/components/diagrams/KosoadoDiagram';
import { TextLink } from '@/components/drills/drillPieces';
import { headSegments } from '@/components/reference/headRuby';
import { ReferencePage } from '@/components/reference/ReferencePage';
import { RubyNote } from '@/components/RubyNote';
import { Section } from '@/components/Section';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { findWordsFor } from '@/services/db';
import type { Word } from '@/types/kanji';
import { diagramById } from '@/utils/grammarDiagrams';
import { KOSOADO, KOSOADO_COLUMNS, PRONOUNS, type KosoadoForm } from '@/utils/kosoado';
import { stripRuby } from '@/utils/ruby';
import { speakJapanese } from '@/utils/speech';

const ENTRIES = [
  ...KOSOADO.flatMap((row) => row.forms.map((form) => ({ text: form.text }))),
  ...PRONOUNS.map((p) => ({ text: p.text, reading: p.reading })),
];

const MAP = diagramById('kosoado');

/**
 * The こ・そ・あ・ど system as a map (the row of the last cell tapped, これ… at first) and a table, plus personal pronouns.
 * Tap a cell to hear it and see it below.
 */
export default function KosoadoScreen() {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const [words, setWords] = useState<Map<string, Word>>(new Map());
  const [selected, setSelected] = useState<{ row: number; column: number } | null>(null);

  useEffect(() => {
    let active = true;
    findWordsFor(ENTRIES)
      .then((found) => {
        if (active) setWords(found);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const openWord = (word: Word | undefined) => {
    if (word) router.push(routes.word(word.id));
  };

  const choose = (row: number, column: number, form: KosoadoForm) => {
    void Haptics.selectionAsync();
    void speakJapanese(form.text);
    setSelected({ row, column });
  };

  const current = selected ? { row: KOSOADO[selected.row], form: KOSOADO[selected.row].forms[selected.column] } : null;

  const sets = (
    <View style={styles.sets}>
      {MAP ? <KosoadoDiagram id={MAP.id} row={current?.row.label} /> : null}
      <Text style={[styles.intro, { color: colors.textSecondary }]}>
        Four sets of the same words: こ is near me, そ near you, あ far from both of us, ど asks which. Learn
        one row and the others follow.
      </Text>
      <View>
        <View style={styles.headerRow}>
          <View style={styles.labelCell} />
          {KOSOADO_COLUMNS.map((column) => (
            <View key={column.head} style={styles.cell}>
              <Text style={[styles.head, { color: colors.indigoText }]}>{column.head}</Text>
              <Text style={[styles.headMeaning, { color: colors.textSecondary }]}>{column.meaning}</Text>
            </View>
          ))}
        </View>
        {KOSOADO.map((row, r) => (
          <View key={row.label} style={[styles.row, { borderTopColor: colors.border }]}>
            <Text style={[styles.labelCell, styles.label, { color: colors.textSecondary }]}>{row.label}</Text>
            {row.forms.map((form, c) => {
              const active = selected?.row === r && selected.column === c;
              return (
                <Pressable
                  key={form.text}
                  onPress={() => choose(r, c, form)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${form.text}: ${stripRuby(form.meaning)}`}
                  style={({ pressed }) => [
                    styles.cell,
                    styles.formCell,
                    { backgroundColor: active ? colors.indigoSoft : 'transparent', opacity: pressed ? PRESSED_OPACITY : 1 },
                  ]}
                >
                  <Text style={[styles.form, { color: colors.text }, active && styles.formActive]}>{form.text}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      {current ? (
        <Section title={current.row.label}>
          <View style={styles.selected}>
            <Text style={[styles.selectedForm, { color: colors.text }]}>{current.form.text}</Text>
            <AudioButton text={current.form.text} size={IconSize.lg} box={44} />
          </View>
          <RubyNote text={current.form.meaning} style={[styles.selectedMeaning, { color: colors.text }]} />
          <RubyNote text={current.row.note} style={[styles.note, { color: colors.textSecondary }]} />
          {words.get(current.form.text) ? (
            <TextLink label="Open in the dictionary" onPress={() => openWord(words.get(current.form.text))} />
          ) : null}
        </Section>
      ) : null}
    </View>
  );

  const pronouns = (
    <View>
      {PRONOUNS.map((pronoun, index) => {
        const word = words.get(`${pronoun.text}|${pronoun.reading}`);
        return (
          <BilingualRow
            key={`${pronoun.text}${pronoun.reading}`}
            japanese={headSegments(pronoun.text, pronoun.reading)}
            english={pronoun.meaning}
            note={pronoun.note}
            onPress={word ? () => openWord(word) : undefined}
            accessory={<AudioButton text={pronoun.reading} size={IconSize.md} box={44} />}
            last={index === PRONOUNS.length - 1}
            accessibilityLabel={`${pronoun.text}, ${pronoun.reading}: ${stripRuby(pronoun.meaning)}. ${stripRuby(pronoun.note)}`}
          />
        );
      })}
    </View>
  );

  return (
    <ReferencePage
      parts={[
        { title: MAP?.title ?? 'こそあど', content: sets },
        { title: 'Pronouns', content: pronouns },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  sets: {
    gap: Spacing.lg,
  },
  intro: {
    ...TextStyles.body,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  labelCell: {
    width: 62,
  },
  label: {
    ...TextStyles.meta,
  },
  cell: {
    flex: 1,
    alignItems: 'center',
  },
  formCell: {
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: Radius.sm,
  },
  head: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    lineHeight: 32,
  },
  headMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    marginBottom: Spacing.xs,
  },
  form: {
    fontFamily: Fonts.kanji,
    fontSize: Type.body,
    lineHeight: 24,
  },
  formActive: {
    fontFamily: Fonts.kanjiBold,
  },
  selected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  selectedForm: {
    ...TextStyles.jpLead,
  },
  selectedMeaning: {
    ...TextStyles.body,
  },
  note: {
    ...TextStyles.rowDetail,
  },
});
