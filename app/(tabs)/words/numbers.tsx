import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { FilledButton } from '@/components/FilledButton';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  COUNTERS,
  dayReading,
  formatNumber,
  hourReading,
  minuteReading,
  MONTHS,
  numberReading,
  WEEKDAYS,
  type NumberKind,
} from '@/utils/numbers';
import { speakJapanese } from '@/utils/speech';

interface Cell {
  label: string;
  reading: string;
  /** Breaks the plain "number + counter" pattern: shown in amber. */
  special: boolean;
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const HUNDREDS = range(1, 9).map((n) => n * 100);
const THOUSANDS = range(1, 9).map((n) => n * 1000);
const PLAIN_HUNDRED = (n: number) => `${n === 100 ? '' : numberReading(n / 100)}ひゃく`;
const PLAIN_THOUSAND = (n: number) => `${n === 1000 ? '' : numberReading(n / 1000)}せん`;

const SECTIONS: { title: string; note: string; cells: Cell[]; quiz: NumberKind }[] = [
  {
    title: 'Hundreds & thousands',
    note: 'Sound changes at 300, 600, 800, 3,000 and 8,000. 10,000 is いちまん: Japanese counts in units of 10,000 (まん).',
    cells: [
      ...HUNDREDS.map((n) => ({ label: formatNumber(n), reading: numberReading(n), special: numberReading(n) !== PLAIN_HUNDRED(n) })),
      ...THOUSANDS.map((n) => ({ label: formatNumber(n), reading: numberReading(n), special: numberReading(n) !== PLAIN_THOUSAND(n) })),
      { label: '10,000', reading: 'いちまん', special: true },
    ],
    quiz: 'prices',
  },
  {
    title: "O'clock",
    note: '4時 よじ, 7時 しちじ, 9時 くじ. Half past is 半 (はん): 3時半.',
    cells: range(1, 12).map((h) => ({
      label: `${h}時`,
      reading: hourReading(h),
      special: hourReading(h) !== `${numberReading(h)}じ`,
    })),
    quiz: 'time',
  },
  {
    title: 'Minutes',
    note: 'ぷん after 1, 3, 4, 6, 8 and 10 (いっぷん, さんぷん); ふん after 2, 5, 7, 9.',
    cells: [...range(1, 10), 15, 20, 30, 45].map((m) => ({
      label: `${m}分`,
      reading: minuteReading(m),
      special: minuteReading(m).endsWith('ぷん'),
    })),
    quiz: 'time',
  },
  {
    title: 'Months',
    note: 'The number + がつ, but 4月 しがつ, 7月 しちがつ, 9月 くがつ.',
    cells: MONTHS.map((reading, i) => ({
      label: `${i + 1}月`,
      reading,
      special: reading !== `${numberReading(i + 1)}がつ`,
    })),
    quiz: 'dates',
  },
  {
    title: 'Days of the month',
    note: 'Days 1-10, 14, 20 and 24 are words of their own; the others are number + にち.',
    cells: range(1, 31).map((d) => ({
      label: `${d}日`,
      reading: dayReading(d),
      special: !dayReading(d).endsWith('にち'),
    })),
    quiz: 'dates',
  },
];

/** Counters, numbers, times and dates: tap a reading to hear it; amber marks the exceptions. */
export default function NumbersScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [playing, setPlaying] = useState<string | null>(null);

  const say = (key: string, reading: string) => {
    void Haptics.selectionAsync();
    setPlaying(key);
    void speakJapanese(reading);
  };
  const quiz = (kind: NumberKind) => router.push({ pathname: '/drills/numbers', params: { kinds: kind } });

  const grid = (key: string, cells: Cell[]) => (
    <View style={styles.grid}>
      {cells.map((cell) => {
        const id = `${key}:${cell.label}`;
        const active = playing === id;
        return (
          <Pressable
            key={id}
            onPress={() => say(id, cell.reading)}
            accessibilityRole="button"
            accessibilityLabel={`${cell.label}: ${cell.reading}`}
            style={({ pressed }) => [
              styles.cell,
              {
                backgroundColor: cell.special ? colors.amberSoft : colors.surface,
                borderColor: active ? colors.indigo : cell.special ? colors.amber : colors.border,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text style={[styles.cellLabel, { color: colors.text }]}>{cell.label}</Text>
            <Text style={[styles.cellReading, { color: cell.special ? colors.amber : colors.textSecondary }]}>
              {cell.reading}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.intro, { color: colors.textSecondary }]}>
        Japanese counts things with a counter after the number: 3本 (three long things), 2枚 (two flat things).
        Most readings are just number + counter; the ones in <Text style={{ color: colors.amber }}>amber</Text> change
        their sound. Tap any to hear it.
      </Text>
      <FilledButton label="Quiz: all kinds" color={colors.amber} onPress={() => router.push('/drills/numbers')} />

      {COUNTERS.map((counter) => {
        const cells: Cell[] = counter.readings.map((readings, i) => {
          const plain = `${numberReading(i + 1)}${counter.reading}`;
          return {
            label: counter.symbol === 'つ' ? `${i + 1}つ` : `${i + 1}${counter.symbol}`,
            reading: readings.join(' / '),
            special: readings[0] !== plain,
          };
        });
        // "How many": いくつ for つ, else 何 + the counter.
        cells.push({
          label: counter.symbol === 'つ' ? 'いくつ' : `何${counter.symbol}`,
          reading: counter.howMany,
          special: false,
        });
        return (
          <Card key={counter.symbol} title={`${counter.symbol}  ·  ${counter.counts}`}>
            <Text style={[styles.note, { color: colors.text }]}>{counter.rule}</Text>
            {grid(counter.symbol, cells)}
          </Card>
        );
      })}
      <FilledButton label="Quiz: counters" variant="outline" color={colors.amber} onPress={() => quiz('counters')} />

      {SECTIONS.map((section) => (
        <Card key={section.title} title={section.title}>
          <Text style={[styles.note, { color: colors.text }]}>{section.note}</Text>
          {grid(section.title, section.cells)}
          <FilledButton
            label={`Quiz: ${section.quiz}`}
            variant="outline"
            size="small"
            color={colors.amber}
            onPress={() => quiz(section.quiz)}
          />
        </Card>
      ))}

      <Card title="Days of the week">
        <Text style={[styles.note, { color: colors.text }]}>
          Each day is named after an element: 月 moon, 火 fire, 水 water, 木 tree, 金 gold, 土 earth, 日 sun.
        </Text>
        {grid(
          'weekdays',
          WEEKDAYS.map((day) => ({ label: day.symbol, reading: day.reading, special: false })),
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  intro: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    lineHeight: 21,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  cell: {
    minWidth: 92,
    flexGrow: 1,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    gap: 2,
  },
  cellLabel: {
    fontFamily: Fonts.kanji,
    fontSize: 18,
  },
  cellReading: {
    fontFamily: Fonts.ui,
    fontSize: 13,
    textAlign: 'center',
  },
});
