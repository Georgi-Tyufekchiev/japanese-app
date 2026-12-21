import { BookMarked, Captions, Clock, Languages, ListPlus, RotateCcw, Volume2, VolumeX, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState, type ElementRef, type Ref } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';

import { Gradient } from './Gradient';
import { R, RAIL_ZONE, TEXT_SHADOW } from './palette';

/** What a ref to a Pressable holds (React Native's own type for the host node). */
export type PressableNode = ElementRef<typeof Pressable>;

interface RailButtonProps {
  Icon: LucideIcon;
  label: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  badge?: number;
  /** Changes each time the badge should bump (a word landed). */
  bumpKey?: number;
  reduceMotion?: boolean;
  /** What VoiceOver says; the label when omitted. */
  accessibilityLabel?: string;
  buttonRef?: Ref<PressableNode>;
  tint?: string;
}

function RailButton({ Icon, label, onPress, active, disabled, badge, bumpKey, reduceMotion, accessibilityLabel, buttonRef, tint }: RailButtonProps) {
  const [scale] = useState(() => new Animated.Value(1));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduceMotion) return;
    scale.setValue(1);
    Animated.sequence([
      Animated.timing(scale, { toValue: 1.25, duration: 120, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [bumpKey, reduceMotion, scale]);
  const color = tint ?? (active ? R.amberText : R.text);
  return (
    <Pressable
      ref={buttonRef}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled, selected: !!active }}
      style={({ pressed }) => [styles.button, disabled ? styles.off : pressed && styles.pressed]}
    >
      <View style={styles.iconShadow}>
        <Icon size={IconSize.lg} color={color} strokeWidth={2} />
      </View>
      <Text style={[styles.label, { color }]} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
      {badge ? (
        <Animated.View style={[styles.badge, { transform: [{ scale }] }]}>
          <Text style={styles.badgeText}>{badge}</Text>
        </Animated.View>
      ) : null}
    </Pressable>
  );
}

/** What the card on screen is: a question not answered yet has only Replay, Timing and Sound; a line (or an opened question) has them all. */
export type RailMode = 'line' | 'quiz';

interface RailProps {
  mode: RailMode;
  bottomInset: number;
  explain: boolean;
  onExplain: () => void;
  /** Some song has a translation: the EN switch shows. */
  hasTranslation: boolean;
  /** The EN switch is on: lines show their translation. */
  translation: boolean;
  onTranslation: () => void;
  wordsCount: number;
  wordsBump: number;
  wordsRef: Ref<PressableNode>;
  onWords: () => void;
  savedAll: boolean;
  /** Nothing to save and nothing to take back on this line. */
  saveAllDisabled: boolean;
  onSaveAll: () => void;
  onReplay: () => void;
  onTiming: () => void;
  muted: boolean;
  onSound: () => void;
  reduceMotion: boolean;
}

/** The right-hand column of buttons: white icons with a shadow, over a dark scrim on the right edge. */
export function Rail(props: RailProps) {
  return (
    <>
      <Gradient
        id="rail-scrim"
        from={[0, 0]}
        to={[1, 0]}
        stops={[
          // Dark enough under the labels that white, amber and sage stay readable over a white frame.
          { offset: 0, color: '#000000', opacity: 0 },
          { offset: 0.35, color: '#000000', opacity: 0.62 },
          { offset: 1, color: '#000000', opacity: 0.72 },
        ]}
        style={styles.scrim}
      />
      <View style={[styles.rail, { bottom: props.bottomInset + 76 }]} pointerEvents="box-none">
        {props.mode !== 'quiz' ? (
          <>
            <RailButton
              Icon={Languages}
              label="Explain"
              onPress={props.onExplain}
              active={props.explain}
              accessibilityLabel={props.explain ? 'Explain, on' : 'Explain'}
            />
            {props.hasTranslation ? (
              <RailButton
                Icon={Captions}
                label="EN"
                onPress={props.onTranslation}
                active={props.translation}
                accessibilityLabel={props.translation ? 'English translation, on' : 'English translation, off'}
              />
            ) : null}
            <RailButton
              Icon={BookMarked}
              label="Words"
              onPress={props.onWords}
              badge={props.wordsCount}
              bumpKey={props.wordsBump}
              reduceMotion={props.reduceMotion}
              buttonRef={props.wordsRef}
              accessibilityLabel={props.wordsCount > 0 ? `Words, ${props.wordsCount} saved` : 'Words'}
            />
            <RailButton
              Icon={ListPlus}
              label={props.savedAll ? 'Saved all' : 'Save all'}
              onPress={props.onSaveAll}
              active={false}
              disabled={props.saveAllDisabled}
              tint={props.savedAll ? R.sageText : undefined}
              accessibilityLabel={props.savedAll ? 'Saved all, tap to take back' : 'Save all new words'}
            />
          </>
        ) : null}
        <RailButton Icon={RotateCcw} label="Replay" onPress={props.onReplay} />
        <RailButton Icon={Clock} label="Timing" onPress={props.onTiming} />
        <RailButton
          Icon={props.muted ? VolumeX : Volume2}
          label={props.muted ? 'Muted' : 'Sound'}
          onPress={props.onSound}
          accessibilityLabel={props.muted ? 'Sound off, tap to turn on' : 'Sound on, tap to turn off'}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  scrim: {
    left: undefined,
    right: 0,
    width: RAIL_ZONE + 24,
  },
  rail: {
    position: 'absolute',
    right: Spacing.sm,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 52,
    minHeight: 48,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  off: {
    opacity: 0.4,
  },
  iconShadow: {
    shadowColor: '#000000',
    shadowOpacity: 0.9,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  label: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xs,
    ...TEXT_SHADOW,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: 2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: Spacing.xs,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: R.sageFill,
  },
  badgeText: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xs,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
    color: R.onSolid,
  },
});
