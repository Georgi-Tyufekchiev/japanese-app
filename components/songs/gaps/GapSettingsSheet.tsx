import { ChevronRight, Minus, Plus } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { Sheet } from '@/components/songs/reels/Sheet';

import { R } from './palette';

/** The volume steps by this much (YouTube's own range is 0-100). */
export const VOLUME_STEP = 10;

interface SettingsSheetProps {
  wait: boolean;
  furigana: boolean;
  sound: boolean;
  /** 0-100; null hides the row (a round without a video has none). */
  volume: number | null;
  onWait: (on: boolean) => void;
  onFurigana: (on: boolean) => void;
  onSound: (on: boolean) => void;
  onVolume: (volume: number) => void;
  /** Opens the Timing sheet; null hides the row (only with a video, and only while playing). */
  onTiming: (() => void) | null;
  /** Every word that can be is a gap, not one a line; left out while playing (a round keeps its gaps). */
  moreGaps?: boolean;
  onMoreGaps?: (on: boolean) => void;
  onClose: () => void;
  bottomInset: number;
  reduceMotion: boolean;
}

function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (on: boolean) => void }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: R.sageFill, false: R.border }}
        accessibilityLabel={label}
      />
    </View>
  );
}

/** The gap game's settings: Wait for me, More gaps, Furigana, Sound effects, Video volume, Timing. */
export function GapSettingsSheet({ wait, furigana, sound, volume, onWait, onFurigana, onSound, onVolume, onTiming, moreGaps = false, onMoreGaps, onClose, bottomInset, reduceMotion }: SettingsSheetProps) {
  return (
    <Sheet title="Settings" onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion}>
      <ScrollView style={styles.rows} showsVerticalScrollIndicator={false}>
        <SwitchRow label="Wait for me" value={wait} onChange={onWait} />
        {onMoreGaps ? <SwitchRow label="More gaps" value={moreGaps} onChange={onMoreGaps} /> : null}
        <SwitchRow label="Furigana" value={furigana} onChange={onFurigana} />
        <SwitchRow label="Sound effects" value={sound} onChange={onSound} />
        {volume !== null ? (
          <View style={styles.row}>
            <Text style={styles.label}>Video volume</Text>
            <View style={styles.stepper}>
              <Pressable
                onPress={() => onVolume(Math.max(0, volume - VOLUME_STEP))}
                disabled={volume <= 0}
                accessibilityRole="button"
                accessibilityLabel="Volume down"
                style={({ pressed }) => [styles.step, volume <= 0 && styles.off, pressed && styles.pressed]}
              >
                <Minus size={IconSize.md} color={R.text} strokeWidth={2} />
              </Pressable>
              <Text style={styles.value} accessibilityLabel={`Volume ${volume}`}>
                {volume}
              </Text>
              <Pressable
                onPress={() => onVolume(Math.min(100, volume + VOLUME_STEP))}
                disabled={volume >= 100}
                accessibilityRole="button"
                accessibilityLabel="Volume up"
                style={({ pressed }) => [styles.step, volume >= 100 && styles.off, pressed && styles.pressed]}
              >
                <Plus size={IconSize.md} color={R.text} strokeWidth={2} />
              </Pressable>
            </View>
          </View>
        ) : null}
        {onTiming ? (
          <Pressable onPress={onTiming} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={styles.label}>Timing</Text>
            <ChevronRight size={IconSize.md} color={R.textSecondary} />
          </Pressable>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    gap: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: R.border,
  },
  rows: {
    flexShrink: 1,
  },
  label: {
    flexShrink: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    color: R.text,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  step: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: R.border,
    backgroundColor: R.surface,
  },
  value: {
    minWidth: 36,
    textAlign: 'center',
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    color: R.text,
    fontVariant: ['tabular-nums'],
  },
  off: {
    opacity: 0.35,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
