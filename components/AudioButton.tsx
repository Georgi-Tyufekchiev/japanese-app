import { Volume2 } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/hooks/useTheme';
import { speakJapanese, speakableReading } from '@/utils/speech';

interface AudioButtonProps {
  /** Kana reading or Japanese text; dictionary notation (は.れる, -び) is cleaned before speaking. */
  text: string;
  size?: number;
  /** Accessibility label override; defaults to "Pronounce <text>". */
  label?: string;
}

/** Speaks Japanese with the system ja-JP voice; plays even when the iPhone is switched to silent. */
export function AudioButton({ text, size = 22, label }: AudioButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => void speakJapanese(speakableReading(text))}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label ?? `Pronounce ${text}`}
      style={({ pressed }) => [styles.button, { opacity: pressed ? 0.5 : 1 }]}
    >
      <Volume2 color={colors.indigo} size={size} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    padding: 4,
  },
});
