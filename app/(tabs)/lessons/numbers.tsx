import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { ChevronRight, Headphones } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { FilterChip } from '@/components/FilterSheet';
import { InfoButton } from '@/components/InfoButton';
import { SquishPressable } from '@/components/Motion';
import { forPattern } from '@/components/referenceLoaders';
import { ReferenceItem } from '@/components/ReferenceItem';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { Section } from '@/components/Section';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { findWordsFor } from '@/services/db';
import type { Word } from '@/types/kanji';
import {
  counterTable,
  COUNTERS,
  DURATIONS,
  NUMBER_TOPICS,
  type Counter,
  type CountedThing,
  type NumberCell,
  type NumberTable,
  type NumberTopic,
} from '@/utils/numbers';
import { NUMBER_LISTENING_KINDS, type NumberListeningKind } from '@/utils/numberListening';
import { NUMBER_USES } from '@/utils/numberUsage';
import { parseRubyText, rubySpokenText, stripRuby } from '@/utils/ruby';
import { speakJapanese } from '@/utils/speech';

/** Column counts to try for each table, widest first: the first whose cells fit the width is used. */
const COLUMNS: Record<string, number[]> = {
  basic: [11, 6, 4, 3, 2],
  hundreds: [9, 3],
  man: [5, 3, 2],
  yen: [6, 4, 3, 2],
  hours: [6, 4, 3, 2],
  minutes: [7, 5, 4, 3, 2],
  months: [6, 4, 3, 2],
  days: [7, 5, 4, 3, 2],
  weekdays: [7, 4, 3, 2],
};
/** A counter's or a length of time's 1-10 (20, 100 and 何 in a row of their own). */
const COUNTER_COLUMNS = [5, 2];

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const ABOUT = [
  'Most readings are the number + the counter. The amber ones change their sound.',
  'Tap a reading to hear it.',
];

const CELL_PAD = Spacing.sm;
const GAP = Spacing.sm;
const ALSO_PREFIX = 'or ';

/** A wide glyph (kana, kanji) is about 1 em; digits, commas and Latin about 0.6. */
const textWidth = (text: string, size: number) =>
  [...text].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 0x2fff ? size : size * 0.6), 0);

/** The row after the main grid: a counter's 20 and 100, then the question word. */
const tail = (block: NumberTable): NumberCell[] => [...(block.extra ?? []), ...(block.howMany ? [block.howMany] : [])];

/** The widest cell a block needs at this text size. */
function cellNeed(block: NumberTable, scale: number): number {
  const cells = [...block.cells, ...tail(block)];
  const widest = Math.max(
    ...cells.map((cell) =>
      Math.max(
        textWidth(cell.label, Type.lg),
        textWidth(cell.reading, Type.sm),
        cell.also ? textWidth(ALSO_PREFIX + cell.also, Type.xs) : 0,
      ),
    ),
  );
  return widest * scale + CELL_PAD * 2;
}

/** The first column count whose cells fit the width; the last one tried if none do. */
function pickColumns(block: NumberTable, tries: number[], width: number, scale: number): number {
  const need = cellNeed(block, scale);
  return tries.find((n) => (width - GAP * (n - 1)) / n >= need) ?? tries[tries.length - 1];
}

const chunk = <T,>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));

type Choice = { kind: 'counter'; counter: Counter } | { kind: 'topic'; topic: NumberTopic } | { kind: 'usage' };

/** A counted thing's dictionary lookup: its spelling (or `entry`) and its reading, keyed `text|reading`. */
const lookupFor = (thing: CountedThing) => ({
  text: thing.entry ?? stripRuby(thing.ja),
  reading: rubySpokenText(parseRubyText(thing.ja)),
});
const lookupKey = (thing: CountedThing) => {
  const { text, reading } = lookupFor(thing);
  return `${text}|${reading}`;
};
const THINGS = COUNTERS.flatMap((c) => c.examples ?? []);

/** The chip for numbers in a sentence (where the counter goes, how long, how often…). */
const USAGE_KEY = 'usage';

/** The kind of number listening for each topic chip (keys of NUMBER_TOPICS). */
const LISTEN_KIND: Record<string, NumberListeningKind> = {
  numbers: 'numbers',
  prices: 'prices',
  time: 'time',
  dates: 'dates',
};

/** Chip keys: a counter, a length of time or a topic, kept apart (日 is a length of time, not a topic). */
const counterKey = (c: Counter) => `c:${c.symbol}`;
const durationKey = (c: Counter) => `d:${c.symbol}`;
const topicKey = (t: NumberTopic) => `t:${t.key}`;

/**
 * Counters, numbers, times and dates, one at a time: chips choose a counter, a length of time (時間 … 年) or Numbers,
 * Prices, Time, Dates, and its readings sit in a grid of equal cells; "In a sentence" lists the grammar points that
 * use numbers (where the counter goes, how long, how often), each opening like a Making questions row. Amber (and bold) marks a reading that breaks the plain pattern; a tap says it.
 */
export default function NumbersScreen() {
  const { colors } = useTheme();
  const window = useWindowDimensions();
  const scale = Math.min(window.fontScale, MaxScale.label);
  const [width, setWidth] = useState(window.width - Spacing.md * 2);
  const [chosen, setChosen] = useState<string>(counterKey(COUNTERS[0]));
  const [playing, setPlaying] = useState<string | null>(null);
  const router = useRouter();
  const [openUse, setOpenUse] = useState<string | null>(null);
  const [words, setWords] = useState<Map<string, Word>>(new Map());

  // The counted things' dictionary words, once: a pill opens its word page.
  useEffect(() => {
    let active = true;
    findWordsFor(THINGS.map(lookupFor))
      .then((found) => {
        if (active) setWords(found);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  /** Opens the word's page; a word the dictionary lacks is only said. */
  const openThing = (thing: CountedThing) => {
    const word = words.get(lookupKey(thing));
    if (word) router.push({ pathname: '/lessons/word/[id]', params: { id: String(word.id) } });
    else void speakJapanese(rubySpokenText(parseRubyText(thing.ja)));
  };

  const openPattern = (id: string) => router.push({ pathname: '/lessons/grammar/[id]', params: { id } });
  const openSentence = (text: string) => router.push({ pathname: '/lessons/breakdown', params: { text } });

  const counter = COUNTERS.find((c) => counterKey(c) === chosen) ?? DURATIONS.find((c) => durationKey(c) === chosen);
  const topic = NUMBER_TOPICS.find((t) => topicKey(t) === chosen);
  const choice: Choice = counter
    ? { kind: 'counter', counter }
    : chosen === USAGE_KEY
      ? { kind: 'usage' }
      : { kind: 'topic', topic: topic ?? NUMBER_TOPICS[0] };

  const say = (key: string, reading: string) => {
    void Haptics.selectionAsync();
    setPlaying(key);
    void speakJapanese(reading);
  };

  /** `reserveAlso`: some cell in this grid has a second reading, so every cell keeps that line and all are one height. */
  const cellView = (key: string, cell: NumberCell, reserveAlso: boolean) => {
    const id = `${key}:${cell.label}`;
    const active = playing === id;
    return (
      <Pressable
        key={id}
        onPress={() => say(id, cell.reading)}
        accessibilityRole="button"
        accessibilityLabel={[cell.label, cell.reading, cell.also ? `or ${cell.also}` : null, cell.special ? 'sound changes' : null]
          .filter(Boolean)
          .join(', ')}
        style={({ pressed }) => [
          styles.cell,
          {
            backgroundColor: colors.surface,
            borderColor: active ? colors.indigo : colors.border,
            opacity: pressed ? PRESSED_OPACITY : 1,
          },
        ]}
      >
        <Text style={[styles.cellLabel, { color: colors.text }]} numberOfLines={1} maxFontSizeMultiplier={MaxScale.label}>
          {cell.label}
        </Text>
        <Text
          style={[
            styles.cellReading,
            cell.special
              ? { color: colors.amberText, fontFamily: Fonts.uiBold }
              : { color: colors.textSecondary, fontFamily: Fonts.ui },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={Type.xs / Type.sm}
          maxFontSizeMultiplier={MaxScale.label}
        >
          {cell.reading}
        </Text>
        {reserveAlso ? (
          <Text style={[styles.cellAlso, { color: colors.textSecondary }]} numberOfLines={1} maxFontSizeMultiplier={MaxScale.label}>
            {cell.also ? ALSO_PREFIX + cell.also : ' '}
          </Text>
        ) : null}
      </Pressable>
    );
  };

  /** Rows of equal cells; a short last row is padded so its cells keep the same width. */
  const grid = (key: string, cells: NumberCell[], columns: number, reserveAlso = cells.some((cell) => cell.also)) => (
    <View style={styles.grid}>
      {chunk(cells, columns).map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((cell) => cellView(key, cell, reserveAlso))}
          {range(1, columns - row.length).map((n) => (
            <View key={`pad${n}`} style={styles.pad} />
          ))}
        </View>
      ))}
    </View>
  );

  const block = (key: string, b: NumberTable, tries: number[]) => {
    const columns = pickColumns(b, tries, width, scale);
    return (
      <>
        <RubyNote text={b.note} style={[styles.note, { color: colors.text }]} />
        {grid(key, b.cells, columns)}
        {tail(b).length > 0 ? grid(`${key}:tail`, tail(b), columns) : null}
      </>
    );
  };

  /** Listen opens number listening on the kind the page is showing: a counter, a length of time, a topic, or Mix. */
  const usage = chosen === USAGE_KEY;
  const listenKind = counter
    ? DURATIONS.some((c) => durationKey(c) === chosen)
      ? 'durations'
      : 'counters'
    : usage
      ? 'mix'
      : (LISTEN_KIND[(topic ?? NUMBER_TOPICS[0]).key] ?? 'numbers');
  const listenLabel = NUMBER_LISTENING_KINDS.find((k) => k.key === listenKind)?.label ?? '';

  const info = <InfoButton title="Counters & numbers" text={ABOUT} />;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <SquishPressable
        onPress={() => router.push({ pathname: '/number-listening', params: { kind: listenKind } })}
        accessibilityRole="button"
        accessibilityLabel={`Listen, ${listenLabel}`}
        style={[styles.listen, { backgroundColor: colors.indigoSoft, borderColor: colors.border }]}
      >
        <View style={[styles.listenIcon, { backgroundColor: colors.indigoFill }]}>
          <Headphones color={colors.onSolid} size={IconSize.lg} />
        </View>
        <View style={styles.listenText}>
          <Text style={[styles.listenTitle, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
            Listen
          </Text>
          <Text style={[styles.listenDetail, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
            {listenLabel}
          </Text>
        </View>
        <ChevronRight color={colors.textSecondary} size={IconSize.md} />
      </SquishPressable>
      <View style={styles.picker}>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Counters">
          {COUNTERS.map((c) => (
            <FilterChip
              key={c.symbol}
              label={c.symbol}
              selected={chosen === counterKey(c)}
              onPress={() => setChosen(counterKey(c))}
              accessibilityLabel={`${c.symbol}, ${c.counts}`}
            />
          ))}
        </View>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="How long">
          {DURATIONS.map((c) => (
            <FilterChip
              key={c.symbol}
              label={c.symbol}
              selected={chosen === durationKey(c)}
              onPress={() => setChosen(durationKey(c))}
              accessibilityLabel={`${c.symbol}, ${c.counts}`}
            />
          ))}
        </View>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Numbers and dates">
          {NUMBER_TOPICS.map((t) => (
            <FilterChip key={t.key} label={t.label} selected={chosen === topicKey(t)} onPress={() => setChosen(topicKey(t))} />
          ))}
          <FilterChip label="In a sentence" selected={chosen === USAGE_KEY} onPress={() => setChosen(USAGE_KEY)} />
        </View>
      </View>

      <View style={styles.panel} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {choice.kind === 'counter' ? (
          <View style={styles.section}>
            <View style={styles.counterHead}>
              <Text
                style={[styles.counterSymbol, { color: colors.text }]}
                accessibilityRole="header"
                maxFontSizeMultiplier={MaxScale.display}
              >
                {choice.counter.symbol}
              </Text>
              <Text style={[styles.counterCounts, { color: colors.text }]}>{choice.counter.counts}</Text>
              {info}
            </View>
            {choice.counter.examples ? (
              <View style={styles.things}>
                {choice.counter.examples.map((thing) => {
                  const known = words.has(lookupKey(thing));
                  return (
                    <Pressable
                      key={thing.ja}
                      onPress={() => openThing(thing)}
                      accessibilityRole={known ? 'link' : 'button'}
                      accessibilityLabel={`${stripRuby(thing.ja)}, ${thing.en}`}
                      style={({ pressed }) => [
                        styles.thing,
                        { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 },
                      ]}
                    >
                      <View style={styles.thingText}>
                        <RubyText text={thing.ja} fontSize={Type.md} maxFontSizeMultiplier={MaxScale.label} />
                        <Text style={[styles.thingMeaning, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
                          {thing.en}
                        </Text>
                      </View>
                      {known ? <ChevronRight color={colors.textSecondary} size={IconSize.sm} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {block(choice.counter.symbol, counterTable(choice.counter), COUNTER_COLUMNS)}
          </View>
        ) : choice.kind === 'usage' ? (
          <Section title="In a sentence">
            {NUMBER_USES.map((use, index) => (
              <ReferenceItem
                key={use.patternId}
                first={index === 0}
                head={use.head}
                reading={use.reading}
                meaning={use.meaning}
                note={use.note}
                example={use.example}
                patternId={use.patternId}
                onPattern={openPattern}
                load={forPattern(use.patternId)}
                open={openUse === use.patternId}
                onToggle={() => setOpenUse((current) => (current === use.patternId ? null : use.patternId))}
                onSentence={openSentence}
              />
            ))}
          </Section>
        ) : (
          choice.topic.tables.map((b, i) => (
            <Section key={b.key} title={b.title} action={i === 0 ? info : undefined}>
              {block(b.key, b, COLUMNS[b.key] ?? COUNTER_COLUMNS)}
            </Section>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  listen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  listenIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listenText: {
    flex: 1,
    gap: 2,
  },
  listenTitle: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    lineHeight: 25,
    fontWeight: '600',
  },
  listenDetail: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  // Counters, lengths of time, then numbers and dates: three groups, further apart than the chips in one.
  picker: {
    gap: Spacing.md,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  panel: {
    gap: Spacing.xl,
  },
  section: {
    gap: Spacing.sm,
  },
  counterHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + Spacing.xs,
  },
  counterSymbol: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
    lineHeight: 36,
  },
  counterCounts: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
  things: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  thing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.xs,
    paddingLeft: Spacing.sm + Spacing.xs,
    paddingRight: Spacing.sm,
  },
  thingText: {
    alignItems: 'flex-start',
  },
  thingMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
    maxWidth: 560,
  },
  grid: {
    gap: GAP,
  },
  row: {
    flexDirection: 'row',
    gap: GAP,
  },
  pad: {
    flex: 1,
  },
  cell: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.sm,
    paddingHorizontal: CELL_PAD,
    alignItems: 'center',
    gap: 2,
  },
  cellLabel: {
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
    lineHeight: 25,
    fontVariant: ['tabular-nums'],
  },
  cellReading: {
    fontSize: Type.sm,
    lineHeight: 18,
    textAlign: 'center',
  },
  cellAlso: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    lineHeight: 16,
    textAlign: 'center',
  },
});
