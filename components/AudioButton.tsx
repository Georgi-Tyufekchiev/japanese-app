import { Volume2 } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { IconSize, PRESSED_OPACITY, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { speakJapanese, speakableReading } from '@/utils/speech';

interface AudioButtonProps {
  /** Kana reading or Japanese text; dictionary notation (は.れる, -び) is cleaned before speaking. */
  text: string;
  size?: number;
  /** Accessibility label override; defaults to "Pronounce <text>". */
  label?: string;
  /** Make the button itself this many points square (44 for a touch target) instead of extending it with hitSlop, for rows of buttons. */
  box?: number;
}

/** Speaks Japanese with the system ja-JP voice; plays even when the iPhone is switched to silent. */
export function AudioButton({ text, size = IconSize.lg, label, box }: AudioButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => void speakJapanese(speakableReading(text))}
      hitSlop={box ? 0 : 10}
      accessibilityRole="button"
      accessibilityLabel={label ?? `Pronounce ${text}`}
      style={({ pressed }) => [
        styles.button,
        box ? { width: box, height: box, padding: 0, alignItems: 'center', justifyContent: 'center' } : null,
        { opacity: pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <Volume2 color={colors.indigo} size={size} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    padding: Spacing.xs,
  },
});
