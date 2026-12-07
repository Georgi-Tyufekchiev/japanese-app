import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { KosoadoDiagram } from '@/components/diagrams/KosoadoDiagram';
import { RubyNote } from '@/components/RubyNote';
import { Section } from '@/components/Section';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type, withAlpha } from '@/constants/theme';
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
    if (word) router.push({ pathname: '/lessons/word/[id]', params: { id: String(word.id) } });
  };

  const choose = (row: number, column: number, form: KosoadoForm) => {
    void Haptics.selectionAsync();
    void speakJapanese(form.text);
    setSelected({ row, column });
  };

  const current = selected ? { row: KOSOADO[selected.row], form: KOSOADO[selected.row].forms[selected.column] } : null;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      {MAP ? (
        <Section title={MAP.title}>
          <KosoadoDiagram id={MAP.id} row={current?.row.label} />
        </Section>
      ) : null}

      <Text style={[styles.intro, { color: colors.textSecondary }]}>
        Four sets of the same words: こ is near me, そ near you, あ far from both of us, ど asks which. Learn
        one row and the others follow.
      </Text>

      <Section>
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
                  accessibilityLabel={`${form.text}: ${stripRuby(form.meaning)}`}
                  style={({ pressed }) => [
                    styles.cell,
                    styles.formCell,
                    {
                      backgroundColor: active
                        ? withAlpha(colors.indigo, 0.15)
                        : pressed
                          ? colors.border
                          : 'transparent',
                    },
                  ]}
                >
                  <Text style={[styles.form, { color: colors.text }]}>{form.text}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </Section>

      {current ? (
        <Section title={current.row.label}>
          <View style={styles.selected}>
            <Text style={[styles.selectedForm, { color: colors.text }]}>{current.form.text}</Text>
            <AudioButton text={current.form.text} size={IconSize.lg} />
            <RubyNote text={current.form.meaning} style={[styles.selectedMeaning, { color: colors.text }]} />
          </View>
          <RubyNote text={current.row.note} style={[styles.note, { color: colors.textSecondary }]} />
          {words.get(current.form.text) ? (
            <Pressable onPress={() => openWord(words.get(current.form.text))} accessibilityRole="button" hitSlop={8} style={styles.linkRow}>
              <Text style={[styles.link, { color: colors.indigoText }]}>Open in the dictionary</Text>
              <ChevronRight color={colors.indigoText} size={IconSize.sm} />
            </Pressable>
          ) : null}
        </Section>
      ) : null}

      <Section title="Pronouns">
        {PRONOUNS.map((pronoun, index) => {
          const word = words.get(`${pronoun.text}|${pronoun.reading}`);
          return (
            <View
              key={`${pronoun.text}${pronoun.reading}`}
              style={[
                styles.pronoun,
                index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
              ]}
            >
            <Pressable
              onPress={() => openWord(word)}
              disabled={!word}
              accessibilityRole={word ? 'button' : 'text'}
              accessibilityLabel={`${pronoun.text}, ${pronoun.reading}: ${stripRuby(pronoun.meaning)}. ${stripRuby(pronoun.note)}`}
              style={({ pressed }) => [styles.pronounMain, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <View style={styles.pronounWord}>
                <Text style={[styles.pronounText, { color: colors.text }]}>{pronoun.text}</Text>
                {pronoun.reading !== pronoun.text ? (
                  <Text style={[styles.pronounReading, { color: colors.textSecondary }]}>{pronoun.reading}</Text>
                ) : null}
              </View>
              <View style={styles.pronounBody}>
                <RubyNote text={pronoun.meaning} style={[styles.pronounMeaning, { color: colors.text }]} />
                <RubyNote text={pronoun.note} style={[styles.note, { color: colors.textSecondary }]} />
              </View>
            </Pressable>
            <AudioButton text={pronoun.reading} size={IconSize.md} />
            </View>
          );
        })}
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  intro: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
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
    width: 66,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  cell: {
    flex: 1,
    alignItems: 'center',
  },
  formCell: {
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.sm,
  },
  head: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
  },
  headMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    marginBottom: Spacing.xs,
  },
  form: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  selected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  selectedForm: {
    fontFamily: Fonts.ui,
    fontSize: Type.xxl,
  },
  selectedMeaning: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  pronoun: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  pronounMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  pronounWord: {
    width: 72,
  },
  pronounText: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
  },
  pronounReading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  pronounBody: {
    flex: 1,
    gap: 2,
  },
  pronounMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
});
