import { ChevronRight, RotateCcw } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import type { Cue } from '@/utils/reelsCues';

import { R, Scrim } from './palette';
import { SHARED } from './shared';

/** A first-time cue over the line (docs/songs.md 13.10). The ending and Replay do what they name. */
export function CuePill({ cue, onBreakdown, onReplay }: { cue: Cue; onBreakdown: () => void; onReplay: () => void }) {
  if (cue.kind === 'breakdown') {
    const { name, meaning } = cue.ending;
    return (
      <Pressable onPress={onBreakdown} accessibilityRole="button" accessibilityLabel={`Breakdown: ${name}, ${meaning}`} style={({ pressed }) => [styles.pill, pressed && SHARED.pressed]}>
        <Text style={styles.text} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {name}
          <Text style={styles.meaning}>{`  ${meaning}`}</Text>
        </Text>
        <ChevronRight size={IconSize.sm} color={R.amberText} />
      </Pressable>
    );
  }
  if (cue.kind === 'replay') {
    return (
      <Pressable onPress={onReplay} accessibilityRole="button" style={({ pressed }) => [styles.pill, pressed && SHARED.pressed]}>
        <RotateCcw size={IconSize.sm} color={R.amberText} />
        <Text style={styles.text} maxFontSizeMultiplier={1.2}>
          Hear it again
        </Text>
      </Pressable>
    );
  }
  // With VoiceOver a double tap is every tap: the word's panel has Save.
  const unspoken = cue.kind === 'save';
  return (
    <View style={styles.pill} accessible={!unspoken} accessibilityElementsHidden={unspoken} importantForAccessibility={unspoken ? 'no-hide-descendants' : 'auto'}>
      <Text style={styles.text} maxFontSizeMultiplier={1.2}>
        {cue.kind === 'tap' ? 'Tap a word' : 'Tap twice to save'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    maxWidth: '100%',
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Scrim.glass,
  },
  text: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontWeight: '600',
    fontSize: Type.note,
    color: R.amberText,
  },
  meaning: {
    fontWeight: '400',
    color: R.text,
  },
});
