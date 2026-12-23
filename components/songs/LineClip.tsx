import { Play, Square } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { ensureAudioMode, stopSpeaking } from '@/utils/speech';

import { YouTubePlayer, type YouTubePlayerHandle } from './YouTubePlayer';

interface LineClipProps {
  videoId: string;
  /** On the video's clock. */
  startMs: number;
  endMs: number;
}

/** Louder than the games' background volume: the line is what the learner asked to hear. */
const VOLUME = 60;

/**
 * "Play the line" on a flashcard: the moment of the video a saved line is from, in a small player that opens with the first
 * tap and stops at the line's end. Nothing is loaded before the tap, so a review costs no data by itself.
 */
export function LineClip({ videoId, startMs, endMs }: LineClipProps) {
  const { colors } = useTheme();
  const player = useRef<YouTubePlayerHandle>(null);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [state, setState] = useState<'closed' | 'playing' | 'stopped' | 'failed'>('closed');
  const [width, setWidth] = useState(0);
  const wanted = useRef(false);
  /** One load a tap: with some players the page is new after a load and says "ready" again. */
  const sent = useRef(false);

  const clearStop = () => {
    if (stopTimer.current) clearTimeout(stopTimer.current);
    stopTimer.current = null;
  };
  useEffect(() => clearStop, []);

  const start = () => {
    clearStop();
    sent.current = true;
    player.current?.load(videoId, startMs / 1000);
  };
  const stop = () => {
    wanted.current = false;
    clearStop();
    player.current?.pause();
    setState('stopped');
  };
  const onPress = () => {
    if (state === 'playing') return stop();
    wanted.current = true;
    sent.current = false;
    void stopSpeaking();
    void ensureAudioMode();
    setState('playing');
    if (state === 'stopped') start();
  };
  const onTime = (ms: number) => {
    if (!wanted.current) return;
    clearStop();
    // A report from before the seek landed says nothing about the end.
    if (ms < startMs - 1500 || ms > endMs + 5000) return;
    stopTimer.current = setTimeout(stop, Math.max(0, endMs - ms));
  };
  const onLayout = (event: LayoutChangeEvent) => setWidth(Math.round(event.nativeEvent.layout.width));

  const playing = state === 'playing';
  const Icon = playing ? Square : Play;
  return (
    <View style={styles.box} onLayout={onLayout}>
      {state === 'failed' ? (
        <Text style={[styles.label, { color: colors.textSecondary }]}>The video does not play here</Text>
      ) : (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={playing ? 'Stop' : 'Play the line'}
          style={({ pressed }) => [styles.button, { borderColor: colors.indigo, opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Icon color={colors.indigo} size={IconSize.sm} />
          <Text style={[styles.label, { color: colors.indigoText }]}>{playing ? 'Stop' : 'Play the line'}</Text>
        </Pressable>
      )}
      {state !== 'closed' && state !== 'failed' && width > 0 ? (
        <YouTubePlayer
          ref={player}
          videoId={videoId}
          startVolume={VOLUME}
          style={{ width, height: Math.round((width * 9) / 16), borderRadius: Radius.md }}
          onReady={() => {
            if (wanted.current && !sent.current) start();
          }}
          onTime={onTime}
          onError={() => {
            clearStop();
            wanted.current = false;
            setState('failed');
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  button: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  label: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
  },
});
