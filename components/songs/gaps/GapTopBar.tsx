import { Settings, X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { multiplier } from '@/utils/gapGame';

import { ScoreText } from './GapFx';
import { R } from './palette';

interface TopBarProps {
  title: string;
  run: { score: number; combo: number };
  fever: boolean;
  topInset: number;
  reduceMotion: boolean;
  onLeave: () => void;
  onSettings: () => void;
}

/** Close, the song (or the fever tag), the score and combo, the settings. */
export function GapTopBar({ title, run, fever, topInset, reduceMotion, onLeave, onSettings }: TopBarProps) {
  return (
    <View style={[styles.topbar, { paddingTop: topInset }]}>
      <View style={styles.topRow}>
        <Pressable onPress={onLeave} accessibilityRole="button" accessibilityLabel="Back to songs" style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
          <X size={IconSize.lg} color={R.text} />
        </Pressable>
        {fever ? (
          <View style={styles.feverTag} accessibilityLabel={`Fever, times ${multiplier(run.combo)}`}>
            <Text style={styles.feverLabel}>{`Fever x${multiplier(run.combo)}`}</Text>
          </View>
        ) : (
          <Text style={styles.songTitle} numberOfLines={1}>
            {title}
          </Text>
        )}
        <View style={styles.scoreBox}>
          <ScoreText score={run.score} reduceMotion={reduceMotion} />
          <Text style={[styles.combo, run.combo === 0 && styles.hidden]} accessibilityElementsHidden={run.combo === 0}>
            {`x${run.combo} combo`}
          </Text>
        </View>
        <Pressable onPress={onSettings} accessibilityRole="button" accessibilityLabel="Settings" style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
          <Settings size={IconSize.lg} color={R.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topbar: {
    backgroundColor: R.background,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 52,
    paddingHorizontal: Spacing.xs,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  songTitle: {
    flex: 1,
    marginHorizontal: Spacing.xs,
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  feverTag: {
    flex: 1,
    alignItems: 'flex-start',
    marginHorizontal: Spacing.xs,
  },
  feverLabel: {
    paddingHorizontal: Spacing.sm + Spacing.xs,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    overflow: 'hidden',
    fontFamily: Fonts.uiBold,
    fontSize: Type.sm,
    color: R.onAmberFill,
    backgroundColor: R.amberFill,
    fontVariant: ['tabular-nums'],
  },
  scoreBox: {
    alignItems: 'flex-end',
    minWidth: 72, // a combo of 10 or 100 does not push the song title
  },
  combo: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xs,
    color: R.amberText,
    fontVariant: ['tabular-nums'],
  },
  hidden: {
    opacity: 0,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
