import * as Haptics from 'expo-haptics';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ActionBar } from '@/components/ActionBar';
import { BottomSheet } from '@/components/BottomSheet';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { ListRow } from '@/components/ListRow';
import { Section } from '@/components/Section';
import { AlbumCover } from '@/components/songs/AlbumCover';
import { AppClipRow } from '@/components/songs/AppClipRow';
import { ClipSheet } from '@/components/songs/ClipSheet';
import type { CardSong } from '@/components/songs/reels/CardBackdrop';
import { VideoLinkForm } from '@/components/songs/VideoLinkForm';
import { ErrorView, LoadingView } from '@/components/StateView';
import { ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useHiddenClips } from '@/hooks/useHiddenClips';
import { useTheme } from '@/hooks/useTheme';
import { addOwnClip, clipBytes, deleteClip, dropClipFile, pickVideo, putBackClip, type PickedVideo } from '@/services/clipFiles';
import { addSongClips, getSongClips, setClipFill } from '@/services/db/songClips';
import { listSongs, songListName, type Song } from '@/services/db/songs';
import { loadStarter } from '@/services/songStarter';
import { readYouTubeClip, VideoError } from '@/services/youtubeVideo';
import { FANCAMS } from '@/utils/fancams';
import { clipOwner, hasFootage, titleKey } from '@/utils/footage';
import { sizeText, youtubeClipId, type SongClip } from '@/utils/songClips';
import { songArt } from '@/utils/songStarter';

const COVER = 44;

function linkProblem(error: unknown): string {
  if (!(error instanceof VideoError)) return 'The video could not be saved. Try again.';
  switch (error.code) {
    case 'offline':
      return 'No connection. Try again when you’re online.';
    case 'timeout':
      return 'YouTube took too long. Try again.';
    case 'not-allowed':
      return 'YouTube doesn’t let this video play in apps. Try another.';
    case 'not-found':
      return 'Video not found. Check the link.';
  }
}

const cardSong = (song: Song | undefined, name: string): CardSong =>
  song
    ? { slug: String(song.id), artist: song.artist, title: song.title, videoId: song.videoId, ...songArt(loadStarter(), song) }
    : { slug: 'none', artist: '', title: name, videoId: null, coverId: null, still: true };

/** One song's videos for Reels (docs/songs.md 20): add one from Photos or YouTube, and what the app has for it. */
export default function ReelSongScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ lrclibId: string }>();
  const lrclibId = Number(params.lrclibId);
  const [state, setState] = useState<{ song: Song | undefined; clips: SongClip[] } | 'failed' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);
  const [busy, setBusy] = useState<'photos' | 'link' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { hidden, toggle } = useHiddenClips();

  const reload = useCallback(async () => {
    try {
      const [songs, clips] = await Promise.all([listSongs(), getSongClips()]);
      setState({ song: songs.find((s) => s.lrclibId === lrclibId), clips: clips.filter((c) => c.lrclibId === lrclibId) });
    } catch {
      setState('failed');
    }
  }, [lrclibId]);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  if (state === null) return <LoadingView />;
  if (state === 'failed') return <ErrorView text="Could not read the videos." onRetry={() => void reload()} />;
  const { song, clips } = state;
  const name = song ? songListName(song) : (clips[0]?.songTitle ?? '');
  const card = cardSong(song, name);
  const appClips = song && card.still && hasFootage(song) ? FANCAMS.filter((c) => c.song && titleKey('', c.song) === titleKey(song.artist, song.title)) : [];
  const open = clips.find((c) => c.id === openId) ?? null;

  /** Picks a video and stores it with `keep`, which gives the clip's id; its sheet opens, showing how it looks. */
  const fromPhotos = async (keep: (video: PickedVideo) => Promise<string>) => {
    setBusy('photos');
    try {
      const video = await pickVideo();
      if (!video) return;
      const id = await keep(video);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await reload();
      setOpenId(id);
    } catch {
      Alert.alert('The video could not be added', 'Check the phone’s free space, and your connection if the video is in iCloud. Then try again.');
      await reload();
    } finally {
      setBusy(null);
    }
  };

  const fromLink = async (videoId: string | null) => {
    if (!videoId) return;
    setBusy('link');
    setProblem(null);
    try {
      const { title, width, height } = await readYouTubeClip(videoId);
      const clip = { id: youtubeClipId(lrclibId, videoId), lrclibId, songTitle: name, name: title, videoId, file: null, width, height, fill: false, addedAt: new Date().toISOString() };
      await addSongClips({ songClips: [clip] });
      setLinking(false);
      await reload();
    } catch (error) {
      setProblem(linkProblem(error));
    } finally {
      setBusy(null);
    }
  };

  /** What a button of the open clip's sheet did. */
  const change = async (task: () => Promise<void> | void) => {
    try {
      await task();
    } catch {
      Alert.alert('That didn’t work', 'Nothing else was changed. Try again.');
    }
    await reload();
  };

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: song?.title || name || 'Videos' }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Section
          title="Your videos"
          action={
            <InfoButton
              title="Your videos"
              text={[
                'They play, without their sound, in place of any other picture of this song. With several, Reels takes turns.',
                'A video from Photos is made 1080p at most and placed by itself: a vertical one from the top, any other in the middle, never cut.',
              ]}
            />
          }
        >
          {clips.length === 0 ? <Text style={[styles.note, { color: colors.textSecondary }]}>None yet.</Text> : null}
          {clips.map((clip) => {
            const bytes = clip.videoId ? null : clipBytes(clip);
            return (
              <ListRow
                key={clip.id}
                title={clip.name || 'Video'}
                detail={clip.videoId ? 'YouTube' : bytes === null ? 'Not on this phone' : `On this phone · ${sizeText(bytes)}`}
                leading={<AlbumCover videoId={clip.videoId} side={COVER} colors={colors} />}
                onPress={() => setOpenId(clip.id)}
              />
            );
          })}
        </Section>
        {appClips.length > 0 ? (
          <Section title="App’s clips" action={<InfoButton title="App’s clips" text="Clips of this song. They play while the song has no video of yours; turned off, they play with no song." />}>
            {appClips.map((clip) => (
              <AppClipRow key={clip.id} clip={clip} title={clipOwner(clip.who)} on={!hidden.has(clip.id)} onToggle={(on) => toggle(clip.id, on)} />
            ))}
          </Section>
        ) : null}
        {song ? <ListRow title="Play in Reels" onPress={() => router.push({ pathname: '/reels', params: { songId: String(song.id) } })} last /> : null}
      </ScrollView>
      <ActionBar
        secondary={
          <FilledButton
            label="YouTube link"
            variant="plain"
            disabled={busy !== null}
            onPress={() => {
              setProblem(null);
              setLinking(true);
            }}
          />
        }
      >
        <FilledButton
          label={busy === 'photos' ? 'Adding…' : 'Add video'}
          icon={Plus}
          disabled={busy !== null}
          onPress={() => void fromPhotos((video) => addOwnClip({ lrclibId, songTitle: name }, video))}
        />
      </ActionBar>

      <ClipSheet
        clip={open}
        bytes={open ? clipBytes(open) : null}
        song={card}
        onClose={() => setOpenId(null)}
        onFill={(fill) => open && void change(() => setClipFill(open.id, fill))}
        onPutBack={(clip) =>
          void fromPhotos(async (video) => {
            await putBackClip(clip, video);
            return clip.id;
          })
        }
        onDrop={(clip) => void change(() => dropClipFile(clip))}
        onDelete={(clip) => {
          setOpenId(null);
          void change(() => deleteClip(clip));
        }}
      />
      <BottomSheet visible={linking} title="YouTube link" onClose={() => setLinking(false)}>
        <View style={styles.sheet}>
          <VideoLinkForm bare busy={busy !== null} onSave={(videoId) => void fromLink(videoId)} />
          {problem ? (
            <Text style={[styles.note, { color: colors.amberText }]} accessibilityLiveRegion="polite">
              {problem}
            </Text>
          ) : null}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  note: {
    ...TextStyles.rowDetail,
  },
  sheet: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
  },
});
