import { Pause, Play, RotateCcw } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { G, Path } from 'react-native-svg';

import { Fonts, IconSize, MaxScale, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { polylineLength } from '@/utils/ink';
import { samplePath } from '@/utils/strokeLabels';
import { strokeFractions, timelineDurationMs } from '@/utils/strokeTimeline';

export const PLAYBACK_SPEEDS = [0.5, 1, 2] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

export interface StrokePlayer {
  /** 0-1 per stroke; null while the player has not been started (nothing to draw). */
  fractions: number[] | null;
  playing: boolean;
  speed: PlaybackSpeed;
  /** Starts from the beginning if finished or never started, otherwise resumes. */
  toggle: () => void;
  restart: () => void;
  /** Clears the replay from the canvas. */
  stop: () => void;
  cycleSpeed: () => void;
}

/**
 * Sequential stroke-order replay clock for one kanji. `autoPlay` starts it on mount (e.g. the
 * Dashboard's kanji of the day drawing itself); remount with a new key to replay.
 */
export function useStrokePlayer(
  strokePaths: string[],
  { autoPlay = false, speed: initialSpeed = 1 }: { autoPlay?: boolean; speed?: PlaybackSpeed } = {},
): StrokePlayer {
  const lengths = useMemo(() => strokePaths.map((d) => polylineLength(samplePath(d))), [strokePaths]);
  const total = useMemo(() => timelineDurationMs(lengths), [lengths]);
  // Elapsed replay time at 1x; null = not started.
  const [elapsed, setElapsed] = useState<number | null>(autoPlay ? 0 : null);
  const [playing, setPlaying] = useState(autoPlay);
  const [speed, setSpeed] = useState<PlaybackSpeed>(initialSpeed);
  const elapsedRef = useRef(0);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      elapsedRef.current = Math.min(total, elapsedRef.current + (now - last) * speed);
      last = now;
      setElapsed(elapsedRef.current);
      if (elapsedRef.current >= total) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, total]);

  const restart = useCallback(() => {
    elapsedRef.current = 0;
    setElapsed(0);
    setPlaying(true);
  }, []);

  const toggle = useCallback(() => {
    if (playing) {
      setPlaying(false);
    } else if (elapsed === null || elapsedRef.current >= total) {
      restart();
    } else {
      setPlaying(true);
    }
  }, [playing, elapsed, total, restart]);

  const stop = useCallback(() => {
    setPlaying(false);
    elapsedRef.current = 0;
    setElapsed(null);
  }, []);

  const cycleSpeed = useCallback(
    () => setSpeed((s) => PLAYBACK_SPEEDS[(PLAYBACK_SPEEDS.indexOf(s) + 1) % PLAYBACK_SPEEDS.length]),
    [],
  );

  return {
    fractions: elapsed === null ? null : strokeFractions(lengths, elapsed),
    playing,
    speed,
    toggle,
    restart,
    stop,
    cycleSpeed,
  };
}

interface StrokeAnimationLayerProps {
  strokePaths: string[];
  fractions: number[];
  color: string;
}

/** SVG group drawing each stroke up to its fraction, by sliding a dash along the path. */
export function StrokeAnimationLayer({ strokePaths, fractions, color }: StrokeAnimationLayerProps) {
  // Sampled lengths slightly underestimate curves; the margin keeps the dash from ending early.
  const lengths = useMemo(() => strokePaths.map((d) => polylineLength(samplePath(d)) * 1.05 + 1), [strokePaths]);
  return (
    <G>
      {strokePaths.map((d, index) => {
        const fraction = fractions[index] ?? 0;
        if (fraction <= 0) return null;
        const length = lengths[index];
        return (
          <Path
            key={index}
            d={d}
            stroke={color}
            strokeWidth={3.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            strokeDasharray={fraction >= 1 ? undefined : [length, length]}
            strokeDashoffset={fraction >= 1 ? undefined : length * (1 - fraction)}
          />
        );
      })}
    </G>
  );
}

/** Reference strokes as a single-colour layer: the ghost outline or the revealed answer. */
export function ReferenceLayer({ strokePaths, color, opacity = 1 }: { strokePaths: string[]; color: string; opacity?: number }) {
  return (
    <G opacity={opacity}>
      {strokePaths.map((d, index) => (
        <Path
          key={index}
          d={d}
          stroke={color}
          strokeWidth={3.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
    </G>
  );
}

interface StrokePlayerControlsProps {
  player: StrokePlayer;
  /** Called before any control acts, e.g. to record that a hint was used. */
  onUse?: () => void;
}

/** Play / pause, restart and speed (0.5x, 1x, 2x) for the stroke replay. */
export function StrokePlayerControls({ player, onUse }: StrokePlayerControlsProps) {
  const { colors } = useTheme();
  const act = (action: () => void) => () => {
    onUse?.();
    action();
  };
  return (
    <View style={[styles.controls, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Pressable
        onPress={act(player.toggle)}
        hitSlop={6}
        style={styles.control}
        accessibilityRole="button"
        accessibilityLabel={player.playing ? 'Pause stroke order' : 'Play stroke order'}
      >
        {player.playing ? (
          <Pause color={colors.indigo} size={IconSize.sm} />
        ) : (
          <Play color={colors.indigo} size={IconSize.sm} />
        )}
        <Text style={[styles.label, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
          Stroke order
        </Text>
      </Pressable>
      <Pressable
        onPress={act(player.restart)}
        hitSlop={6}
        style={styles.control}
        accessibilityRole="button"
        accessibilityLabel="Replay from the first stroke"
      >
        <RotateCcw color={colors.textSecondary} size={IconSize.sm} />
      </Pressable>
      <Pressable
        onPress={player.cycleSpeed}
        hitSlop={6}
        style={styles.control}
        accessibilityRole="button"
        accessibilityLabel={`Playback speed ${player.speed}x. Change speed`}
      >
        <Text style={[styles.speed, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.label}>
          {player.speed}×
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  control: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    // With the 6pt hitSlop each control answers in at least 48 x 48pt.
    minWidth: 36,
    minHeight: 36,
    paddingHorizontal: Spacing.md - 4,
    paddingVertical: Spacing.sm,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  speed: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    minWidth: 30,
    textAlign: 'center',
  },
});
