import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, Switch, View } from 'react-native';

import { SegmentedControl } from '@/components/SegmentedControl';
import { SettingRow } from '@/components/SettingRow';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { MetRow } from '@/components/stats/MetRow';
import { MET_SEGMENTS } from '@/components/stats/metKinds';
import { useOpenMet } from '@/components/stats/useOpenMet';
import { ReadingColumn, Spacing, SWITCH_ON } from '@/constants/theme';
import { useMetDetails, useSongCounts } from '@/hooks/useSongCounts';
import { useTheme } from '@/hooks/useTheme';
import { useDataRevision } from '@/store/dataRevision';
import { MET_KINDS, type MetKind } from '@/utils/songCounts';

/** The most rows the ranking shows. */
const SHOWN = 300;

/** Everything met in the learner's songs, the most met first (behind Stats' "See all"). */
export default function MostMetScreen() {
  const params = useLocalSearchParams<{ kind?: string }>();
  const { colors } = useTheme();
  const open = useOpenMet();
  const revision = useDataRevision((s) => s.revision);
  const { state, reload } = useSongCounts(revision);
  const [kind, setKind] = useState<MetKind>(() => MET_KINDS.find((k) => k === params.kind) ?? 'kanji');
  const [hideKnown, setHideKnown] = useState(false);
  const all = state.status === 'ready' ? state.data[kind] : null;
  const items = (hideKnown ? all?.filter((i) => i.state !== 'known') : all)?.slice(0, SHOWN);
  const details = useMetDetails(items ? { [kind]: items.map((i) => i.key) } : {});

  if (state.status === 'failed') return <ErrorView text="Could not read your songs" onRetry={reload} />;
  if (state.status === 'none') return <EmptyView text="No songs yet" />;
  const found = details?.[kind];
  if (!all || !items || !found) return <LoadingView label="Reading your songs" />;

  const rows = items.flatMap((item) => {
    const detail = found.get(item.key);
    return detail ? [{ item, detail }] : [];
  });
  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <View style={styles.controls}>
        <SegmentedControl segments={MET_SEGMENTS} selected={kind} onSelect={setKind} accessibilityLabel="Kind" />
        <SettingRow name="Hide known">
          <Switch value={hideKnown} onValueChange={setHideKnown} trackColor={{ true: SWITCH_ON }} accessibilityLabel="Hide known" />
        </SettingRow>
      </View>
      {rows.length === 0 ? (
        // Rows still being read look empty too: only a list with no items says so.
        items.length === 0 ? <EmptyView text={all.length === 0 ? 'None in your songs' : 'All known'} /> : <LoadingView />
      ) : (
        <FlatList
          key={`${kind}-${hideKnown}`}
          data={rows}
          keyExtractor={(row) => row.item.key}
          contentContainerStyle={styles.list}
          renderItem={({ item: row, index }) => (
            <MetRow item={row.item} detail={row.detail} rank={index + 1} last={index === rows.length - 1} onPress={() => open(row.detail)} />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  controls: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
  },
  list: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xl,
  },
});
