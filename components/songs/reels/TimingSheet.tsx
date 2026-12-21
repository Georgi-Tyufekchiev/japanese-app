import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { formatOffset, TIMING_STEP_MS } from '@/utils/reelsPlay';

import { R } from './palette';
import { Sheet } from './Sheet';

interface TimingSheetProps {
  songTitle: string;
  offsetMs: number;
  /** The song has a video to time against. */
  hasVideo: boolean;
  onNudge: (deltaMs: number) => void;
  onLineNow: () => void;
  onClose: () => void;
  bottomInset: number;
  reduceMotion: boolean;
}

/** Shifts the lyrics against the video: -0.5 s, +0.5 s, and "This line is now" (press when the line starts in the video). */
export function TimingSheet({ songTitle, offsetMs, hasVideo, onNudge, onLineNow, onClose, bottomInset, reduceMotion }: TimingSheetProps) {
  return (
    <Sheet title={`Timing · ${songTitle}`} onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion}>
      {hasVideo ? (
        <>
          <Text style={styles.offset} accessibilityLabel={`Timing ${formatOffset(offsetMs)}`}>
            {formatOffset(offsetMs)}
          </Text>
          <View style={styles.row}>
            <Pressable onPress={() => onNudge(-TIMING_STEP_MS)} accessibilityRole="button" accessibilityLabel="Earlier by half a second" style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
              <Text style={styles.stepLabel}>−0.5 s</Text>
            </Pressable>
            <Pressable onPress={() => onNudge(TIMING_STEP_MS)} accessibilityRole="button" accessibilityLabel="Later by half a second" style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
              <Text style={styles.stepLabel}>+0.5 s</Text>
            </Pressable>
          </View>
          <Pressable onPress={onLineNow} accessibilityRole="button" style={({ pressed }) => [styles.now, pressed && styles.pressed]}>
            <Text style={styles.nowLabel}>This line is now</Text>
          </Pressable>
        </>
      ) : (
        <Text style={styles.none}>This song has no video.</Text>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  offset: {
    textAlign: 'center',
    fontFamily: Fonts.uiBold,
    fontSize: Type.xxl,
    color: R.text,
    marginBottom: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  step: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: R.border,
    backgroundColor: R.surface,
  },
  stepLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    color: R.text,
  },
  now: {
    marginTop: Spacing.sm,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: R.indigoFill,
  },
  nowLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.onSolid,
  },
  none: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    color: R.textSecondary,
    paddingVertical: Spacing.md,
  },
  pressed: {
    opacity: 0.7,
  },
});
