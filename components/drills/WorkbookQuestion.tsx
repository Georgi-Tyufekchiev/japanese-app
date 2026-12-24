import { useRef, useState } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';

import { ActionBar } from '@/components/ActionBar';
import { FilledButton } from '@/components/FilledButton';
import { RubyNote } from '@/components/RubyNote';
import { PRESSED_OPACITY, Radius, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getPattern } from '@/utils/grammarPatterns';
import { chooseSlot, gradeExercise, OMIT, type Picks, type WorkbookItem } from '@/utils/grammarWorkbook';
import { stripRuby } from '@/utils/ruby';

import { ChoiceTile, Correction, JapaneseLine, TextLink, Turn, Verdict, type LinePart } from './drillPieces';
import type { QuestionProps } from './question';
import { WorkbookScene } from './WorkbookScene';

/**
 * A workbook question (docs/grammar-drill.md, Phone workbook): the instruction, the Japanese with its numbered gaps
 * straight on the page, the choices, and Check answer in the bar at the foot. Checked, the sentence is filled in
 * (the learner's right picks in green, the corrected gaps in indigo) over the verdict, the corrections and the reason.
 */
export function WorkbookQuestion({ item, header, meta, last, onAnswer, onNext, onOpenPattern }:
  QuestionProps<WorkbookItem> & { meta?: string; onOpenPattern: (id: string) => void }) {
  const { colors } = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  const submitted = useRef(false);
  const [active, setActive] = useState(0);
  const [picks, setPicks] = useState<Picks>(() => item.slots.map(() => null));
  const [example, setExample] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof gradeExercise> | null>(null);
  const tiles = item.skill === 'build';
  const multiple = picks.length > 1;
  const complete = !picks.includes(null);
  const choices = item.slots[active].choices;
  const pattern = getPattern(item.patternId);
  /** × is "no particle" in a particle gap and "false" in a reading, so each says which. */
  const meaning = (v: string) =>
    item.skill === 'reading' ? (v === '○' ? 'True' : v === OMIT ? 'False' : null)
      : item.skill === 'particles' && v === OMIT ? 'No particle' : null;
  // Two spaces between mark and word: the choice's accessible name as it has always been.
  const label = (v: string) => (meaning(v) ? `${v}  ${meaning(v)}` : stripRuby(v));

  /** An answer as written; the English of a × or ○ is set in body type beside the mark. */
  const written = (v: string, color: string) => (
    <View style={styles.written}>
      <RubyNote text={v} style={[styles.japanese, { color }]} />
      {meaning(v) && <Text style={[styles.body, { color }]}>{meaning(v)}</Text>}
    </View>
  );

  const choose = (value: string) => {
    if (submitted.current) return;
    const updated = chooseSlot(item, picks, active, value);
    setPicks(updated);
    const open = updated.indexOf(null);
    if (open !== -1) setActive(open);
  };
  const submit = () => {
    if (!complete || submitted.current) return;
    submitted.current = true;
    const grade = gradeExercise(item, picks);
    setResult(grade);
    onAnswer({ correct: grade.correct });
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const gap = (p: number) => {
    const selected = active === p;
    const pick = picks[p];
    return (
      <Pressable
        onPress={() => setActive(p)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`Blank ${p + 1}, ${pick ? label(pick) : 'empty'}`}
        style={({ pressed }) => [styles.slot, {
          opacity: pressed ? PRESSED_OPACITY : 1,
          backgroundColor: selected ? colors.indigoSoft : colors.surface,
          borderBottomColor: selected ? colors.indigo : colors.textSecondary,
        }]}
      >
        {pick ? (
          // A reading's lone gap holds the word with its mark; a particle's × stays as short as a particle.
          item.skill === 'reading' ? written(pick, colors.indigoText)
            : <RubyNote text={pick} style={[styles.japanese, { color: colors.indigoText }]} />
        ) : multiple ? (
          <Text style={[styles.meta, { color: colors.textSecondary }]}>{p + 1}</Text>
        ) : null}
      </Pressable>
    );
  };

  /** The checked sentence: each gap's answer in its place, the learner's own in green. */
  const solved = (p: number): LinePart => {
    const value = result!.solution[p];
    const color = result!.results[p] ? colors.sageText : colors.indigoText;
    if (item.skill === 'reading' && meaning(value)) return { node: written(value, color) };
    return { text: item.skill === 'particles' && value === OMIT ? '' : value, color };
  };

  const sentence = (
    <View style={styles.sentence}>
      {item.lines.map((parts, row) => (
        // Every other line is the reply; a lone true-or-false gap under a statement is nobody's turn.
        <Turn key={row} reply={row % 2 === 1 && !(item.skill === 'reading' && parts.every((p) => typeof p === 'number'))}>
          <JapaneseLine
            label={result ? stripRuby(result.lines[row]) : undefined}
            parts={parts.map((p) => (typeof p === 'string' ? { text: p } : result ? solved(p) : { node: gap(p) }))}
          />
        </Turn>
      ))}
    </View>
  );
  const context = (
    <>
      {item.passage && (
        <View style={[styles.passage, { borderBottomColor: colors.border }]}>
          <RubyNote text={item.passage} style={styles.japanese} />
        </View>
      )}
      {item.scene && <WorkbookScene scene={item.scene} />}
    </>
  );

  return (
    <View style={styles.column}>
      <View style={styles.header}>{header}</View>
      <ScrollView ref={scroll} alwaysBounceVertical={false} contentContainerStyle={styles.content}>
        <View style={styles.bar}>
          <Text style={[styles.meta, styles.flex, { color: colors.textSecondary }]}>{meta ?? `Lesson ${item.lesson}`}</Text>
          {!result && (
            <Pressable onPress={() => setExample(!example)} accessibilityRole="button" accessibilityState={{ expanded: example }}
              style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}>
              <Text style={[styles.meta, styles.strong, { color: colors.indigoText }]}>{example ? 'Hide example' : 'Show example'}</Text>
            </Pressable>
          )}
        </View>
        <RubyNote text={item.instruction} style={styles.instruction} />
        {example && !result && (
          <View style={[styles.example, { borderLeftColor: colors.amber }]}>
            <RubyNote text={item.example} style={styles.japanese} />
          </View>
        )}
        {!result && context}
        {item.cue && <RubyNote text={item.cue} style={[styles.japanese, { color: colors.textSecondary }]} />}
        {sentence}
        {result ? (
          <View style={styles.feedback}>
            <Verdict
              correct={result.correct}
              text={result.correct ? 'Correct' : multiple ? `${result.results.filter(Boolean).length} of ${picks.length} correct` : 'Check the answer'}
              speech={stripRuby(result.lines.filter((s) => !['○', OMIT].includes(s)).join(''))}
            />
            {result.results.map((ok, i) => ok ? null : (
              <Correction key={i} gap={multiple ? i + 1 : undefined}
                label={`${multiple ? `Gap ${i + 1}: ` : ''}${label(picks[i]!)}, answer ${label(result.solution[i])}`}
                from={written(picks[i]!, colors.vermilionText)}
                to={written(result.solution[i], colors.sageText)}
              />
            ))}
            {item.slots.map((slot, i) => slot.accepted.length > 1 ? (
              <View key={i} style={styles.also}>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>Also correct</Text>
                <RubyNote text={slot.accepted.filter((s) => s !== result.solution[i]).join('、')} style={styles.japanese} />
              </View>
            ) : null)}
            <RubyNote text={item.why} style={styles.body} />
            {pattern && (
              <TextLink label="Review the pattern" accessibilityLabel={`Review the pattern, ${stripRuby(pattern.title)}`}
                hint="Open grammar refresher" onPress={() => onOpenPattern(item.patternId)} />
            )}
            {context}
          </View>
        ) : (
          <View style={styles.answers}>
            {multiple && (
              <View style={styles.bar}>
                <Text style={[styles.meta, styles.flex, { color: colors.textSecondary }]}>Gap {active + 1} of {picks.length}</Text>
                <Pressable accessibilityRole="button" style={({ pressed }) => [styles.link, styles.reset, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                  onPress={() => { setPicks(picks.map(() => null)); setActive(0); }}>
                  <Text style={[styles.meta, styles.strong, { color: colors.indigoText }]}>Reset</Text>
                </Pressable>
              </View>
            )}
            {item.slots[active].accepted.length > 1 && (
              <Text style={[styles.meta, { color: colors.textSecondary }]}>More than one fits. Choose one.</Text>
            )}
            <View style={styles.bank}>
              {choices.map((v) => {
                const selected = picks[active] === v;
                const used = tiles && picks.includes(v);
                return (
                  <ChoiceTile key={v} label={label(v)} selected={selected} number={used ? picks.indexOf(v) + 1 : undefined}
                    hint={used ? 'Swap with active gap' : 'Fill active gap'} onPress={() => choose(v)}>
                    {written(v, selected ? colors.indigoText : colors.text)}
                  </ChoiceTile>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
      <ActionBar>
        <FilledButton label={result ? last ? 'Finish' : 'Next' : 'Check answer'}
          disabled={!complete} onPress={result ? onNext : submit} />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1 },
  flex: { flex: 1 },
  header: { paddingHorizontal: Spacing.md },
  content: { paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: Spacing.lg, gap: Spacing.md },
  bar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  link: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  reset: { alignItems: 'flex-end' },
  meta: { ...TextStyles.meta, fontVariant: ['tabular-nums'] },
  strong: { fontWeight: '600' },
  instruction: { ...TextStyles.title },
  example: { borderLeftWidth: 2, paddingLeft: Spacing.md },
  passage: { borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: Spacing.md },
  japanese: { ...TextStyles.jpRow, flexShrink: 1 },
  sentence: { gap: Spacing.ms },
  written: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flexShrink: 1 },
  slot: {
    minWidth: 68, minHeight: 44, maxWidth: '100%', paddingHorizontal: Spacing.sm, marginHorizontal: Spacing.xs,
    alignItems: 'center', justifyContent: 'flex-end', borderBottomWidth: 2, borderTopLeftRadius: Radius.sm, borderTopRightRadius: Radius.sm,
  },
  answers: { gap: Spacing.sm, paddingTop: Spacing.sm },
  bank: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  feedback: { gap: Spacing.ms, paddingTop: Spacing.sm },
  also: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', columnGap: Spacing.sm },
  body: { ...TextStyles.body, flexShrink: 1 },
});
