import { Captions, Heart, ListPlus, ListTree, RotateCcw, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';

import { R, TEXT_SHADOW } from './palette';
import { SHARED } from './shared';

interface RailButtonProps {
  Icon: LucideIcon;
  label: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  /** What VoiceOver says; the label when omitted. */
  accessibilityLabel?: string;
  tint?: string;
  /** The icon filled with its colour: what is on. */
  filled?: boolean;
}

function RailButton({ Icon, label, onPress, active, disabled, accessibilityLabel, tint, filled }: RailButtonProps) {
  // Indigo is the one "on"; the other buttons are plain light icons over the picture.
  const color = tint ?? (active ? R.indigoText : R.text);
  return (
    <Pressable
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
  savedAll: boolean;
  /** Nothing to save and nothing to take back on this line. */
  saveAllDisabled: boolean;
  onSaveAll: () => void;
  onReplay: () => void;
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
});
