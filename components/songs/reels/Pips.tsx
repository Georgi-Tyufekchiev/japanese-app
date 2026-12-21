import { StyleSheet, View } from 'react-native';

import { MEETS_MAX } from '@/utils/reelsFeed';

import { R } from './palette';

/** The three pips of a saved word: one more is filled each time its line plays to the end again. */
export function Pips({ count }: { count: number }) {
  const n = Math.max(0, Math.min(MEETS_MAX, count));
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel={`${n} of ${MEETS_MAX} meetings`}>
      {Array.from({ length: MEETS_MAX }, (_, i) => (
        <View key={i} style={[styles.pip, i < n && styles.on]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 8,
  },
  pip: {
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.6)',
  },
  on: {
    backgroundColor: R.sageText,
    borderColor: R.sageText,
  },
});
