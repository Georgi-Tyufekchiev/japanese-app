import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { useReducedMotion } from '@/components/Motion';
import { Fonts, Spacing, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { activeDays, buildStudyCalendar, weeklyTotals } from '@/utils/history';

const CALENDAR_WEEKS = 16;
const CHART_WEEKS = 8;
const WEEKDAY_LABELS = ['M', '', 'W', '', 'F', '', ''];
/** Opacity of the sage fill per activity level (1-4). */
const LEVEL_ALPHA = [0, 0.32, 0.55, 0.78, 1];

interface StudyCalendarProps {
  /** Reviews per local date (YYYY-MM-DD). */
  counts: Record<string, number>;
  today: string;
}

/**
 * The learner's study history: this week against last week, active days, a 16-week calendar of
 * study days (darker = more reviews) and reviews per week for the last 8 weeks.
 */
export function StudyCalendar({ counts, today }: StudyCalendarProps) {
  const { colors } = useTheme();
  const calendar = buildStudyCalendar(counts, today, CALENDAR_WEEKS);
  const weeks = weeklyTotals(counts, today, CHART_WEEKS);
  const thisWeek = weeks[weeks.length - 1]?.total ?? 0;
  const lastWeek = weeks[weeks.length - 2]?.total ?? 0;
  const maxWeek = Math.max(1, ...weeks.map((w) => w.total));
  const cellColor = (level: number) => (level === 0 ? colors.border : withAlpha(colors.sage, LEVEL_ALPHA[level]));

  return (
    <View style={styles.container}>
      <View style={styles.stats}>
        <Stat
          value={thisWeek}
          label="reviews this week"
          detail={
            lastWeek === 0
              ? undefined
              : thisWeek >= lastWeek
                ? `▲ ${thisWeek - lastWeek} vs last week`
                : `▼ ${lastWeek - thisWeek} vs last week`
          }
          detailColor={thisWeek >= lastWeek ? colors.sage : colors.textSecondary}
        />
        <Stat value={activeDays(counts, today, 30)} label="days studied" detail="in the last 30" />
      </View>

      <View style={styles.calendar} accessibilityLabel={`Study calendar for the last ${CALENDAR_WEEKS} weeks`}>
        <View style={styles.column}>
          {WEEKDAY_LABELS.map((label, i) => (
            <View key={i} style={styles.labelCell}>
              <Text style={[styles.weekday, { color: colors.textSecondary }]}>{label}</Text>
            </View>
          ))}
        </View>
        {calendar.map((column) => (
          <View key={column[0].date} style={[styles.column, styles.weekColumn]}>
            {column.map((cell) => (
              <View
                key={cell.date}
                style={[
                  styles.cell,
                  {
                    backgroundColor: cell.future ? 'transparent' : cellColor(cell.level),
                    borderColor: cell.date === today ? colors.text : 'transparent',
                  },
                ]}
              />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        <Text style={[styles.legendText, { color: colors.textSecondary }]}>Less</Text>
        {[0, 1, 2, 3, 4].map((level) => (
          <View key={level} style={[styles.legendCell, { backgroundColor: cellColor(level) }]} />
        ))}
        <Text style={[styles.legendText, { color: colors.textSecondary }]}>More</Text>
      </View>

      <View style={styles.chart} accessibilityLabel={`Reviews per week: ${weeks.map((w) => w.total).join(', ')}`}>
        {weeks.map((week, i) => (
          <WeekBar
            key={week.weekStart}
            ratio={week.total / maxWeek}
            total={week.total}
            current={i === weeks.length - 1}
            delay={i * 50}
          />
        ))}
      </View>
      <View style={styles.chartLabels}>
        <Text style={[styles.legendText, { color: colors.textSecondary }]}>{CHART_WEEKS} weeks ago</Text>
        <Text style={[styles.legendText, { color: colors.textSecondary }]}>this week</Text>
      </View>
    </View>
  );
}

function Stat({
  value,
  label,
  detail,
  detailColor,
}: {
  value: number;
  label: string;
  detail?: string;
  detailColor?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
      {detail ? <Text style={[styles.statDetail, { color: detailColor ?? colors.textSecondary }]}>{detail}</Text> : null}
    </View>
  );
}

function WeekBar({ ratio, total, current, delay }: { ratio: number; total: number; current: boolean; delay: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [grow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const animation = Animated.timing(grow, {
      toValue: 1,
      duration: reduced ? 0 : 600,
      delay: reduced ? 0 : delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [grow, delay, reduced]);
  return (
    <View style={styles.barSlot}>
      {total > 0 ? (
        <Text style={[styles.barValue, { color: current ? colors.text : colors.textSecondary }]}>{total}</Text>
      ) : null}
      <Animated.View
        style={[
          styles.bar,
          {
            height: `${Math.max(ratio * 100, total > 0 ? 6 : 2)}%`,
            backgroundColor: current ? colors.sage : withAlpha(colors.sage, 0.45),
            transform: [{ scaleY: grow }],
          },
        ]}
      />
    </View>
  );
}

const CELL_GAP = 3;

const styles = StyleSheet.create({
  container: {
    gap: Spacing.md,
  },
  stats: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  stat: {
    flex: 1,
  },
  statValue: {
    fontFamily: Fonts.latin,
    fontSize: 26,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontFamily: Fonts.latin,
    fontSize: 13,
  },
  statDetail: {
    fontFamily: Fonts.latin,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  calendar: {
    flexDirection: 'row',
    gap: CELL_GAP,
  },
  column: {
    gap: CELL_GAP,
  },
  weekColumn: {
    flex: 1,
  },
  labelCell: {
    height: 14,
    justifyContent: 'center',
  },
  weekday: {
    fontFamily: Fonts.latin,
    fontSize: 9,
    width: 10,
  },
  cell: {
    height: 14,
    borderRadius: 3,
    borderWidth: 1,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 3,
  },
  legendCell: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  legendText: {
    fontFamily: Fonts.latin,
    fontSize: 11,
    marginHorizontal: 2,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.xs + 2,
    height: 84,
  },
  barSlot: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barValue: {
    fontFamily: Fonts.latin,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    marginBottom: 2,
  },
  bar: {
    width: '100%',
    borderRadius: 4,
    transformOrigin: 'bottom',
  },
  chartLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -Spacing.sm,
  },
});
