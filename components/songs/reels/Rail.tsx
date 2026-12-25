import { BookMarked, Captions, Heart, ListPlus, ListTree, RotateCcw, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState, type ElementRef, type Ref } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';

import { R, TEXT_SHADOW } from './palette';
import { SHARED } from './shared';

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
  /** The icon filled with its colour: what is on. */
  filled?: boolean;
}

function RailButton({ Icon, label, onPress, active, disabled, badge, bumpKey, reduceMotion, accessibilityLabel, buttonRef, tint, filled }: RailButtonProps) {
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
  // Indigo is the one "on"; the other buttons are plain light icons over the picture.
  const color = tint ?? (active ? R.indigoText : R.text);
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
      <View style={SHARED.iconShadow}>
        <Icon size={IconSize.lg} color={color} strokeWidth={2} fill={filled ? color : 'none'} />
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

/** What the card on screen is: a question not answered yet has only Replay; a line (or an opened question) has them all. */
export type RailMode = 'line' | 'quiz';

interface RailProps {
  mode: RailMode;
  /** The word panel is open over it. */
  hidden: boolean;
  bottomInset: number;
  onBreakdown: () => void;
  /** The line is in Saved lines; null while that is read. */
  liked: boolean | null;
  onLike: () => void;
  /** Some song has a translation: the EN switch shows. */
  hasTranslation: boolean;
  /** The EN switch is on: lines show their translation. */
  translation: boolean;
  /** The line on screen has English this card may show; without it the switch is dimmed. */
  translationHere: boolean;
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
  reduceMotion: boolean;
}

/** The right-hand column of buttons: what you do with this line, white over the picture. The screen's settings are under the gear. */
export function Rail(props: RailProps) {
  return (
    <View
      style={[styles.rail, { bottom: props.bottomInset + Spacing.md }, props.hidden && styles.hidden]}
      pointerEvents={props.hidden ? 'none' : 'box-none'}
      accessibilityElementsHidden={props.hidden}
      importantForAccessibility={props.hidden ? 'no-hide-descendants' : 'auto'}
    >
      {props.mode !== 'quiz' ? (
        <>
          <RailButton
            Icon={Heart}
            label={props.liked ? 'Liked' : 'Like'}
            onPress={props.onLike}
            disabled={props.liked === null}
            active={!!props.liked}
            filled={!!props.liked}
            accessibilityLabel={props.liked ? 'Liked, tap to take back' : 'Like line'}
          />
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
            disabled={props.saveAllDisabled}
            tint={props.savedAll ? R.sageText : undefined}
            accessibilityLabel={props.savedAll ? 'Saved all, tap to take back' : 'Save all new words'}
          />
          <RailButton
            Icon={ListTree}
            label="Breakdown"
            onPress={props.onBreakdown}
          />
          {props.hasTranslation ? (
            <RailButton
              Icon={Captions}
              label="EN"
              onPress={props.onTranslation}
              active={props.translationHere && props.translation}
              disabled={!props.translationHere}
              accessibilityLabel={!props.translationHere ? 'No English for this line' : props.translation ? 'English translation, on' : 'English translation, off'}
            />
          ) : null}
        </>
      ) : null}
      <RailButton Icon={RotateCcw} label="Replay" onPress={props.onReplay} />
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    position: 'absolute',
    right: Spacing.sm,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  hidden: {
    opacity: 0,
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    minWidth: 52,
    minHeight: 52,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  off: {
    opacity: 0.4,
  },
  label: {
    fontFamily: Fonts.latin,
    fontWeight: '600',
    fontSize: Type.xs,
    // room for the tails of y, p and g
    lineHeight: 16,
    ...TEXT_SHADOW,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: 2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: R.sageFill,
  },
  badgeText: {
    fontFamily: Fonts.latin,
    fontWeight: '600',
    fontSize: Type.xs,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
    color: R.onAccent,
  },
});
