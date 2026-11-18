import { StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** A station's hanko (docs/journey.md): its name in vermilion, written top to bottom, the stamp a little askew. */
export function Hanko({ name, size = 64 }: { name: string; size?: number }) {
  const { colors } = useTheme();
  const chars = [...name];
  const fontSize = Math.min(size * 0.3, (size * 0.82) / chars.length);
  return (
    <View
      style={[
        styles.stamp,
        { width: size, height: size, borderRadius: size * 0.12, borderColor: colors.vermilion, backgroundColor: colors.surface },
      ]}
      accessible
      accessibilityLabel={`Hanko of ${name}`}
    >
      {chars.map((ch, i) => (
        // large text: the seal is red ink
        <Text key={i} style={{ fontFamily: Fonts.kanjiBold, fontSize, lineHeight: fontSize * 1.05, color: colors.vermilion }}>
          {ch}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stamp: {
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '8deg' }],
  },
});
