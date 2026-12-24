import { ChevronRight } from 'lucide-react-native';
import { ScrollView, StyleSheet, Switch } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Sheet } from '@/components/songs/reels/Sheet';
import { SettingRow } from '@/components/SettingRow';
import { Stepper } from '@/components/Stepper';
import { IconSize, Spacing, SWITCH_ON } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** The volume steps by this much (YouTube's own range is 0-100). */
export const VOLUME_STEP = 10;

interface SettingsProps {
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
}

interface SettingsSheetProps extends SettingsProps {
  onClose: () => void;
  /** The start screen's sheet, in the phone's appearance. Left out over the player: a dark sheet drawn in the screen. */
  themed?: { visible: boolean };
  bottomInset: number;
  reduceMotion: boolean;
}

/** The rows: inside the sheet, so they take its colours. */
function Rows({ wait, furigana, sound, volume, onWait, onFurigana, onSound, onVolume, onTiming, moreGaps = false, onMoreGaps }: SettingsProps) {
  const { colors } = useTheme();
  const toggle = (name: string, value: boolean, onChange: (on: boolean) => void) => (
    <SettingRow name={name} divider>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: SWITCH_ON, false: colors.border }} accessibilityLabel={name} />
    </SettingRow>
  );
  return (
    <>
      {toggle('Wait for me', wait, onWait)}
      {onMoreGaps ? toggle('More gaps', moreGaps, onMoreGaps) : null}
      {toggle('Furigana', furigana, onFurigana)}
      {toggle('Sound effects', sound, onSound)}
      {volume !== null ? (
        <SettingRow name="Video volume" divider>
          <Stepper value={volume} min={0} max={100} step={VOLUME_STEP} onChange={onVolume} label="volume" />
        </SettingRow>
      ) : null}
      {onTiming ? (
        <SettingRow name="Timing" onPress={onTiming}>
          <ChevronRight size={IconSize.sm} color={colors.textSecondary} />
        </SettingRow>
      ) : null}
    </>
  );
}

/** The gap game's settings: Wait for me, More gaps, Furigana, Sound effects, Video volume, Timing. */
export function GapSettingsSheet({ themed, onClose, bottomInset, reduceMotion, ...rows }: SettingsSheetProps) {
  const list = (
    <ScrollView style={styles.rows} contentContainerStyle={themed ? styles.inset : undefined} showsVerticalScrollIndicator={false}>
      <Rows {...rows} />
    </ScrollView>
  );
  return themed ? (
    <BottomSheet visible={themed.visible} title="Settings" onClose={onClose}>
      {list}
    </BottomSheet>
  ) : (
    <Sheet title="Settings" onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion}>
      {list}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  rows: {
    flexShrink: 1,
  },
  // the player's sheet has its own margins
  inset: {
    paddingHorizontal: Spacing.md,
  },
});
