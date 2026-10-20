import * as Speech from 'expo-speech';
import { Volume2 } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/hooks/useTheme';

/** Speaks Japanese text with the system ja-JP voice. */
export function AudioButton({ text, size = 22 }: { text: string; size?: number }) {
  const { colors } = useTheme();

  const speak = () => {
    Speech.stop();
    Speech.speak(text, { language: 'ja-JP' });
  };

  return (
    <Pressable
      onPress={speak}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={`Pronounce ${text}`}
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
