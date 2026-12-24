import { useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { Fonts, MaxScale, Type, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { CalendarGrid } from '@/utils/statsPage';

/** The squares' gap, and the biggest a square gets (a wide iPad column doesn't blow it up). */
const GAP = 2;
const MAX_CELL = 20;
/** Fill of each level: indigo (a quantity), from light to full, so a light day still shows against the empty square. */
const LEVEL_ALPHA = [0, 0.4, 0.6, 0.8, 1] as const;
/** Room for a month name at the largest text size the label may reach. */
const MONTH_ROW = Math.ceil(Type.xs * MaxScale.label);

/**
 * The study calendar: weeks across (oldest first, this week last), Monday to Sunday down, a square per day shaded in
 * indigo, the app's ink for a quantity (never mint: a calendar doesn't praise). Months over the weeks that hold their
 * 1st. It fills the width up to `MAX_CELL` a square.
 */
export function StudyCalendar({ grid }: { grid: CalendarGrid }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const weeks = grid.columns.length;
  const cell = width > 0 ? Math.min(MAX_CELL, (width - GAP * (weeks - 1)) / weeks) : 0;
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const label = `Study calendar, last ${weeks} weeks: ${grid.studiedDays} ${grid.studiedDays === 1 ? 'day' : 'days'} studied`;

  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label}>
      {cell > 0 && (
        <View style={styles.gap}>
          <View style={{ height: MONTH_ROW }}>
            {grid.months.map((month) => (
              <Text
                key={month.column}
                maxFontSizeMultiplier={MaxScale.label}
                numberOfLines={1}
                style={[styles.month, { left: month.column * (cell + GAP), color: colors.textSecondary }]}
              >
                {month.label}
              </Text>
            ))}
          </View>
          <View style={styles.weeks}>
            {grid.columns.map((column) => (
              <View key={column[0].date} style={styles.week}>
                {column.map((day) => (
                  <View
                    key={day.date}
                    style={{
                      width: cell,
                      height: cell,
                      // Days to come are left blank, not drawn as empty ones.
                      backgroundColor: day.future
                        ? 'transparent'
                        : day.level === 0
                          ? colors.border
                          : withAlpha(colors.indigo, LEVEL_ALPHA[day.level]),
                    }}
                  />
                ))}
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: {
    gap: GAP * 2,
  },
  month: {
    position: 'absolute',
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  weeks: {
    flexDirection: 'row',
    gap: GAP,
  },
  week: {
    gap: GAP,
  },
});
