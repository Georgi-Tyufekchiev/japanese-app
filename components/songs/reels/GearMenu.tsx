import { ChevronLeft, CircleHelp, Settings } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';

import { UnderlineBar } from './LyricLine';
import { R, Scrim } from './palette';
import { SHARED } from './shared';

interface GearMenuProps {
  open: boolean;
  onToggle: () => void;
  topInset: number;
  furigana: boolean;
  onFurigana: (on: boolean) => void;
  onBack: () => void;
}

/** The gear in the top-left corner; it opens Furigana on / off and Back. */
export function GearMenu({ open, onToggle, topInset, furigana, onFurigana, onBack }: GearMenuProps) {
  // What the underlines of the lyric words mean, behind its own row.
  const [legend, setLegend] = useState(false);
  return (
    <>
      {open ? <Pressable style={StyleSheet.absoluteFill} onPress={onToggle} accessibilityRole="button" accessibilityLabel="Close menu" /> : null}
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel="Settings"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.gear, { top: topInset + Spacing.sm }, pressed && SHARED.pressed]}
      >
        <Settings size={IconSize.lg} color={R.text} />
      </Pressable>
      {open ? (
        <View style={[styles.menu, { top: topInset + Spacing.sm + 48 }]}>
          <View style={SHARED.row}>
            <Text style={SHARED.rowLabel}>Furigana</Text>
            <Switch
              value={furigana}
              onValueChange={onFurigana}
              trackColor={{ true: R.sageFill, false: R.border }}
              accessibilityLabel="Furigana"
            />
          </View>
          <Pressable
            onPress={() => setLegend((on) => !on)}
            accessibilityRole="button"
            accessibilityLabel="About underlines"
            accessibilityState={{ expanded: legend }}
            style={({ pressed }) => [SHARED.row, pressed && SHARED.pressed]}
          >
            <Text style={SHARED.rowLabel}>Underlines</Text>
            <CircleHelp size={IconSize.md} color={R.textSecondary} />
          </Pressable>
          {legend ? (
            <View style={styles.legend}>
              {(
                [
                  ['new', 'New word'],
                  ['saved', 'Saved, still learning'],
                  ['none', 'No line: known'],
                ] as const
              ).map(([kind, label]) => (
                <View key={kind} style={styles.legendRow} accessible accessibilityLabel={kind === 'new' ? 'Solid amber: new word' : kind === 'saved' ? 'Dotted sage: saved, still learning' : label}>
                  <View style={styles.sample}>
                    <UnderlineBar kind={kind} chars={2} fontSize={Type.md} />
                  </View>
                  <Text style={styles.legendLabel}>{label}</Text>
                </View>
              ))}
            </View>
          ) : null}
          <Pressable onPress={onBack} accessibilityRole="button" style={({ pressed }) => [SHARED.row, pressed && SHARED.pressed]}>
            <Text style={SHARED.rowLabel}>Back</Text>
            <ChevronLeft size={IconSize.md} color={R.textSecondary} />
          </Pressable>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  legend: {
    gap: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sample: {
    width: Spacing.xl,
  },
  legendLabel: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    color: R.textSecondary,
  },
  gear: {
    position: 'absolute',
    left: Spacing.sm,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  menu: {
    position: 'absolute',
    left: Spacing.sm,
    minWidth: 200,
    paddingHorizontal: Spacing.md,
    backgroundColor: Scrim.glass,
    borderColor: Scrim.hairline,
    borderWidth: 1,
    borderRadius: Radius.lg,
  },
});
