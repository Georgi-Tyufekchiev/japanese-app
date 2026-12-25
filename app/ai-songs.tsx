import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Square, SquareCheck } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';

import { ActionBar } from '@/components/ActionBar';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { ListRow } from '@/components/ListRow';
import { SearchField } from '@/components/SearchField';
import { SectionTitle } from '@/components/SectionTitle';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { IconSize, ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { listSongs, type Song } from '@/services/db/songs';
import { continuePreparing, loadExplain, pausePreparing, prepareEstimate, prepareSongs, problemText, useExplain, type QueueView } from '@/services/explain';
import { usdDown, usdUp } from '@/utils/explainCost';
import { modelFor } from '@/utils/explainModels';

/** A longer list gets a search box. */
const SHORT_LIST = 8;

function statusOf(view: QueueView | undefined): string | undefined {
  if (!view) return undefined;
  if (view.state === 'done') return 'Ready';
  if (view.state === 'running') return view.total > 0 ? `${view.done} / ${view.total}` : 'Waiting';
  return { waiting: 'Waiting', paused: 'Paused', failed: 'Not done' }[view.state];
}

const songsText = (n: number): string => `${n} ${n === 1 ? 'song' : 'songs'}`;

/** Prepare songs: the learner picks songs, and their lines are explained and kept for offline. */
export default function AiSongsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { settings, keys, queue } = useExplain();
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [counting, setCounting] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    listSongs()
      .then(setSongs)
      .catch(() => setFailed(true));
    loadExplain().catch(() => undefined);
  }, []);
  useFocusEffect(load);

  const model = modelFor(settings.models, 'songs', keys);
  const ready = model !== null;
  const rows = [...queue.values()];
  const going = rows.filter((r) => r.state === 'waiting' || r.state === 'running');
  const stopped = rows.filter((r) => r.state === 'paused' || r.state === 'failed');
  const problem = going.length === 0 ? (stopped.find((r) => r.problem)?.problem ?? null) : null;
  // A song removed since it was picked is no longer counted.
  const chosen = (songs ?? []).filter((s) => picked.has(s.id)).map((s) => s.id);

  const toggle = (id: number) => {
    void Haptics.selectionAsync();
    setPicked((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const failedToStart = () => Alert.alert('Could not prepare');
  /** Asks for the highest cost first: of the picked songs, or of the ones a run was stopped in. */
  const prepare = async (ids: readonly number[], begin: (mostUsd: number) => Promise<void>, verb: 'Prepare' | 'Continue') => {
    const start = (mostUsd: number) => {
      setPicked(new Set());
      begin(mostUsd).catch(failedToStart);
    };
    if (!ready) {
      router.push('/ai-help' as Href);
      return;
    }
    setCounting(true);
    try {
      const estimate = await prepareEstimate(ids);
      // Nothing to send: the songs are only marked as ready.
      if (estimate.requests === 0) {
        start(0);
        return;
      }
      const { usage, settings: now } = useExplain.getState();
      const about = `About ${estimate.requests} ${estimate.requests === 1 ? 'request' : 'requests'}`;
      const left = Math.max(0, now.monthlyLimitUsd - usage.monthUsd);
      const message =
        `${about}, at most ${usdUp(estimate.worstUsd)} with ${model.name}. ${usdDown(left)} is left this month.` +
          (estimate.worstUsd > left ? ' It stops at your limit.' : '');
      Alert.alert(`${verb} ${verb === 'Prepare' ? '' : 'with '}${songsText(estimate.songs)}?`, message, [
        { text: 'Cancel', style: 'cancel' },
        { text: verb, onPress: () => start(estimate.worstUsd) },
      ]);
    } catch {
      failedToStart();
    } finally {
      setCounting(false);
    }
  };

  const action = () => {
    if (going.length > 0) {
      const done = going.reduce((sum, r) => sum + r.done, 0);
      const total = going.reduce((sum, r) => sum + r.total, 0);
      return <FilledButton label={total > 0 ? `Stop · ${done} / ${total}` : 'Stop'} onPress={() => void pausePreparing().catch(failedToStart)} />;
    }
    if (stopped.length > 0 && chosen.length === 0 && ready) {
      const ids = [...queue].filter(([, r]) => r.state === 'paused' || r.state === 'failed').map(([id]) => id);
      return <FilledButton label={counting ? 'Counting…' : 'Continue'} disabled={counting} onPress={() => void prepare(ids, continuePreparing, 'Continue')} />;
    }
    const label = counting ? 'Counting…' : chosen.length > 0 ? `Prepare ${songsText(chosen.length)}` : 'Prepare songs';
    return <FilledButton label={label} disabled={counting || (ready && chosen.length === 0)} onPress={() => void prepare(chosen, (mostUsd) => prepareSongs(chosen, mostUsd), 'Prepare')} />;
  };

  if (failed) return <ErrorView text="Could not load your songs" onRetry={load} />;
  if (songs === null) return <LoadingView />;
  if (songs.length === 0) return <EmptyView text="No songs yet" />;

  const sought = query.trim().toLowerCase();
  const found = sought ? songs.filter((s) => `${s.title} ${s.artist}`.toLowerCase().includes(sought)) : songs;

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <FlatList
        data={found}
        keyExtractor={(song) => String(song.id)}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={
          <View style={styles.top}>
            <View style={styles.heading}>
              <SectionTitle>Songs</SectionTitle>
              <InfoButton title="Prepare songs" text={['Explains each line of the songs you pick and keeps it for offline.', 'Keep the app open while it runs.', 'It runs online with your API key, not on your PC. The PC only makes a song’s English.']} />
            </View>
            {model ? <Text style={[styles.model, { color: colors.textSecondary }]}>{`${model.name}, online with your API key`}</Text> : null}
            {songs.length > SHORT_LIST ? <SearchField value={query} onChangeText={setQuery} placeholder="Song or artist" label="Search songs" /> : null}
          </View>
        }
        ListEmptyComponent={<Text style={[styles.none, { color: colors.textSecondary }]}>No songs found</Text>}
        renderItem={({ item }) => {
          const checked = picked.has(item.id);
          const Box = checked ? SquareCheck : Square;
          const status = statusOf(queue.get(item.id));
          return (
            <ListRow
              title={item.title}
              detail={item.artist || undefined}
              value={status}
              leading={<Box color={checked ? colors.indigo : colors.textSecondary} size={IconSize.md} />}
              accessibilityRole="checkbox"
              checked={checked}
              chevron={false}
              accessibilityLabel={[item.title, item.artist, status].filter(Boolean).join(', ')}
              onPress={() => toggle(item.id)}
            />
          );
        }}
      />
      {problem && model ? (
        <Text style={[styles.problem, { color: colors.text }]} accessibilityLiveRegion="polite">
          {problemText(problem, model.provider)}
        </Text>
      ) : null}
      <ActionBar>{action()}</ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  list: {
    ...ReadingColumn,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
  },
  top: {
    gap: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  model: {
    ...TextStyles.rowDetail,
  },
  none: {
    ...TextStyles.body,
    paddingVertical: Spacing.lg,
    textAlign: 'center',
  },
  problem: {
    ...ReadingColumn,
    ...TextStyles.rowDetail,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
  },
});
