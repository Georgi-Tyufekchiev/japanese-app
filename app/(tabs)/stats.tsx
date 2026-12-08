import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { ForecastSection } from '@/components/stats/ForecastSection';
import { KeepingUpSection } from '@/components/stats/KeepingUpSection';
import { SlipsSection } from '@/components/stats/SlipsSection';
import { StickingSection } from '@/components/stats/StickingSection';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { useStatsPage } from '@/hooks/useStatsPage';
import { useTheme } from '@/hooks/useTheme';
import { useDataRevision } from '@/store/dataRevision';

/**
 * Stats (docs/stats.md): is this working. A reading page of four sections, each one question: am I keeping up (the
 * study calendar), what is coming (the next 14 days), is it sticking (remembered against the schedule's plan), where
 * does it slip. In the side panel only, not the iPhone's bottom bar. Nothing here praises: ink, not colour.
 */
export default function StatsScreen() {
  const { colors } = useTheme();
  // A sync, a restore or coming back to the front (perhaps on a new day): load again while the tab is open.
  const revision = useDataRevision((s) => s.revision);
  const { data, error, reload } = useStatsPage(revision);

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.vermilionText }]}>{error}</Text>
        <FilledButton label="Retry" variant="outline" onPress={reload} />
      </View>
    );
  }
  if (!data) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }
  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <KeepingUpSection data={data} />
      <ForecastSection data={data} />
      <StickingSection data={data} />
      <SlipsSection data={data} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
  },
  errorText: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    textAlign: 'center',
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
});
