import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { TamaBasket } from '@/components/journey/Tama';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { ForecastSection } from '@/components/stats/ForecastSection';
import { KeepingUpSection } from '@/components/stats/KeepingUpSection';
import { PracticeSection } from '@/components/stats/PracticeSection';
import { SlipsSection } from '@/components/stats/SlipsSection';
import { SongsSection } from '@/components/stats/SongsSection';
import { StickingSection } from '@/components/stats/StickingSection';
import { ReadingColumn, Spacing } from '@/constants/theme';
import { useStatsPage } from '@/hooks/useStatsPage';
import { useTheme } from '@/hooks/useTheme';
import { useDataRevision } from '@/store/dataRevision';

/**
 * Stats (docs/stats.md): is this working. A reading page of sections, each one question: am I keeping up (the
 * study calendar, first), what my songs are made of, what is coming (the next 14 days), is it sticking (remembered against the schedule's plan),
 * what do I miss in practice, where does it slip. In the side panel only, not the iPhone's bottom bar. Nothing here praises: a chart says what is.
 * Before there is anything to show it is one line and the way to start.
 */
export default function StatsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  // A sync, a restore or coming back to the front (perhaps on a new day): load again while the tab is open.
  const revision = useDataRevision((s) => s.revision);
  const { data, error, reload } = useStatsPage(revision);

  if (error) return <ErrorView text={error} onRetry={reload} />;
  if (!data) return <LoadingView />;
  if (data.keeping.verdict === 'none' && !data.keeping.ahead) {
    return (
      <EmptyView
        art={<TamaBasket pose="asleep" width={128} />}
        text="No reviews yet"
        action={{ label: 'Go to Today', onPress: () => router.navigate('/') }}
      />
    );
  }
  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <KeepingUpSection data={data} />
      <SongsSection revision={revision} />
      <ForecastSection data={data} />
      <StickingSection data={data} />
      <PracticeSection data={data} />
      <SlipsSection data={data} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    gap: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
});
