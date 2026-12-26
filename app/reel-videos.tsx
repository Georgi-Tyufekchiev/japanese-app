import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { InfoButton } from '@/components/InfoButton';
import { ListRow } from '@/components/ListRow';
import { Section } from '@/components/Section';
import { SettingRow } from '@/components/SettingRow';
import { SongLead } from '@/components/songs/SongLead';
import { SongSections } from '@/components/songs/SongSections';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { clipBytes } from '@/services/clipFiles';
import { getHiddenClips, getSongClips } from '@/services/db/songClips';
import { listSongs, type Song } from '@/services/db/songs';
import { FANCAMS } from '@/utils/fancams';
import { clipsFact, sizeText, type SongClip } from '@/utils/songClips';

interface Loaded {
  songs: Song[];
  clips: SongClip[];
  /** Bytes on this phone by clip id; null: not here. */
  bytes: ReadonlyMap<string, number | null>;
  hidden: number;
}

async function load(): Promise<Loaded> {
  const [songs, clips, hidden] = await Promise.all([listSongs(), getSongClips(), getHiddenClips()]);
  return { songs, clips, bytes: new Map(clips.map((c) => [c.id, clipBytes(c)])), hidden: FANCAMS.filter((c) => hidden.has(c.id)).length };
}

/** The videos behind the songs in Reels (docs/songs.md 20), opened by holding Settings → Problem log. */
export default function ReelVideosScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [state, setState] = useState<Loaded | 'failed' | null>(null);
  const reload = useCallback(() => {
    load()
      .then(setState)
      .catch(() => setState('failed'));
  }, []);
  useFocusEffect(reload);

  const bySong = useMemo(() => {
    const map = new Map<number, SongClip[]>();
    if (state && state !== 'failed') for (const clip of state.clips) map.set(clip.lrclibId, [...(map.get(clip.lrclibId) ?? []), clip]);
    return map;
  }, [state]);

  if (state === null) return <LoadingView />;
  if (state === 'failed') return <ErrorView text="Could not read the videos." onRetry={reload} />;
  const { songs, bytes, hidden } = state;
  const open = (lrclibId: number) => router.push({ pathname: '/reel-song', params: { lrclibId: String(lrclibId) } } as unknown as Href);
  const known = new Set(songs.map((s) => s.lrclibId));
  const others = [...bySong].filter(([lrclibId]) => !known.has(lrclibId));
  const kept = [...bytes.values()].reduce<number>((sum, n) => sum + (n ?? 0), 0);
  if (songs.length === 0 && others.length === 0) return <EmptyView text="No songs yet." />;

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <SongSections
        songs={songs}
        idOf={(song) => song.id}
        header={
          <View style={styles.header}>
            <View>
              <SettingRow
                name="Your videos"
                info={[
                  'A video you add is copied into the app, so it plays offline. Photos keeps its own.',
                  'YouTube’s videos can’t be kept on the phone: they always need internet, and so does the song’s sound.',
                  'Backups keep which video goes with which song, but not the videos. After a new phone, choose them again.',
                  'They don’t sync to your other devices.',
                ]}
                divider
              >
                <InlineFact text={kept > 0 ? sizeText(kept) : 'None'} />
              </SettingRow>
              <ListRow title="App’s clips" value={`${FANCAMS.length - hidden} on`} onPress={() => router.push('/reel-clips' as Href)} />
            </View>
            {others.length > 0 ? (
              <Section
                title="Not in your songs"
                action={<InfoButton title="Not in your songs" text="Videos of songs you removed. They come back when you add the song again." />}
              >
                {others.map(([lrclibId, clips]) => (
                  <ListRow key={lrclibId} title={clips[0].songTitle || 'Song'} detail={clipsFact(clips, bytes)} onPress={() => open(lrclibId)} />
                ))}
              </Section>
            ) : null}
          </View>
        }
        renderSong={(song, place) => {
          const clips = bySong.get(song.lrclibId);
          return (
            <ListRow
              title={song.title}
              detail={[place.underHeader ? null : song.artist, clips ? clipsFact(clips, bytes) : null].filter(Boolean).join(' · ') || undefined}
              leading={<SongLead n={place.n} videoId={song.videoId} colors={colors} />}
              onPress={() => open(song.lrclibId)}
            />
          );
        }}
      />
    </View>
  );
}

function InlineFact({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Text style={[styles.fact, { color: colors.textSecondary }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  header: {
    gap: Spacing.lg,
  },
  fact: {
    ...TextStyles.rowDetail,
    fontVariant: ['tabular-nums'],
  },
});
