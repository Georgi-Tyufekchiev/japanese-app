import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { accentFill, Fonts, MaxScale, PRESSED_OPACITY, Spacing, TextStyles, Type, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { StatsPageData } from '@/services/db/statsPage';
import { aheadLine, forecastDayLine, weekdayInitial, type ForecastBar } from '@/utils/statsPage';

import { StatsSection } from './StatsSection';
import { useGrow } from './useGrow';

const INFO = [
  'What is already scheduled for the next 14 days. Reviews that come due again after you review, and new items, are not in it, so a real day is a little heavier.',
  'Minutes use your median time per review of each kind, once 20 reviews were timed.',
];

/** The tallest bar. */
const BAR_AREA = 96;
const BAR_GAP = 2;
const MIN_SEGMENT = 2;
/** Flashcards beside writing: the same indigo, lighter, still 3:1 on the page. */
const CARDS_ALPHA = 0.5;

/**
 * The next 14 days: a bar per day, writing (indigo) under flashcards (a lighter indigo): both are quantities. The
 * headline is the range a day; tapping a bar swaps it for that day, tapping it again puts the range back. Each bar's
 * VoiceOver label has the day's split. Bars grow in by `scaleY`.
 */
export function ForecastSection({ data }: { data: StatsPageData }) {
  const { colors } = useTheme();
  const bars = data.forecast;
  const [selected, setSelected] = useState<string | null>(null);
  const grow = useGrow(bars.length);
  const writing = accentFill(colors, 'indigo').fill;
  const cards = withAlpha(writing, CARDS_ALPHA);
  const max = Math.max(1, ...bars.map((b) => b.cards + b.writing));
  const ahead = aheadLine(data.keeping.ahead);
  const picked = bars.find((b) => b.date === selected);
  const waiting =
    data.waiting > 0 ? <Text style={[styles.note, { color: colors.textSecondary }]}>{`${data.waiting} waiting`}</Text> : null;

  if (!ahead) {
    return (
      <StatsSection title="Next 14 days" info={INFO}>
        {waiting ?? <Text style={[styles.note, { color: colors.textSecondary }]}>Nothing scheduled yet</Text>}
      </StatsSection>
    );
  }

  const heightOf = (n: number) => (n > 0 ? Math.max(MIN_SEGMENT, Math.round((n / max) * BAR_AREA)) : 0);
  const choose = (bar: ForecastBar) => {
    void Haptics.selectionAsync();
    setSelected((current) => (current === bar.date ? null : bar.date));
  };

  return (
    <StatsSection title="Next 14 days" info={INFO}>
      <Text accessibilityLiveRegion="polite" style={[styles.headline, { color: colors.text }]}>
        {picked ? forecastDayLine(picked) : ahead}
      </Text>
      {waiting}
      <View style={styles.bars}>
        {bars.map((bar) => {
          const on = bar.date === selected;
          return (
            <Pressable
              key={bar.date}
              onPress={() => choose(bar)}
              accessibilityRole="button"
              accessibilityLabel={`${forecastDayLine(bar)}. Flashcards ${bar.cards}, writing ${bar.writing}`}
              accessibilityState={{ selected: on }}
              style={({ pressed }) => [
                styles.column,
                on && { backgroundColor: withAlpha(colors.text, 0.08) },
                { opacity: pressed ? PRESSED_OPACITY : 1 },
              ]}
            >
              <View style={[styles.barArea, { borderBottomColor: colors.border }]}>
                <Animated.View style={[styles.stack, { transform: [{ scaleY: grow }] }]}>
                  <View style={{ height: heightOf(bar.cards), backgroundColor: cards }} />
                  <View style={{ height: heightOf(bar.writing), backgroundColor: writing }} />
                </Animated.View>
              </View>
              <Text
                maxFontSizeMultiplier={MaxScale.label}
                style={[styles.initial, { color: on ? colors.text : colors.textSecondary }, on && styles.initialOn]}
              >
                {weekdayInitial(bar.date)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.legend}>
        <LegendItem color={cards} label="Flashcards" />
        <LegendItem color={writing} label="Writing" />
      </View>
    </StatsSection>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.legendItem} accessible accessibilityLabel={label}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text maxFontSizeMultiplier={MaxScale.label} style={[styles.legendLabel, { color: colors.textSecondary }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    ...TextStyles.body,
  },
  headline: {
    ...TextStyles.body,
    fontVariant: ['tabular-nums'],
    marginBottom: Spacing.xs,
  },
  bars: {
    flexDirection: 'row',
  },
  column: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.xs,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xs,
  },
  barArea: {
    height: BAR_AREA,
    width: '100%',
    justifyContent: 'flex-end',
    paddingHorizontal: BAR_GAP,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  // A hairline of page between the two kinds, so they don't read as one bar.
  stack: {
    transformOrigin: 'bottom',
    gap: 1,
  },
  initial: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  initialOn: {
    fontWeight: '600',
  },
  legend: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.xs,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  swatch: {
    width: Spacing.sm,
    height: Spacing.sm,
  },
  legendLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
});
