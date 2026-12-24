import { BookOpen, Check, ChevronRight, RotateCcw, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { FilledButton } from '@/components/FilledButton';
import { RubyNote } from '@/components/RubyNote';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getPattern } from '@/utils/grammarPatterns';
import { chooseSlot, gradeExercise, type Picks, type WorkbookItem } from '@/utils/grammarWorkbook';
import { stripRuby } from '@/utils/ruby';

import type { QuestionProps } from './question';
import { WorkbookScene } from './WorkbookScene';

function optionLabel(value: string) {
  return value === '○' ? '○  True' : value === '×' ? '×  False' : value;
}

export function WorkbookQuestion({ item, header, last, onAnswer, onNext, onOpenPattern }:
  QuestionProps<WorkbookItem> & { onOpenPattern: (id: string) => void }) {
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
  const label = (v: string) => item.skill === 'reading' ? optionLabel(v) : v;
  const verdict = result?.correct ? colors.sageText : colors.vermilionText;
  const TruthIcon = result?.correct ? Check : X;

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

  return (
    <View style={styles.column}>
      {header}
      <ScrollView ref={scroll} alwaysBounceVertical={false} contentContainerStyle={styles.content}>
        <View style={styles.bar}>
          <Text style={[styles.caption, styles.flex, { color: colors.textSecondary }]}>Lesson {item.lesson}</Text>
          {!result && (
            <Pressable onPress={() => setExample(!example)} accessibilityRole="button" accessibilityState={{ expanded: example }}
              style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}>
              <BookOpen size={IconSize.sm} color={colors.indigoText} />
              <Text style={[styles.caption, { color: colors.indigoText }]}>{example ? 'Hide example' : 'Show example'}</Text>
            </Pressable>
          )}
        </View>
        <Text style={[styles.title, { color: colors.text }]}>{item.instruction}</Text>
        {example && !result && (
          <View style={[styles.aside, { backgroundColor: colors.amberSoft }]}>
            <RubyNote text={item.example} style={styles.japanese} />
          </View>
        )}
        {!result && item.passage && <RubyNote text={item.passage} style={styles.passage} />}
        {!result && item.scene && <WorkbookScene scene={item.scene} />}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {item.cue && <RubyNote text={item.cue} style={[styles.japanese, { color: colors.textSecondary }]} />}
          {result ? (
            <>
              <View style={styles.bar} accessibilityLiveRegion="polite">
                <TruthIcon color={verdict} size={IconSize.md} />
                <Text style={[styles.title, styles.flex, { color: verdict }]}>
                  {result.correct ? 'Correct' : multiple ? `${result.results.filter(Boolean).length} of ${picks.length} correct` : 'Check the answer'}
                </Text>
                <AudioButton text={stripRuby(result.lines.filter((s) => !['○', '×'].includes(s)).join(''))}
                  label="Read the Japanese aloud" box={44} />
              </View>
              {result.lines.map((line, i) => <RubyNote key={i} text={label(line)} style={styles.solution} />)}
              {result.results.map((ok, i) => ok ? null : (
                <View key={i} style={styles.correction}>
                  <Text style={[styles.caption, { color: colors.textSecondary }]}>{multiple ? 'Gap ' + (i + 1) : 'You chose'}</Text>
                  <RubyNote text={label(picks[i]!)} style={[styles.japanese, { color: colors.vermilionText }]} />
                  <Text style={{ color: colors.textSecondary }}>→</Text>
                  <RubyNote text={label(result.solution[i])} style={[styles.japanese, { color: colors.sageText }]} />
                </View>
              ))}
            </>
          ) : item.lines.map((parts, row) => (
            <View key={row} style={styles.line}>
              {parts.map((p, i) => {
                if (typeof p === 'string') return <RubyNote key={i} text={p} style={styles.japanese} />;
                const selected = active === p;
                const pick = picks[p];
                return (
                  <Pressable key={i} onPress={() => setActive(p)} accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Blank ${p + 1}, ${pick ? stripRuby(label(pick)) : 'empty'}`}
                    style={({ pressed }) => [styles.slot, {
                      opacity: pressed ? PRESSED_OPACITY : 1,
                      backgroundColor: selected ? colors.indigoSoft : colors.background,
                      borderBottomColor: selected ? colors.indigo : colors.border,
                    }]}>
                    <RubyNote text={pick ? label(pick) : String(p + 1)}
                      style={[pick ? styles.japanese : styles.caption, { color: selected ? colors.indigoText : colors.textSecondary }]} />
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        {result ? (
          <>
            {item.slots.map((slot, i) => slot.accepted.length > 1 ? (
              <View key={i} style={styles.correction}>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>Also correct</Text>
                <RubyNote text={slot.accepted.filter((s) => s !== result.solution[i]).join('、')} style={styles.japanese} />
              </View>
            ) : null)}
            <RubyNote text={item.why} style={styles.body} />
            {pattern && (
              <Pressable accessibilityRole="button" accessibilityHint="Open grammar refresher" onPress={() => onOpenPattern(item.patternId)}
                style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}>
                <RubyNote text={pattern.title} style={[styles.body, { color: colors.indigoText }]} />
                <ChevronRight color={colors.indigoText} size={IconSize.sm} />
              </Pressable>
            )}
            {item.scene && <WorkbookScene scene={item.scene} />}
            {item.passage && <RubyNote text={item.passage} style={styles.passage} />}
          </>
        ) : (
          <>
            {multiple && (
              <View style={styles.bar}>
                <Text style={[styles.caption, styles.flex, { color: colors.textSecondary }]}>
                  {complete ? 'Tap a gap to change it' : `Gap ${active + 1} of ${picks.length}`}
                </Text>
                <Pressable accessibilityRole="button" style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                  onPress={() => { setPicks(picks.map(() => null)); setActive(0); }}>
                  <RotateCcw color={colors.indigoText} size={IconSize.sm} />
                  <Text style={[styles.caption, { color: colors.indigoText }]}>Reset</Text>
                </Pressable>
              </View>
            )}
            {item.slots[active].accepted.length > 1 && (
              <Text style={[styles.caption, { color: colors.textSecondary }]}>More than one fits. Choose one.</Text>
            )}
            <View style={styles.bank}>
              {choices.map((v) => {
                const selected = picks[active] === v;
                const used = tiles && picks.includes(v);
                return (
                  <Pressable key={v} accessibilityRole="button" accessibilityLabel={stripRuby(label(v))}
                    accessibilityState={{ selected }} accessibilityHint={used ? 'Swap with active gap' : 'Fill active gap'}
                    onPress={() => choose(v)}
                    style={({ pressed }) => [styles.choice, {
                      opacity: pressed ? PRESSED_OPACITY : 1,
                      borderColor: selected ? colors.indigo : colors.border,
                      backgroundColor: selected ? colors.indigoSoft : colors.surface,
                    }]}>
                    {used && <Text style={[styles.caption, { color: colors.textSecondary }]}>{picks.indexOf(v) + 1}</Text>}
                    <RubyNote text={label(v)} style={[styles.japanese, { color: selected ? colors.indigoText : colors.text }]} />
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
      <FilledButton label={result ? last ? 'Finish' : 'Next' : 'Check answer'}
        disabled={!complete} color={colors.amber} onPress={result ? onNext : submit} chevron={!!result} />
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, gap: Spacing.sm },
  flex: { flex: 1 },
  content: { gap: Spacing.sm, paddingBottom: Spacing.md },
  bar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  caption: { fontFamily: Fonts.latin, fontSize: Type.sm, fontVariant: ['tabular-nums'], fontWeight: '600' },
  title: { fontFamily: Fonts.uiBold, fontSize: Type.lg, lineHeight: 25 },
  body: { fontFamily: Fonts.latin, fontSize: Type.md, lineHeight: 23, flexShrink: 1 },
  aside: { padding: Spacing.md, borderRadius: Radius.md },
  card: { padding: Spacing.md, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, gap: Spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', rowGap: Spacing.xs },
  slot: { minWidth: 44, minHeight: 44, maxWidth: '100%', paddingHorizontal: Spacing.xs, alignItems: 'center', justifyContent: 'center', marginHorizontal: Spacing.xs, borderBottomWidth: 2 },
  bank: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  choice: { minHeight: 52, minWidth: 76, flexGrow: 1, maxWidth: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: Spacing.xs, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.sm },
  correction: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.xs },
  japanese: { fontFamily: Fonts.kanji, fontSize: Type.lg, lineHeight: 26, flexShrink: 1 },
  solution: { fontFamily: Fonts.kanji, fontSize: Type.xl, lineHeight: 31 },
  passage: { fontFamily: Fonts.kanji, fontSize: Type.lg, lineHeight: 29, paddingVertical: Spacing.sm },
});
