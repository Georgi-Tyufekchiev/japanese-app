import * as Haptics from 'expo-haptics';
import { Ear, Eye, Search, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { RubyNote } from '@/components/RubyNote';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  CERTAINTY_NOTE,
  CERTAINTY_SCALE,
  EVIDENCE_NOTE,
  EVIDENCE_SOURCES,
  type DiagramEnding,
  type EvidenceSourceKey,
} from '@/utils/diagrams/certainty';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';
import { speakJapanese } from '@/utils/speech';

import type { DiagramProps } from './types';

/** Says an ending (kana, readings taken over the kanji if it ever has any). */
const say = (ending: string) => {
  void Haptics.selectionAsync();
  void speakJapanese(rubyPlainText(parseRubyText(ending)));
};

/** The certainty diagrams (utils/diagrams/certainty.ts) on the phone: How sure (a line) or Based on (the sources). */
export function CertaintyDiagram({ id, highlight, compact = false }: DiagramProps) {
  return id === 'evidence' ? <EvidenceDiagram highlight={highlight} compact={compact} /> : <ScaleDiagram highlight={highlight} compact={compact} />;
}

interface PartProps {
  highlight?: string;
  compact: boolean;
}

/** A stop's dot: full for the surest end, half in the middle, empty for the least sure (only the order, no amounts). */
function Dot({ step, of, color, size }: { step: number; of: number; color: string; size: number }) {
  const r = size / 2 - 1;
  const c = size / 2;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={c} cy={c} r={r} stroke={color} strokeWidth={1.5} fill={step === 0 ? color : 'none'} />
      {step > 0 && step < of - 1 ? <Path d={`M${c} ${c - r} A${r} ${r} 0 0 0 ${c} ${c + r} Z`} fill={color} /> : null}
    </Svg>
  );
}

/** Half of the line between two stops (none past the ends). */
function Segment({ color, visible }: { color: string; visible: boolean }) {
  return (
    <Svg style={styles.segment} height={2} viewBox="0 0 10 2" preserveAspectRatio="none">
      {visible ? <Line x1={0} y1={1} x2={10} y2={1} stroke={color} strokeWidth={1.5} /> : null}
    </Svg>
  );
}

/** How sure: はず, でしょう, かもしれない on one line from the surest; a tap says the ending. */
function ScaleDiagram({ highlight, compact }: PartProps) {
  const { colors } = useTheme();
  const dot = compact ? 12 : 14;
  const chipColors = (marked: boolean) =>
    marked ? { backgroundColor: colors.indigoSoft, borderColor: colors.indigoSoft } : { backgroundColor: colors.surface, borderColor: colors.border };
  return (
    <View style={compact ? styles.blockCompact : styles.block}>
      <View style={styles.scale}>
        {CERTAINTY_SCALE.map((stop, index) => {
          const marked = stop.patternId === highlight;
          return (
            <View key={stop.patternId} style={styles.stop}>
              <Pressable
                onPress={() => say(stop.ending)}
                accessibilityRole="button"
                accessibilityLabel={`${stripRuby(stop.ending)}: ${stop.label}, ${index + 1} of ${CERTAINTY_SCALE.length} from sure to not sure`}
                accessibilityState={{ selected: marked }}
                style={({ pressed }) => [styles.chip, chipColors(marked), { opacity: pressed ? PRESSED_OPACITY : 1 }]}
              >
                <RubyNote
                  text={stop.ending}
                  style={[compact ? styles.endingCompact : styles.ending, { color: marked ? colors.indigoText : colors.text }]}
                  maxFontSizeMultiplier={MaxScale.label}
                />
              </Pressable>
              {/* The button above says it all for VoiceOver. */}
              <View style={styles.stopFoot} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <View style={styles.dotRow}>
                  <Segment color={colors.textSecondary} visible={index > 0} />
                  <Dot step={index} of={CERTAINTY_SCALE.length} color={marked ? colors.indigo : colors.textSecondary} size={dot} />
                  <Segment color={colors.textSecondary} visible={index < CERTAINTY_SCALE.length - 1} />
                </View>
                <Text style={[styles.label, { color: marked ? colors.indigoText : colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
                  {stop.label}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
      {compact ? null : <RubyNote text={CERTAINTY_NOTE} style={[styles.note, { color: colors.textSecondary }]} />}
    </View>
  );
}

/** An ending of the Based on diagram with its source's label, for VoiceOver. */
type SourcedEnding = DiagramEnding & { source: string };

const SOURCE_ICONS: Record<EvidenceSourceKey, LucideIcon> = { see: Eye, notice: Search, hear: Ear };

/** Based on: what you see, notice or heard, each with its endings; a tap says the ending. */
function EvidenceDiagram({ highlight, compact }: PartProps) {
  const { colors } = useTheme();
  const chip = (item: SourcedEnding) => {
    const marked = item.patternId === highlight;
    return (
      <Pressable
        key={item.patternId}
        onPress={() => say(item.ending)}
        accessibilityRole="button"
        accessibilityLabel={`${stripRuby(item.ending)}, ${item.label}: ${item.source}`}
        accessibilityState={{ selected: marked }}
        style={({ pressed }) => [
          styles.evidenceChip,
          marked
            ? { backgroundColor: colors.indigoSoft, borderColor: colors.indigoSoft }
            : { backgroundColor: colors.surface, borderColor: colors.border },
          { opacity: pressed ? PRESSED_OPACITY : 1 },
        ]}
      >
        <RubyNote
          text={item.ending}
          style={[compact ? styles.endingCompact : styles.ending, { color: marked ? colors.indigoText : colors.text }]}
          maxFontSizeMultiplier={MaxScale.label}
        />
        <Text style={[styles.label, styles.chipLabel, { color: marked ? colors.indigoText : colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
          {item.label}
        </Text>
      </Pressable>
    );
  };
  return (
    <View style={compact ? styles.blockCompact : styles.block}>
      {EVIDENCE_SOURCES.map((source) => {
        const Icon = SOURCE_ICONS[source.key];
        return (
          <View key={source.key} style={styles.source}>
            <View style={styles.sourceHead}>
              <Icon size={compact ? IconSize.sm : IconSize.md} color={colors.textSecondary} />
              <Text style={[styles.sourceLabel, { color: colors.textSecondary }]}>{source.label}</Text>
            </View>
            <View style={styles.chips}>
              {source.endings.map((item) => chip({ ...item, source: source.label.toLowerCase() }))}
              {/* One ending alone keeps a chip's width, as in the rows with two. */}
              {source.endings.length === 1 ? <View style={styles.spacer} /> : null}
            </View>
          </View>
        );
      })}
      {compact ? null : <RubyNote text={EVIDENCE_NOTE} style={[styles.note, { color: colors.textSecondary }]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: Spacing.md,
  },
  blockCompact: {
    gap: Spacing.sm,
  },
  scale: {
    flexDirection: 'row',
  },
  stop: {
    flex: 1,
    gap: Spacing.xs,
  },
  stopFoot: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ending: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
  endingCompact: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    lineHeight: 18,
    textAlign: 'center',
  },
  dotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
  },
  segment: {
    flex: 1,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
    textAlign: 'center',
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  source: {
    gap: Spacing.xs,
  },
  sourceHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sourceLabel: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
    fontWeight: '600',
  },
  chips: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  evidenceChip: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipLabel: {
    marginTop: 2,
  },
  spacer: {
    flex: 1,
  },
});
