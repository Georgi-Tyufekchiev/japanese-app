import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ClipboardList } from 'lucide-react-native';
import { ActivityIndicator, FlatList, Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { SearchField } from '@/components/SearchField';
import { ListImport } from '@/components/songs/ListImport';
import { VideoLinkForm } from '@/components/songs/VideoLinkForm';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { importSong, SongImportError } from '@/services/db/songImport';
import { getSong, listSongs, setSongVideo, type Song } from '@/services/db/songs';
import { LrclibError, searchSongs, type SongSearchResult } from '@/services/lrclib';
import { fetchTranslationSpaced } from '@/services/songBatch';

/** One line for a failed search or import: the cause, and what to do next. */
function songErrorMessage(error: unknown): string {
  if (error instanceof SongImportError) return 'No lyrics for this song';
  if (error instanceof LrclibError) {
    switch (error.code) {
      case 'offline':
        return 'No connection. Try again when you’re online.';
      case 'timeout':
        return 'The lyrics service took too long. Try again.';
      case 'not-found':
        return 'Song not found';
      default:
        return 'The lyrics service gave an unexpected answer. Try again.';
    }
  }
  return error instanceof Error ? error.message : String(error);
}

/** m:ss, or null when the length is unknown. */
function formatLength(seconds: number): string | null {
  if (!(seconds > 0)) return null;
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

type Step = 'search' | 'video' | 'list';

/**
 * Add a song (docs/songs.md 11.1): search LRCLIB, pick a result (its lyrics are fetched and broken down), then give
 * the video link or none. With a `songId` it is only the Video step, for a song already added (Songs → Video link).
 * The network is touched only when the learner searches or picks (a picked song's translation is tried once in the
 * background; a miss is silent). "Paste a list" adds several songs (docs/songs.md 14).
 */
export default function AddSongScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ songId?: string }>();
  const paramId = params.songId ? Number(params.songId) : null;

  const [step, setStep] = useState<Step>(paramId ? 'video' : 'search');
  const [song, setSong] = useState<Song | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SongSearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  // the LRCLIB ids of the songs already added, to say so on their results
  const [have, setHave] = useState<ReadonlySet<number>>(new Set());
  const [busyId, setBusyId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Ignores the answer of a search or import the learner has moved past.
  const request = useRef(0);

  useEffect(() => {
    if (paramId === null || !Number.isInteger(paramId)) return;
    let active = true;
    getSong(paramId)
      .then((row) => {
        if (!active) return;
        if (row) setSong(row);
        else setError('Song not found');
      })
      .catch((e: unknown) => {
        if (active) setError(songErrorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [paramId]);

  const search = useCallback(() => {
    const q = query.trim();
    if (!q) return;
    Keyboard.dismiss();
    const id = ++request.current;
    setSearching(true);
    setError(null);
    const added = Promise.resolve()
      .then(listSongs)
      .then((rows) => new Set(rows.map((r) => r.lrclibId)))
      .catch(() => new Set<number>());
    Promise.all([searchSongs(q), added])
      .then(([found, mine]) => {
        if (id !== request.current) return;
        setHave(mine);
        // A song with no lyrics at all can't play; the rest is as LRCLIB gave it, synced first.
        setResults(found.filter((r) => !r.instrumental));
      })
      .catch((e: unknown) => {
        if (id !== request.current) return;
        setResults(null);
        setError(songErrorMessage(e));
      })
      .finally(() => {
        if (id === request.current) setSearching(false);
      });
  }, [query]);

  const pick = (result: SongSearchResult) => {
    if (busyId !== null) return;
    const id = ++request.current;
    setBusyId(result.id);
    setError(null);
    importSong(result.id)
      .then((songId) => getSong(songId))
      .then((row) => {
        if (id !== request.current) return;
        if (!row) throw new Error('Song not found');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setSong(row);
        setStep('video');
        // A translation, once, in the background: a miss is silent (the song's row just has no EN).
        void fetchTranslationSpaced(row.id).catch(() => undefined);
      })
      .catch((e: unknown) => {
        if (id === request.current) setError(songErrorMessage(e));
      })
      .finally(() => {
        if (id === request.current) setBusyId(null);
      });
  };

  const saveVideo = (videoId: string | null) => {
    if (!song) return;
    setSaving(true);
    setSongVideo(song.id, videoId)
      .then(() => router.back())
      .catch((e: unknown) => {
        setError(songErrorMessage(e));
        setSaving(false);
      });
  };

  if (step === 'video') {
    // It scrolls, so the buttons stay reachable at large text sizes.
    return (
      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.videoStep} keyboardShouldPersistTaps="handled">
        {song ? (
          <View style={styles.songHead}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
              {song.title}
            </Text>
            {song.artist ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{song.artist}</Text> : null}
          </View>
        ) : error ? null : (
          <ActivityIndicator color={colors.indigo} accessibilityLabel="Loading" />
        )}
        {song ? <VideoLinkForm initialVideoId={song.videoId} onSave={saveVideo} busy={saving} /> : null}
        {error ? (
          <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.amberText }]}>
            {error}
          </Text>
        ) : null}
      </ScrollView>
    );
  }

  if (step === 'list') {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ListImport onBack={() => setStep('search')} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.searchRow}>
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder="Artist and title"
          label="Search songs"
          onSubmit={search}
          style={styles.field}
        />
        <FilledButton label="Search" size="small" disabled={searching || query.trim() === ''} onPress={search} style={styles.searchButton} />
      </View>
      <FlatList
        data={searching ? [] : (results ?? [])}
        keyExtractor={(result) => String(result.id)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View>
            <ListRow title="Paste a list" icon={ClipboardList} onPress={() => setStep('list')} />
            {error ? (
              <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.amberText }]}>
                {error}
              </Text>
            ) : null}
            {searching ? (
              <View style={styles.state}>
                <ActivityIndicator color={colors.indigo} accessibilityLabel="Searching" />
                <Text style={[styles.detail, { color: colors.textSecondary }]}>Searching…</Text>
              </View>
            ) : results !== null ? (
              <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.textSecondary }]}>
                {results.length === 0 ? 'Nothing found' : `${results.length} ${results.length === 1 ? 'result' : 'results'}`}
              </Text>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <ResultRow result={item} added={have.has(item.id)} busy={busyId === item.id} disabled={busyId !== null} onPress={() => pick(item)} />
        )}
      />
    </View>
  );
}

/** A found song with what tells versions apart: artist, album, length, whether it is timed and whether it is added. */
function ResultRow({
  result,
  added,
  busy,
  disabled,
  onPress,
}: {
  result: SongSearchResult;
  added: boolean;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const detail = [result.artist, result.album, formatLength(result.durationSec)].filter(Boolean).join(' · ');
  const timing = result.hasSynced ? 'Synced' : 'Not synced';
  return (
    <ListRow
      title={result.title}
      detail={detail}
      // the row being added shows it and cannot be pressed again
      onPress={busy ? undefined : onPress}
      disabled={disabled && !busy}
      chevron={false}
      accessibilityLabel={[result.title, detail, busy ? 'Adding' : timing, added ? 'Added' : null].filter(Boolean).join(', ')}
      trailing={
        busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color={colors.indigo} />
            <Text style={[styles.detail, { color: colors.textSecondary }]}>Adding…</Text>
          </View>
        ) : (
          <View style={styles.facts}>
            <Text style={[styles.fact, { color: colors.textSecondary }]}>{timing}</Text>
            {added ? <Text style={[styles.fact, { color: colors.sageText }]}>Added</Text> : null}
          </View>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  videoStep: {
    padding: Spacing.md,
    gap: Spacing.lg,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  field: {
    flex: 1,
  },
  searchButton: {
    minHeight: 48,
  },
  list: {
    paddingBottom: Spacing.xl,
  },
  state: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  note: {
    ...TextStyles.rowDetail,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
    fontVariant: ['tabular-nums'],
  },
  songHead: {
    gap: 2,
  },
  title: {
    ...TextStyles.title,
  },
  detail: {
    ...TextStyles.rowDetail,
  },
  busy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  facts: {
    alignItems: 'flex-end',
  },
  fact: {
    ...TextStyles.meta,
  },
});
