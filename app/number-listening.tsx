import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Volume2, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DrillSummary, type SummaryMiss } from '@/components/DrillSummary';
import { PracticeHeader } from '@/components/drills/PracticeHeader';
import { FilledButton } from '@/components/FilledButton';
import { FilterChip } from '@/components/FilterSheet';
import { SquishPressable } from '@/components/Motion';
import { NumberPad } from '@/components/NumberPad';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  answerFields,
  buildNumberRound,
  checkNumberAnswer,
  NUMBER_LISTENING_KINDS,
  NUMBER_SIZES,
  NUMBER_SLOWER,
  spokenChunks,
  type AnswerField,
  type ChoiceGroup,
  type DigitField,
  type NumberAnswer,
  type NumberCheck,
  type NumberItem,
  type NumberListeningKind,
  type NumberSize,
} from '@/utils/numberListening';
import { deleteDigit, expectedAnswer, focusField, typeDigit, type PadState } from '@/utils/numberPadInput';
import { speakJapaneseParts, stopSpeaking } from '@/utils/speech';

type Kind = NumberListeningKind | 'mix';
type Phase = 'pick' | 'asking' | 'done';

const COUNT = 10;
/** Session screens keep to a phone-like column on an iPad. */
const MAX_WIDTH = 520;

/** A fresh seed per round, made here at the edge: the round itself is pure. */
const newSeed = () => Math.floor(Math.random() * 0x7fffffff);

const isKind = (value: string | undefined): value is Kind => NUMBER_LISTENING_KINDS.some((k) => k.key === value);

const FIELD_NAMES: Record<string, string> = {
  value: 'Number',
  year: 'Year',
  month: 'Month',
  day: 'Day',
  hour: 'Hour',
  minute: 'Minutes',
};

/** What each kind sounds like, written: the picker shows it instead of explaining. */
const SAMPLES: Record<Kind, string> = {
  numbers: '365',
  prices: '1,480円',
  time: '午後4時半',
  dates: '12月7日',
  counters: '3本',
  durations: '2週間',
  mix: '365 · 3本',
};

const isDigits = (field: AnswerField): field is DigitField => field.type === 'digits';

/** Says an item part by part, so the hour doesn't run into the minutes. */
const say = (spoken: string, slower = false) =>
  void speakJapaneseParts(spokenChunks(spoken), { slower: slower ? NUMBER_SLOWER : 1 });

/** The answer fields in runs: neighbouring digit fields share a line, a choice group has its own. */
function layout(fields: readonly AnswerField[]): (DigitField[] | ChoiceGroup)[] {
  const out: (DigitField[] | ChoiceGroup)[] = [];
  for (const field of fields) {
    const last = out[out.length - 1];
    if (field.type === 'choice') out.push(field);
    else if (Array.isArray(last)) last.push(field);
    else out.push([field]);
  }
  return out;
}

/**
 * Number listening (docs/number-listening.md 4.2), opened from Counters & numbers: pick a kind, then ten items spoken
 * once each, answered on an on-screen keypad. Nothing is saved: no practice log, no database.
 */
export default function NumberListeningScreen() {
  const { kind: kindParam } = useLocalSearchParams<{ kind?: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  /** Three kinds a row when the column is wide (iPad), else two. */
  const wide = Math.min(width - Spacing.md * 2, MAX_WIDTH) >= 460;

  const [phase, setPhase] = useState<Phase>('pick');
  const [kind, setKind] = useState<Kind>(isKind(kindParam) ? kindParam : 'numbers');
  const [size, setSize] = useState<NumberSize>('medium');
  const [items, setItems] = useState<NumberItem[]>([]);
  const [index, setIndex] = useState(0);
  const [pad, setPad] = useState<PadState>({ values: {}, focus: '' });
  const [picked, setPicked] = useState<NumberAnswer>({});
  const [check, setCheck] = useState<NumberCheck | null>(null);
  const [missed, setMissed] = useState<NumberItem[]>([]);

  const item = items[index] as NumberItem | undefined;
  const fields = useMemo(() => (item ? answerFields(item) : []), [item]);
  const digitFields = useMemo(() => fields.filter(isDigits), [fields]);
  const answer: NumberAnswer = { ...pad.values, ...picked };

  const begin = () => {
    const round = buildNumberRound({ kind, size, seed: newSeed(), count: COUNT });
    setItems(round);
    setMissed([]);
    show(round[0], 0);
    setPhase('asking');
  };

  /** An item starts empty, focused on its first digit field. */
  const show = (next: NumberItem, at: number) => {
    setIndex(at);
    setPad({ values: {}, focus: answerFields(next).find(isDigits)?.key ?? '' });
    setPicked({});
    setCheck(null);
  };

  // Each item is spoken once as it appears.
  const spokenItem = phase === 'asking' ? item : undefined;
  useEffect(() => {
    if (spokenItem) say(spokenItem.spoken);
  }, [spokenItem]);
  // Closing mid-item drops the parts still waiting to be said.
  useEffect(() => () => void stopSpeaking(), []);

  const close = () => router.back();

  const complete = fields.every((f) =>
    f.type === 'choice' ? (picked[f.key] ?? '') !== '' : f.optional || (pad.values[f.key] ?? '') !== '',
  );

  const onCheck = () => {
    if (!item || check || !complete) return;
    const result = checkNumberAnswer(item, answer);
    setCheck(result);
    void Haptics.notificationAsync(
      result.correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
    );
    if (!result.correct) setMissed((list) => [...list, item]);
  };

  const onNext = () => {
    if (index + 1 >= items.length) setPhase('done');
    else show(items[index + 1], index + 1);
  };

  const column = [styles.column, { paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm }];

  if (phase === 'pick') {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={column}>
          <View style={styles.pickHeader}>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={({ pressed }) => [styles.close, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <X color={colors.textSecondary} size={IconSize.lg} />
            </Pressable>
            <Text style={[styles.pickTitle, { color: colors.text }]} accessibilityRole="header" maxFontSizeMultiplier={MaxScale.display}>
              Listen
            </Text>
          </View>
          <ScrollView contentContainerStyle={styles.pick}>
            <View style={styles.kinds} accessibilityRole="radiogroup" accessibilityLabel="Kind">
              {NUMBER_LISTENING_KINDS.map((k) => {
                const selected = kind === k.key;
                return (
                  <Pressable
                    key={k.key}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setKind(k.key);
                    }}
                    accessibilityRole="radio"
                    accessibilityLabel={k.label}
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [
                      styles.kind,
                      { flexBasis: wide ? '30%' : '45%' },
                      {
                        backgroundColor: selected ? colors.indigoSoft : colors.surface,
                        borderColor: selected ? colors.indigo : colors.border,
                        opacity: pressed ? PRESSED_OPACITY : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.kindSample, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
                      {SAMPLES[k.key]}
                    </Text>
                    <Text
                      style={[styles.kindLabel, { color: selected ? colors.indigoText : colors.textSecondary }]}
                      maxFontSizeMultiplier={MaxScale.label}
                    >
                      {k.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {kind === 'numbers' ? (
              <View style={styles.group}>
                <Text style={[SECTION_TITLE_STYLE, { color: colors.textSecondary }]} accessibilityRole="header">
                  Size
                </Text>
                <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Size">
                  {NUMBER_SIZES.map((s) => (
                    <FilterChip key={s.key} label={s.label} selected={size === s.key} onPress={() => setSize(s.key)} />
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>
          <FilledButton label={`Start · ${COUNT}`} color={colors.indigo} onPress={begin} />
        </View>
      </View>
    );
  }

  if (phase === 'done' || !item) {
    const misses: SummaryMiss[] = missed.map((m) => ({
      key: m.id,
      label: m.written,
      detail: m.spoken,
      onPress: () => say(m.spoken),
    }));
    return (
      <DrillSummary
        correct={items.length - missed.length}
        total={items.length}
        emptyText="Nothing to practise here yet."
        missed={misses}
        paddingTop={insets.top}
        paddingBottom={insets.bottom}
        accent={colors.indigo}
        onAgain={begin}
        onClose={close}
      />
    );
  }

  const kindLabel = NUMBER_LISTENING_KINDS.find((k) => k.key === item.kind)?.label ?? '';
  const right = expectedAnswer(item);
  const last = index + 1 >= items.length;

  const digitBox = (field: DigitField) => {
    const value = pad.values[field.key] ?? '';
    const name = item.kind === 'prices' && field.key === 'value' ? 'Price' : (FIELD_NAMES[field.key] ?? field.key);
    const focused = !check && pad.focus === field.key;
    const ok = check ? check.parts[field.key] : null;
    const wrong = ok === false;
    return (
      <View key={field.key} style={styles.fieldBlock}>
        <View style={styles.digitRow}>
          <Pressable
            onPress={() => !check && setPad((state) => focusField(digitFields, state, field.key))}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${value === '' ? 'empty' : value.split('').join(' ')}${
              field.suffix ? `, ${field.suffix}` : ''
            }${ok === null ? '' : wrong ? ', wrong' : ', right'}`}
            accessibilityState={{ selected: focused }}
            style={({ pressed }) => [
              styles.box,
              { minWidth: Math.min(160, Spacing.lg + Spacing.md * field.maxDigits) },
              {
                backgroundColor: ok === null ? (focused ? colors.indigoSoft : colors.surface) : wrong ? colors.vermilionSoft : colors.sageSoft,
                borderColor: ok === null ? (focused ? colors.indigo : colors.border) : wrong ? colors.vermilion : colors.sage,
                opacity: pressed ? PRESSED_OPACITY : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.boxText,
                { color: ok === null ? colors.text : wrong ? colors.vermilionText : colors.sageText },
              ]}
              maxFontSizeMultiplier={MaxScale.display}
            >
              {value}
            </Text>
          </Pressable>
          {field.suffix ? (
            <Text style={[styles.suffix, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.display}>
              {field.suffix}
            </Text>
          ) : null}
        </View>
        {wrong ? (
          <Text style={[styles.rightValue, { color: colors.sageText }]} maxFontSizeMultiplier={MaxScale.label}>
            {right[field.key] || '0'}
          </Text>
        ) : null}
      </View>
    );
  };

  const choiceGroup = (group: ChoiceGroup) => {
    const given = picked[group.key] ?? '';
    return (
      <View key={group.key} style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={FIELD_NAMES[group.key] ?? group.key}>
        {group.options.map((option) => {
          const chosen = given === option.key;
          if (!check) {
            return (
              <FilterChip
                key={option.key}
                label={option.label}
                selected={chosen}
                onPress={() => setPicked((p) => ({ ...p, [group.key]: option.key }))}
              />
            );
          }
          const isRight = right[group.key] === option.key;
          const wrongPick = chosen && !isRight;
          const tone = wrongPick ? 'vermilion' : isRight ? 'sage' : null;
          return (
            <View
              key={option.key}
              accessible
              accessibilityRole="text"
              accessibilityLabel={`${option.label}${wrongPick ? ', your answer, wrong' : isRight ? (chosen ? ', right' : ', the answer') : ''}`}
              style={[
                styles.resultChip,
                {
                  backgroundColor: tone ? colors[`${tone}Soft`] : colors.surface,
                  borderColor: tone ? colors[tone] : colors.border,
                },
              ]}
            >
              {isRight ? <Check color={colors.sageText} size={IconSize.sm} /> : null}
              <Text
                style={[styles.resultChipLabel, { color: tone ? colors[`${tone}Text`] : colors.textSecondary }]}
                maxFontSizeMultiplier={MaxScale.label}
              >
                {option.label}
              </Text>
            </View>
          );
        })}
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={column}>
        <PracticeHeader index={index} total={items.length} title={kindLabel} onClose={close} />
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {check ? (
              <Pressable
                onPress={() => say(item.spoken)}
                accessibilityRole="button"
                accessibilityLabel={`${item.written}, ${item.spoken}. Play`}
                accessibilityLiveRegion="polite"
                style={({ pressed }) => [styles.result, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              >
                <Text style={[styles.written, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
                  {item.written}
                </Text>
                <Text style={[styles.reading, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
                  {item.spoken}
                </Text>
                {!check.correct ? (
                  <Text style={[styles.missedTag, { color: colors.vermilionText }]} maxFontSizeMultiplier={MaxScale.label}>
                    Missed
                  </Text>
                ) : null}
              </Pressable>
            ) : (
              <>
                <SquishPressable
                  onPress={() => say(item.spoken)}
                  accessibilityRole="button"
                  accessibilityLabel="Play again"
                  style={[styles.play, { backgroundColor: colors.indigoSoft }]}
                >
                  <Volume2 color={colors.indigo} size={IconSize.lg} />
                </SquishPressable>
                <Pressable
                  onPress={() => say(item.spoken, true)}
                  accessibilityRole="button"
                  accessibilityLabel="Play slower"
                  style={({ pressed }) => [styles.slow, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                >
                  <Text style={[styles.slowLabel, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
                    Slower
                  </Text>
                </Pressable>
              </>
            )}
          </View>

          <View style={styles.answer}>
            {layout(fields).map((run, i) =>
              Array.isArray(run) ? (
                <View key={`digits${i}`} style={styles.digits}>
                  {run.map(digitBox)}
                </View>
              ) : (
                choiceGroup(run)
              ),
            )}
          </View>
        </ScrollView>

        <View style={styles.footer}>
          {check ? (
            <FilledButton label={last ? 'Done' : 'Next'} color={colors.indigo} onPress={onNext} chevron={!last} />
          ) : (
            <>
              <NumberPad
                onDigit={(d) => setPad((state) => typeDigit(digitFields, state, d))}
                onDelete={() => setPad((state) => deleteDigit(digitFields, state))}
              />
              <FilledButton label="Check" color={colors.indigo} disabled={!complete} onPress={onCheck} />
            </>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.md,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
  },
  pickHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  close: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
  },
  pickTitle: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    fontWeight: '600',
  },
  pick: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    gap: Spacing.lg,
  },
  kinds: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  kind: {
    flexGrow: 1,
    minHeight: 88,
    padding: Spacing.md,
    gap: Spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kindSample: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    lineHeight: 30,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  kindLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
    fontWeight: '600',
  },
  group: {
    gap: Spacing.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  body: {
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  prompt: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.lg,
    gap: Spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 160,
  },
  play: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slow: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slowLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  result: {
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
  },
  written: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
    lineHeight: 36,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
  missedTag: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  answer: {
    gap: Spacing.md,
  },
  digits: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  fieldBlock: {
    gap: Spacing.xs,
  },
  digitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  box: {
    minHeight: 52,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  boxText: {
    fontFamily: Fonts.latin,
    fontSize: Type.xl,
    lineHeight: 30,
    fontVariant: ['tabular-nums'],
  },
  suffix: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 25,
  },
  rightValue: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  resultChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 36,
    paddingHorizontal: Spacing.sm + Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  resultChipLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    fontWeight: '600',
  },
  footer: {
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
  },
});
