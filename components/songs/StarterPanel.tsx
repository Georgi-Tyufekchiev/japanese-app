import * as Haptics from 'expo-haptics';
import { Check, Square } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { AlbumCover } from '@/components/songs/AlbumCover';
import { LEAD_WIDTH } from '@/components/songs/SongLead';
import { IconSize, PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { addSongs, BUSY_MESSAGE, type AddProgress, type AddReport } from '@/services/songBatch';
import { itemsFromAlbums, trackState, type StarterList } from '@/utils/songStarter';

interface StarterPanelProps {
  list: StarterList;
  /** The LRCLIB ids of the songs already added (their rows are greyed). */
  addedLrclibIds: ReadonlySet<number>;
  /** Songs were added: the screen reads its list again. */
  onChanged: () => void;
  onClose: () => void;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The lines that say how an add ended: what was added, then what went wrong (amber). */
export function reportLines(report: AddReport): { done: string; problems: string[] } {
  const done =
    report.added === 0
      ? 'No songs added'
      : report.withTranslation > 0
        ? `Added ${plural(report.added, 'song', 'songs')} · ${report.withTranslation} with a translation`
        : `Added ${plural(report.added, 'song', 'songs')}`;
  const problems: string[] = [];
  if (report.noLyrics > 0) problems.push(`${plural(report.noLyrics, 'song', 'songs')} had no lyrics`);
  if (report.failed > 0) problems.push(`${plural(report.failed, 'song', 'songs')} could not be added`);
  if (report.offline) problems.push('No connection. Try again when you’re online.');
  if (report.busy) problems.push(BUSY_MESSAGE);
  if (report.cancelled) problems.push('Stopped');
  return { done, problems };
}

/**
 * The "Add albums" sheet (docs/songs.md 14): albums to tick, each with its cover, artist, year and tracks, one button, then
 * the songs go in one after another.
 */
export function StarterPanel({ list, addedLrclibIds, onChanged, onClose }: StarterPanelProps) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(list.albums.map((a) => a.title)));
  const [progress, setProgress] = useState<AddProgress | null>(null);
  const [report, setReport] = useState<AddReport | null>(null);
  const cancelled = useRef(false);
  const alive = useRef(true);
  const running = progress !== null;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      // Closing the sheet stops the loop after the song it is on.
      cancelled.current = true;
    };
  }, []);

  const items = useMemo(() => itemsFromAlbums(list.albums, picked, addedLrclibIds), [list, picked, addedLrclibIds]);

  const toggle = (title: string) => {
    if (running) return;
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  };

  const start = () => {
    if (running || items.length === 0) return;
    cancelled.current = false;
    setReport(null);
    setProgress({ index: 0, total: items.length, title: '' });
    addSongs(items, {
      isCancelled: () => cancelled.current,
      onProgress: (p) => {
        if (alive.current) setProgress(p);
      },
    })
      .then((result) => {
        if (result.added > 0) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onChanged();
        if (!alive.current) return;
        setReport(result);
        setProgress(null);
      })
      .catch(() => {
        onChanged();
        if (!alive.current) return;
        setReport({ added: 0, noLyrics: 0, failed: items.length, withTranslation: 0, busy: false, offline: false, cancelled: false, songIds: [] });
        setProgress(null);
      });
  };

  const result = report ? reportLines(report) : null;

  return (
    <View style={styles.body}>
      <ScrollView style={{ maxHeight: height * 0.45 }} contentContainerStyle={styles.albums}>
        {list.albums.map((album) => {
          const checked = picked.has(album.title);
          const fresh = album.tracks.filter((t) => trackState(t, addedLrclibIds) === 'new').length;
          return (
            <View key={album.title} style={styles.album}>
              <Pressable
                onPress={() => toggle(album.title)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked, disabled: running }}
                accessibilityLabel={`${album.title}, ${plural(album.tracks.length, 'track', 'tracks')}`}
                disabled={running}
                style={({ pressed }) => [styles.albumRow, { opacity: pressed ? PRESSED_OPACITY : 1 }, running && styles.off]}
              >
                <View style={styles.box}>
                  <Square color={checked ? colors.indigo : colors.textSecondary} size={IconSize.md} />
                  {checked ? <Check color={colors.indigo} size={IconSize.sm} strokeWidth={2} style={styles.tick} /> : null}
                </View>
                {/* the album's own art (an audio upload's picture); none known: the plain cover, never a drawn one */}
                <AlbumCover videoId={album.tracks.find((t) => t.videoKind === 'audio' && t.videoId)?.videoId ?? null} side={LEAD_WIDTH} colors={colors} />
                <View style={styles.albumText}>
                  <Text style={[styles.albumTitle, { color: colors.text }]}>
                    {album.title}
                  </Text>
                  <Text style={[styles.detail, { color: colors.textSecondary }]}>
                    {[album.tracks[0]?.artist || null, album.year, plural(album.tracks.length, 'track', 'tracks'), fresh < album.tracks.length ? `${fresh} new` : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </Pressable>
              {album.tracks.map((track) => {
                const state = trackState(track, addedLrclibIds);
                return (
                  <View key={`${album.title}:${track.n}:${track.title}`} style={styles.track}>
                    <Text style={[styles.trackTitle, { color: state === 'new' ? colors.text : colors.textSecondary }]}>
                      {track.title}
                    </Text>
                    {state !== 'new' ? (
                      <Text style={[styles.detail, { color: colors.textSecondary }]}>{state === 'added' ? 'Added' : 'No lyrics'}</Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          );
        })}
      </ScrollView>

      {running ? (
        <View style={styles.progress} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.indigo} />
          <Text style={[styles.detail, styles.progressText, { color: colors.textSecondary }]} numberOfLines={1}>
            {progress.index === 0 ? 'Starting…' : `Adding ${progress.index} / ${progress.total} · ${progress.title}`}
          </Text>
        </View>
      ) : null}
      {result ? (
        <View style={styles.result} accessibilityLiveRegion="polite">
          <Text style={[styles.resultText, { color: colors.text }]}>{result.done}</Text>
          {result.problems.map((line) => (
            <Text key={line} style={[styles.detail, { color: colors.amberText }]}>
              {line}
            </Text>
          ))}
        </View>
      ) : null}

      {running ? (
        <FilledButton label="Cancel" variant="outline" onPress={() => {
            cancelled.current = true;
          }} />
      ) : report ? (
        <>
          {items.length > 0 ? <FilledButton label={`Add ${plural(items.length, 'song', 'songs')}`} onPress={start} /> : null}
          <FilledButton label="Done" variant="outline" onPress={onClose} />
        </>
      ) : (
        <FilledButton label={`Add ${plural(items.length, 'song', 'songs')}`} disabled={items.length === 0} onPress={start} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  albums: {
    gap: Spacing.md,
  },
  album: {
    gap: 2,
  },
  albumRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.ms,
    minHeight: 52,
  },
  box: {
    width: IconSize.md,
    height: IconSize.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: {
    position: 'absolute',
  },
  albumText: {
    flex: 1,
    gap: 2,
  },
  albumTitle: {
    ...TextStyles.rowTitle,
  },
  detail: {
    ...TextStyles.rowDetail,
    fontVariant: ['tabular-nums'],
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    // under the album's name
    paddingLeft: IconSize.md + Spacing.ms + LEAD_WIDTH + Spacing.ms,
    minHeight: 28,
  },
  off: {
    opacity: 0.4,
  },
  trackTitle: {
    ...TextStyles.rowDetail,
    flex: 1,
  },
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  progressText: {
    flex: 1,
  },
  result: {
    gap: 2,
  },
  resultText: {
    ...TextStyles.body,
  },
});
