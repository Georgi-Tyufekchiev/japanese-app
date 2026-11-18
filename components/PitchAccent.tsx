import { StyleSheet, Text, View } from 'react-native';

import { Fonts, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { PITCH_NAMES, pitchPattern } from '@/utils/pitch';

interface PitchAccentProps {
  reading: string;
  /** Downstep positions, most common first (Word.pitch). */
  accents: number[];
  fontSize?: number;
  /** Show the pattern's name (平板 flat …) next to it. */
  showName?: boolean;
}

/**
 * The reading with a line over the high morae and a tick where the pitch drops, plus a faint が for the
 * particle after it (flat words keep it high; 尾高 words drop onto it).
 */
export function PitchAccent({ reading, accents, fontSize = Type.lg, showName = true }: PitchAccentProps) {
  const { colors } = useTheme();
  if (accents.length === 0) return null;
  const pattern = pitchPattern(reading, accents[0]);
  const line = colors.indigo;
  const name = PITCH_NAMES[pattern.name];
  const others = accents.slice(1);

  return (
    <View style={styles.row} accessible accessibilityLabel={`Pitch accent: ${name.english}`}>
      <View style={styles.morae}>
        {pattern.morae.map((mora, i) => (
          <Text
            key={i}
            style={[
              styles.mora,
              {
                fontSize,
                color: colors.text,
                borderTopColor: pattern.high[i] ? line : 'transparent',
                borderRightColor: pattern.dropAfter === i ? line : 'transparent',
              },
            ]}
          >
            {mora}
          </Text>
        ))}
        <Text
          style={[
            styles.mora,
            styles.particle,
            { fontSize, color: colors.textSecondary, borderTopColor: pattern.particleHigh ? line : 'transparent' },
          ]}
        >
          が
        </Text>
      </View>
      {showName ? (
        <Text style={[styles.name, { color: colors.textSecondary }]}>
          {name.japanese} · {name.english}
          {others.length > 0 ? ` · also [${others.join(', ')}]` : ''}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: 10,
    rowGap: 2,
  },
  morae: {
    flexDirection: 'row',
  },
  mora: {
    fontFamily: Fonts.ui,
    borderTopWidth: 2,
    borderRightWidth: 2,
    paddingTop: 2,
    paddingHorizontal: 1,
  },
  particle: {
    opacity: 0.6,
    borderRightWidth: 0,
  },
  name: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
});
