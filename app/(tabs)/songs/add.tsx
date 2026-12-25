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
import { LrclibError, searchSongs, searchVideoSongs, type SongSearchResult, type VideoSongs } from '@/services/lrclib';
import { fetchTranslationSpaced } from '@/services/songBatch';
import { readYouTubeVideo, VideoError } from '@/services/youtubeVideo';
import { songReadings, videoToSong } from '@/utils/videoSong';
import { parseYouTubeId, youTubeLinkIn } from '@/utils/youtubeId';

/** One line for a failed search or import: the cause, and what to do next. */
function songErrorMessage(error: unknown): string {
  if (error instanceof SongImportError) return 'No lyrics for this song';
  if (error instanceof VideoError) {
    switch (error.code) {
      case 'offline':
        return 'No connection. Try again when you’re online.';
      case 'timeout':
        return 'YouTube took too long. Try again.';
      case 'not-found':
        return 'Video not found. Check the link.';
    }
  }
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

/** What a search gave. With a YouTube link: the video, the song it was read as, and the result that is it. */
interface Found {
  results: SongSearchResult[];
  bestId: number | null;
  video: { id: string; name: string } | null;
}

/** The songs of a YouTube link (docs/songs.md 17). A learner who gives a link says it is a song, whatever its category. */
async function searchLink(videoId: string): Promise<Found> {
  const info = await readYouTubeVideo(videoId);
  const song = videoToSong({ ...info, category: 'Music' });
  const found: VideoSongs = song ? await searchVideoSongs(songReadings(song)) : { results: [], bestId: null };
  return { ...found, video: { id: videoId, name: song ? [song.artist, song.title].filter(Boolean).join(' · ') : info.title } };
}

/**
 * Add a song (docs/songs.md 11.1): search LRCLIB, pick a result (its lyrics are fetched and broken down), then give
 * the video link or none. A search with a YouTube link has the video already, so a pick is all it takes. With a `songId` it is only the Video step, for a song already added (Songs → Video link).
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
  const [results, setResults] = useState<Found | null>(null);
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
    const link = youTubeLinkIn(q);
    const videoId = link ? parseYouTubeId(link) : null;
    if (link && !videoId) {
      setResults(null);
      setError('This link has no video');
      return;
    }
    const id = ++request.current;
    setSearching(true);
    setError(null);
    const added = Promise.resolve()
      .then(listSongs)
      .then((rows) => new Set(rows.map((r) => r.lrclibId)))
      .catch(() => new Set<number>());
    const songs = videoId ? searchLink(videoId) : searchSongs(q).then((list): Found => ({ results: list, bestId: null, video: null }));
    Promise.all([songs, added])
      .then(([found, mine]) => {
        if (id !== request.current) return;
        setHave(mine);
        // A song with no lyrics at all can't play; the rest is as LRCLIB gave it, synced first.
        setResults({ ...found, results: found.results.filter((r) => !r.instrumental) });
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
    const video = results?.video?.id ?? null;
    setBusyId(result.id);
    setError(null);
    importSong(result.id)
      .then((songId) => getSong(songId))
      .then(async (row) => {
        if (id !== request.current) return;
        if (!row) throw new Error('Song not found');
        // A translation, once, in the background: a miss is silent (the song's row just has no EN).
        void fetchTranslationSpaced(row.id).catch(() => undefined);
        // The link's video goes with the song. One added before with another video keeps it until the learner saves this one.
        const taken = video !== null && (row.videoId === null || row.videoId === video);
        if (taken && row.videoId === null) await setSongVideo(row.id, video);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        if (id !== request.current) return;
        if (taken) {
          router.back();
          return;
        }
        setSong(row);
        setStep('video');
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
        {song ? <VideoLinkForm initialVideoId={results?.video?.id ?? song.videoId} onSave={saveVideo} busy={saving} /> : null}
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

  const count = results?.results.length ?? 0;
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.searchRow}>
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder="Song or YouTube link"
          label="Search songs"
          onSubmit={search}
          style={styles.field}
        />
        <FilledButton label="Search" size="small" disabled={searching || query.trim() === ''} onPress={search} style={styles.searchButton} />
      </View>
      <FlatList
        data={searching ? [] : (results?.results ?? [])}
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
                {results.video ? `${results.video.name}\n` : ''}
                {count === 0 ? (results.video ? 'No lyrics found. Try the artist and title.' : 'Nothing found') : `${count} ${count === 1 ? 'result' : 'results'}`}
              </Text>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <ResultRow result={item} best={item.id === results?.bestId} added={have.has(item.id)} busy={busyId === item.id} disabled={busyId !== null} onPress={() => pick(item)} />
        )}
      />
    </View>
  );
}

/** A found song with what tells versions apart: artist, album, length, whether it is timed and whether it is added. */
function ResultRow({
  result,
  best,
  added,
  busy,
  disabled,
  onPress,
}: {
  result: SongSearchResult;
  /** The one with the video's title and length. */
  best: boolean;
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
      accessibilityLabel={[result.title, detail, best ? 'Best match' : null, busy ? 'Adding' : timing, added ? 'Added' : null].filter(Boolean).join(', ')}
      trailing={
        busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color={colors.indigo} />
            <Text style={[styles.detail, { color: colors.textSecondary }]}>Adding…</Text>
          </View>
        ) : (
          <View style={styles.facts}>
            {best ? <Text style={[styles.fact, styles.best, { color: colors.text }]}>Best match</Text> : null}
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
  best: {
    fontWeight: '600',
  },
});
