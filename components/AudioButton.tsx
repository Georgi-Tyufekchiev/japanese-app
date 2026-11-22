import { Volume2 } from 'lucide-react-native';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { speakJapanese, speakableReading } from '@/utils/speech';

interface AudioButtonProps {
  /** Kana reading or Japanese text; dictionary notation (は.れる, -び) is cleaned before speaking. */
  text: string;
  size?: number;
  /** Accessibility label override; defaults to "Pronounce <text>" (or the caption). */
  label?: string;
  /** Make the button itself this many points square (44 for a touch target) instead of extending it with hitSlop, for rows of buttons. */
  box?: number;
  /** Plays something else instead of speaking `text` (Say it's model and the learner's take). */
  onPress?: () => void;
  /** A visible name beside the speaker ("Model", "Mine"); the button is then at least 44 high. */
  caption?: string;
  disabled?: boolean;
}

/** Speaks Japanese with the system ja-JP voice; plays even when the iPhone is switched to silent. */
export function AudioButton({ text, size = IconSize.lg, label, box, onPress, caption, disabled = false }: AudioButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress ?? (() => void speakJapanese(speakableReading(text)))}
      disabled={disabled}
      hitSlop={box || caption ? 0 : 10}
      accessibilityRole="button"
      accessibilityLabel={label ?? caption ?? `Pronounce ${text}`}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        box ? { width: box, height: box, padding: 0, alignItems: 'center', justifyContent: 'center' } : null,
        caption ? styles.captioned : null,
        { opacity: disabled ? 0.45 : pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <Volume2 color={colors.indigo} size={size} />
      {caption ? (
        <Text style={[styles.caption, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
          {caption}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    padding: Spacing.xs,
  },
  captioned: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing.sm,
  },
  caption: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
  },
});
