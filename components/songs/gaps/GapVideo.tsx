import type { RefObject } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { YouTubePlayer, type PlayerState, type YouTubePlayerHandle } from '@/components/songs/YouTubePlayer';
import { Fonts } from '@/constants/theme';

import { Pop, type PopData } from './GapFx';
import { Game, R } from './palette';
import { VideoCover } from './VideoCover';

interface VideoProps {
  playerRef: RefObject<YouTubePlayerHandle | null>;
  videoId: string;
  width: number;
  height: number;
  startVolume: number;
  ready: boolean;
  playing: boolean;
  /** The gaps are over: the band is gone, the player stays. */
  away: boolean;
  /** 3, 2, 1; 0: none. */
  countdown: number;
  pops: readonly PopData[];
  onPopDone: (id: number) => void;
  reduceMotion: boolean;
  onReady: () => void;
  onTime: (ms: number) => void;
  onState: (state: PlayerState) => void;
  onError: (code: number) => void;
  onDuration: (sec: number) => void;
}

/** The video band: the player under our own cover, the loading mark, the countdown and the judgements. */
export function GapVideo({
  playerRef,
  videoId,
  width,
  height,
  startVolume,
  ready,
  playing,
  away,
  countdown,
  pops,
  onPopDone,
  reduceMotion,
  onReady,
  onTime,
  onState,
  onError,
  onDuration,
}: VideoProps) {
  return (
    <View style={[styles.video, { height }, away && styles.videoAway]}>
      <YouTubePlayer
        ref={playerRef}
        videoId={videoId}
        startVolume={startVolume}
        style={{ width, height }}
        onReady={onReady}
        onTime={onTime}
        onState={onState}
        onError={onError}
        onDuration={onDuration}
      />
      <VideoCover videoId={videoId} width={width} height={height} shown={!ready || !playing} reduceMotion={reduceMotion} />
      {!ready ? (
        <View style={styles.veil} accessibilityLabel="Loading the video">
          <ActivityIndicator color={R.textSecondary} />
        </View>
      ) : null}
      {countdown > 0 ? (
        <View style={styles.veil} accessibilityLiveRegion="assertive" accessibilityLabel={String(countdown)}>
          <Text style={styles.countdown}>{countdown}</Text>
        </View>
      ) : null}
      {/* The judgement pops over the video, never over the lyrics. */}
      {pops.map((pop) => (
        <Pop key={pop.id} pop={pop} reduceMotion={reduceMotion} onDone={onPopDone} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  video: {
    backgroundColor: '#000', // the video's own black while it loads
    overflow: 'hidden',
  },
  veil: {
    ...(StyleSheet.absoluteFill as object),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Game.veil,
  },
  countdown: {
    fontFamily: Fonts.uiBold,
    fontSize: 96,
    color: R.text,
  },
  videoAway: {
    display: 'none',
  },
});
