import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { RubyNote } from '@/components/RubyNote';
import { Spacing, TextStyles } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import type { StatsPageData } from '@/services/db/statsPage';
import { getPattern } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';
import { percentOf } from '@/utils/statsAnswers';
import { PRACTICE_MIN } from '@/utils/statsPage';

import { RateRow } from './RateRow';
import { StatsSection } from './StatsSection';
import { useGrow } from './useGrow';

const INFO = "Your answers in Practice, the grammar drill and the songs over the last 90 days. They don't move any card.";

/** What is missed outside reviews: the share right per kind of question, then the grammar missed most. */
export function PracticeSection({ data }: { data: StatsPageData }) {
  const { colors } = useTheme();
  const router = useRouter();
  const routes = useStackRoutes();
  const { rows, missed } = data.practice;
  const grow = useGrow('practice');
  const patterns = missed.flatMap((m) => {
    const pattern = getPattern(m.id);
    return pattern ? [{ ...m, title: pattern.title }] : [];
  });
  return (
    <StatsSection title="In practice" info={INFO}>
      {rows.length === 0 ? (
        <Text style={[styles.note, { color: colors.textSecondary }]}>{`Shown from ${PRACTICE_MIN} answers`}</Text>
      ) : (
        rows.map((row) => (
          <RateRow
            key={row.label}
            label={row.label}
            rate={row.rate}
            slips={row.slips}
            grow={grow}
            accessibilityLabel={`${row.label}: ${percentOf(row.rate)} right, ${row.count} answers${row.slips ? ', slips' : ''}`}
          />
        ))
      )}
      {patterns.length > 0 && (
        <View style={styles.missed}>
          <Text accessibilityRole="header" style={[styles.heading, { color: colors.textSecondary }]}>
            Grammar missed most
          </Text>
          {patterns.map((p, i) => (
            <ListRow
              key={p.id}
              title={stripRuby(p.title)}
              titleNode={<RubyNote text={p.title} style={[styles.title, { color: colors.text }]} />}
              value={`${p.right} of ${p.total} right`}
              last={i === patterns.length - 1}
              onPress={() => router.push(routes.pattern(p.id))}
            />
          ))}
        </View>
      )}
    </StatsSection>
  );
}

const styles = StyleSheet.create({
  note: {
    ...TextStyles.rowDetail,
  },
  missed: {
    paddingTop: Spacing.sm,
  },
  heading: {
    ...TextStyles.meta,
    fontWeight: '600',
  },
  title: {
    ...TextStyles.rowTitle,
  },
});
