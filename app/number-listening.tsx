import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Volume2, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionBar } from '@/components/ActionBar';
import { DrillSummary, type SummaryMiss } from '@/components/DrillSummary';
import { ModalHeader, Verdict } from '@/components/drills/drillPieces';
import { PracticeHeader } from '@/components/drills/PracticeHeader';
import { Instruction, useShortScreen } from '@/components/drills/practicePieces';
import { Replay } from '@/components/drills/Replay';
import { FilledButton } from '@/components/FilledButton';
import { FilterChip } from '@/components/FilterSheet';
import { NumberPad } from '@/components/NumberPad';
import { QuizChoices } from '@/components/QuizChoices';
import { SectionTitle } from '@/components/SectionTitle';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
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
  // On a short screen the keypad takes most of the room: no instruction, a smaller replay button and three rows of keys.
  const short = useShortScreen();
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
  // The item checked and the item left, so a second tap before the redraw does nothing.
  const checkedAt = useRef(-1);
  const leftAt = useRef(-1);

  const item = items[index] as NumberItem | undefined;
  const fields = useMemo(() => (item ? answerFields(item) : []), [item]);
  const digitFields = useMemo(() => fields.filter(isDigits), [fields]);
  const answer: NumberAnswer = { ...pad.values, ...picked };

  const begin = () => {
    const round = buildNumberRound({ kind, size, seed: newSeed(), count: COUNT });
    setItems(round);
    setMissed([]);
    checkedAt.current = -1;
    leftAt.current = -1;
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
    if (!item || check || !complete || checkedAt.current === index) return;
    checkedAt.current = index;
    const result = checkNumberAnswer(item, answer);
    setCheck(result);
    void Haptics.notificationAsync(
      result.correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
    );
    if (!result.correct) setMissed((list) => [...list, item]);
  };

  const onNext = () => {
    if (leftAt.current === index) return;
    leftAt.current = index;
    if (index + 1 >= items.length) setPhase('done');
    else show(items[index + 1], index + 1);
  };

  const column = [styles.column, { paddingTop: insets.top }];

  if (phase === 'pick') {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={column}>
          <ModalHeader title="Listen" onClose={close} />
          <ScrollView contentContainerStyle={styles.pick} alwaysBounceVertical={false}>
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
                        borderColor: selected ? colors.indigo : colors.textSecondary,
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
              <View>
                <SectionTitle>Size</SectionTitle>
                <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Size">
                  {NUMBER_SIZES.map((s) => (
                    <FilterChip key={s.key} label={s.label} selected={size === s.key} onPress={() => setSize(s.key)} />
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>
          <ActionBar>
            <FilledButton label={`Start · ${COUNT}`} onPress={begin} />
          </ActionBar>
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
    const Mark = wrong ? X : Check;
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
              // Narrower on a short screen, so a date's three fields keep to one line.
              {
                minWidth: short
                  ? Math.max(44, Spacing.sm + Spacing.md * field.maxDigits)
                  : Math.min(160, Spacing.lg + Spacing.md * field.maxDigits),
              },
              {
                backgroundColor: ok === null ? (focused ? colors.indigoSoft : colors.surface) : wrong ? colors.vermilionSoft : colors.sageSoft,
                borderColor: ok === null ? (focused ? colors.indigo : colors.textSecondary) : wrong ? colors.vermilion : colors.sage,
                borderWidth: focused || ok !== null ? 2 : 1,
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
          {ok === null ? null : <Mark color={wrong ? colors.vermilionText : colors.sageText} size={IconSize.sm} />}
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
      <View key={group.key} accessibilityRole="radiogroup" accessibilityLabel={FIELD_NAMES[group.key] ?? group.key}>
        <QuizChoices
          options={group.options}
          answerKey={right[group.key] ?? ''}
          chosenKey={check ? given : null}
          selectedKey={given}
          onChoose={(key) => setPicked((p) => ({ ...p, [group.key]: key }))}
          size="small"
        />
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={column}>
        <View style={styles.gutter}>
          <PracticeHeader index={index} total={items.length} title={kindLabel} onClose={close} />
        </View>
        <ScrollView contentContainerStyle={[styles.body, short && styles.bodyShort]} keyboardShouldPersistTaps="handled">
          {short ? null : <Instruction text="Type what you hear" />}
          <Replay onPlay={() => say(item.spoken)} onSlower={() => say(item.spoken, true)} small={short} />

          <View style={styles.answer}>
            {layout(fields).map((run, i) =>
              Array.isArray(run) ? (
                <View key={`digits${i}`} style={[styles.digits, short && styles.digitsShort]}>
                  {run.map(digitBox)}
                </View>
              ) : (
                choiceGroup(run)
              ),
            )}
          </View>
          {/* Under the fields, so they stay where they were typed into. */}
          {check ? (
            <View style={styles.result}>
              <Verdict
                correct={check.correct}
                text={check.correct ? 'Correct' : 'Check the answer'}
                speech={item.spoken}
                audio={
                  <Pressable
                    onPress={() => say(item.spoken)}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.written}, ${item.spoken}. Play`}
                    style={({ pressed }) => [styles.play, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                  >
                    <Volume2 color={colors.indigo} size={IconSize.md} />
                  </Pressable>
                }
              />
              <Text style={[styles.written, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
                {item.written}
              </Text>
              <Text style={[styles.reading, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
                {item.spoken}
              </Text>
            </View>
          ) : null}
        </ScrollView>

        {check ? null : (
          <View style={styles.gutter}>
            <NumberPad
              onDigit={(d) => setPad((state) => typeDigit(digitFields, state, d))}
              onDelete={() => setPad((state) => deleteDigit(digitFields, state))}
              short={short}
            />
          </View>
        )}
        <ActionBar>
          {check ? (
            <FilledButton label={last ? 'Finish' : 'Next'} onPress={onNext} />
          ) : (
            <FilledButton label="Check answer" disabled={!complete} onPress={onCheck} />
          )}
        </ActionBar>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
  },
  gutter: {
    paddingHorizontal: Spacing.md,
  },
  pick: {
    flexGrow: 1,
    padding: Spacing.md,
    gap: Spacing.lg,
  },
  kinds: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  kind: {
    flexGrow: 1,
    minHeight: 76,
    padding: Spacing.sm,
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  kindSample: {
    ...TextStyles.jpRow,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  kindLabel: {
    ...TextStyles.meta,
    fontWeight: '600',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  body: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.ms,
    paddingBottom: Spacing.md,
    gap: Spacing.md,
  },
  bodyShort: {
    paddingTop: Spacing.xs,
    paddingBottom: 0,
    gap: Spacing.sm,
  },
  result: {
    gap: Spacing.xs,
  },
  play: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  written: {
    ...TextStyles.jpLead,
    fontVariant: ['tabular-nums'],
  },
  reading: {
    ...TextStyles.jpRow,
    fontFamily: Fonts.ui,
  },
  answer: {
    gap: Spacing.md,
  },
  digits: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  digitsShort: {
    gap: Spacing.sm,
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
  },
  boxText: {
    fontFamily: Fonts.latin,
    fontSize: Type.xl,
    lineHeight: 30,
    fontVariant: ['tabular-nums'],
  },
  suffix: {
    ...TextStyles.jpRow,
    fontFamily: Fonts.ui,
  },
  rightValue: {
    ...TextStyles.rowDetail,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
