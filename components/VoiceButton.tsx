import * as Haptics from 'expo-haptics';
import { Mic, Square } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Linking, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { SquishPressable, useReducedMotion } from '@/components/Motion';
import { Fonts, IconSize, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { useVoiceLevel } from '@/hooks/useVoiceLevel';
import { stopSpeaking } from '@/utils/speech';

/**
 * The one microphone control (docs/speaking.md 5.2): an outline circle with a mic (Ready), an indigo fill with a ring
 * that follows the input level (Listening), the same circle with a spinner after 300 ms (Working), back to Ready with
 * the result announced (Done), and, when the microphone isn't allowed, nothing on a card or one line and Open Settings
 * on a speaking screen (Not allowed). Tap to start, tap to stop (when the caller can stop), silence stops too.
 * Indigo only: nothing here is graded, so never sage or vermilion.
 */

export type VoiceButtonState = 'ready' | 'listening' | 'working' | 'blocked';

/** 64 pt where it is the screen's primary control, 44 pt on a card. */
export const VOICE_BUTTON_SIZE = { primary: 64, card: 44 } as const;

/** How far the ring grows at full loudness, and where it rests without a level (or under Reduce Motion). */
const RING_GROWTH = 0.35;
const RING_STILL = 1.15;
/** The spinner waits this long, so a quick answer never flashes one. */
const SPINNER_DELAY_MS = 300;
const GLYPH_MS = 150;
/** At most this long waiting for VoiceOver to finish speaking before listening starts. */
const ANNOUNCEMENT_WAIT_MS = 2000;

interface VoiceButtonProps {
  state: VoiceButtonState;
  /** Tap in Ready: start recording or listening (speech is stopped first, and VoiceOver has finished). */
  onStart: () => void;
  /** Tap while listening; without it, listening ends on silence alone. */
  onStop?: () => void;
  size?: 'primary' | 'card';
  /** The input level while listening, 0 to 1; left out, the ring follows the microphone (`useVoiceLevel`); null keeps it still. */
  level?: number | null;
  /** The result, announced to VoiceOver when it changes (the caller shows it below). */
  result?: string | null;
  disabled?: boolean;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Says `text` with VoiceOver and resolves once it has been spoken, so the microphone doesn't record it. */
function announceAndWait(text: string): Promise<void> {
  return new Promise((resolve) => {
    const sub = AccessibilityInfo.addEventListener('announcementFinished', done);
    const timer = setTimeout(done, ANNOUNCEMENT_WAIT_MS);
    function done() {
      sub.remove();
      clearTimeout(timer);
      resolve();
    }
    AccessibilityInfo.announceForAccessibility(text);
  });
}

export function VoiceButton({ state, onStart, onStop, size = 'primary', level: given, result = null, disabled = false }: VoiceButtonProps) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const box = VOICE_BUTTON_SIZE[size];
  const listening = state === 'listening';
  const live = useVoiceLevel(listening && given === undefined && !reduced);
  const level = given === undefined ? live : given;
  const [glyph] = useState(() => new Animated.Value(0));
  const [ring] = useState(() => new Animated.Value(RING_STILL));
  const [seconds, setSeconds] = useState(0);
  const [spinner, setSpinner] = useState(false);
  const starting = useRef(false);

  // Mic to stop: a cross-fade with scale 0.25 → 1 (at once under Reduce Motion).
  useEffect(() => {
    const animation = Animated.timing(glyph, { toValue: listening ? 1 : 0, duration: reduced ? 0 : GLYPH_MS, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [glyph, listening, reduced]);

  // The ring follows the level: a live meter, not a loop; still without a level or under Reduce Motion.
  useEffect(() => {
    const target = reduced || level === null ? RING_STILL : 1 + RING_GROWTH * Math.max(0, Math.min(1, level));
    const animation = Animated.timing(ring, { toValue: target, duration: reduced ? 0 : 80, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [ring, level, reduced]);

  // The elapsed time while listening, for VoiceOver (and on screen under Reduce Motion).
  useEffect(() => {
    if (!listening) return;
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => {
      clearInterval(timer);
      setSeconds(0);
    };
  }, [listening]);

  useEffect(() => {
    if (state !== 'working') return;
    const timer = setTimeout(() => setSpinner(true), SPINNER_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setSpinner(false);
    };
  }, [state]);

  useEffect(() => {
    if (result) AccessibilityInfo.announceForAccessibility(result);
  }, [result]);

  if (state === 'blocked') {
    if (size === 'card') return null;
    return (
      <View style={styles.blocked}>
        <Text style={[styles.line, { color: colors.textSecondary }]}>Microphone not allowed</Text>
        <FilledButton label="Open Settings" variant="outline" size="small" onPress={() => void Linking.openSettings()} />
      </View>
    );
  }

  const start = async () => {
    if (starting.current) return;
    starting.current = true;
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      await stopSpeaking();
      if (await AccessibilityInfo.isScreenReaderEnabled().catch(() => false)) await announceAndWait('Recording');
      onStart();
    } finally {
      starting.current = false;
    }
  };

  const pressable = !disabled && (state === 'ready' || (listening && onStop !== undefined));
  const label = listening ? `Recording, ${clock(seconds)}` : state === 'working' ? 'Listening to you' : 'Record';
  const filled = listening;
  const icon = size === 'primary' ? IconSize.lg : IconSize.md;
  const stop = size === 'primary' ? IconSize.md : IconSize.sm;
  const fade = (from: number, to: number) => glyph.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const frame = box * (1 + RING_GROWTH) + Spacing.sm;

  return (
    <View style={styles.column}>
      <View style={{ width: frame, height: frame, alignItems: 'center', justifyContent: 'center' }}>
        {listening ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.ring, { width: box, height: box, borderRadius: box / 2, borderColor: colors.indigo, transform: [{ scale: ring }] }]}
          />
        ) : null}
        <SquishPressable
          onPress={() => (listening ? onStop?.() : void start())}
          disabled={!pressable}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled: !pressable, busy: state === 'working' }}
          style={[
            styles.circle,
            {
              width: box,
              height: box,
              borderRadius: box / 2,
              borderColor: filled ? colors.indigoFill : colors.indigo,
              backgroundColor: filled ? colors.indigoFill : 'transparent',
              opacity: disabled ? 0.45 : 1,
            },
          ]}
        >
          {state === 'working' ? (
            spinner ? <ActivityIndicator color={colors.indigo} /> : null
          ) : (
            <>
              <Animated.View style={[styles.glyph, { opacity: fade(1, 0), transform: [{ scale: fade(1, 0.25) }] }]}>
                <Mic color={colors.indigo} size={icon} />
              </Animated.View>
              <Animated.View style={[styles.glyph, { opacity: glyph, transform: [{ scale: fade(0.25, 1) }] }]}>
                <Square color={colors.onSolid} fill={colors.onSolid} size={stop} />
              </Animated.View>
            </>
          )}
        </SquishPressable>
      </View>
      {reduced && size === 'primary' ? (
        <Text style={[styles.line, styles.timer, { color: colors.textSecondary }]} importantForAccessibility="no" accessibilityElementsHidden>
          {listening ? `Recording ${clock(seconds)}` : ' '}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  column: {
    alignItems: 'center',
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  ring: {
    position: 'absolute',
    borderWidth: 1.5,
  },
  glyph: {
    position: 'absolute',
  },
  blocked: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  line: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  timer: {
    fontVariant: ['tabular-nums'],
  },
});
