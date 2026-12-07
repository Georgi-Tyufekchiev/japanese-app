import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Polyline } from 'react-native-svg';

import { SegmentedControl } from '@/components/SegmentedControl';
import { Fonts, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
  KOSOADO_FIGURES,
  KOSOADO_LAYOUTS,
  kosoadoLayout,
  kosoadoMapRow,
  type KosoadoArrangement,
} from '@/utils/diagrams/kosoado';
import type { KosoadoForm } from '@/utils/kosoado';
import { stripRuby } from '@/utils/ruby';
import { speakJapanese } from '@/utils/speech';

import type { DiagramProps } from './types';

type Facing = 'right' | 'left' | 'up';

const SEGMENTS = KOSOADO_LAYOUTS.map(({ key, label }) => ({ key, label }));

/** A person seen from above, with a chevron the way they face. */
function Figure({ facing, color, size }: { facing: Facing; color: string; size: number }) {
  // Drawn facing right; facing left is its mirror. Facing up has its own shape.
  const x = (value: number) => (facing === 'left' ? 32 - value : value);
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      {facing === 'up' ? (
        <>
          <Circle cx={16} cy={14} r={5} fill="none" stroke={color} strokeWidth={1.5} />
          <Path d="M7 31 C7 25 11 22 16 22 C21 22 25 25 25 31" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
          <Polyline points="12,6 16,2 20,6" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <Circle cx={x(12)} cy={10} r={5} fill="none" stroke={color} strokeWidth={1.5} />
          <Path
            d={`M${x(3)} 30 C${x(3)} 23 ${x(7)} 19 ${x(12)} 19 C${x(17)} 19 ${x(21)} 23 ${x(21)} 30`}
            fill="none"
            stroke={color}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
          <Polyline
            points={`${x(25)},6 ${x(29)},10 ${x(25)},14`}
            fill="none"
            stroke={color}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </Svg>
  );
}

/**
 * The こ・そ・あ・ど map (utils/diagrams/kosoado.ts): "me" and "you" face to face, こ the zone round me (indigo, my side, as
 * on Giving & receiving), そ round you, あ far from both, ど set apart; or side by side, distance counted from both.
 * Shows the highlighted pattern's row (これ… or ここ…), or `row` (a reference page's pick); a tap says the word. Compact
 * (a sheet): face to face only, smaller.
 */
export function KosoadoDiagram({ highlight, compact, row }: DiagramProps & { row?: string }) {
  const { colors } = useTheme();
  const [arrangement, setArrangement] = useState<KosoadoArrangement>('facing');
  const layout = kosoadoLayout(compact ? 'facing' : arrangement);
  const forms = kosoadoMapRow(highlight, row).forms;
  const figureSize = compact ? 28 : 32;

  const person = (who: keyof typeof KOSOADO_FIGURES, facing: Facing) => (
    <View style={styles.person}>
      <Figure facing={facing} color={who === 'me' ? colors.indigo : colors.textSecondary} size={figureSize} />
      <Text
        style={[styles.personLabel, { color: who === 'me' ? colors.indigoText : colors.textSecondary }]}
        maxFontSizeMultiplier={MaxScale.label}
      >
        {KOSOADO_FIGURES[who]}
      </Text>
    </View>
  );

  /** One zone: its word and label, tapped to hear the word. `index` is the column: 0 こ, 1 そ, 2 あ, 3 ど. */
  const zone = (index: number, options: { people?: ReactNode; peopleFirst?: boolean; center?: boolean; grow?: boolean }) => {
    const form: KosoadoForm = forms[index];
    const label = layout.zones[index];
    const mine = index === 0;
    const far = index === 2;
    const text = (
      <View style={[styles.words, options.center && styles.center, options.peopleFirst && styles.end]}>
        <Text style={[styles.form, compact && styles.formCompact, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
          {form.text}
        </Text>
        <Text style={[styles.zoneLabel, { color: mine ? colors.indigoText : colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
          {label}
        </Text>
      </View>
    );
    return (
      <Pressable
        key={index}
        onPress={() => {
          void Haptics.selectionAsync();
          void speakJapanese(form.text);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${form.text}, ${label}: ${stripRuby(form.meaning)}`}
        style={({ pressed }) => [
          styles.zone,
          compact && styles.zoneCompact,
          options.grow && styles.grow,
          mine
            ? { backgroundColor: colors.indigoSoft, borderColor: colors.indigoSoft }
            : { backgroundColor: far ? 'transparent' : colors.surface, borderColor: colors.border },
          far && styles.far,
          { opacity: pressed ? PRESSED_OPACITY : 1 },
        ]}
      >
        {options.peopleFirst ? options.people : null}
        {text}
        {options.peopleFirst ? null : options.people}
      </Pressable>
    );
  };

  return (
    <View style={styles.map}>
      {compact ? null : (
        <SegmentedControl segments={SEGMENTS} selected={arrangement} onSelect={setArrangement} accessibilityLabel="How they stand" />
      )}
      {zone(2, { center: layout.key === 'facing' })}
      {layout.key === 'facing' ? (
        <View style={styles.pair}>
          {zone(0, { grow: true, people: person('me', 'right') })}
          {zone(1, { grow: true, people: person('you', 'left'), peopleFirst: true })}
        </View>
      ) : (
        <>
          {zone(1, {})}
          {zone(0, {
            people: (
              <View style={styles.people}>
                {person('me', 'up')}
                {person('you', 'up')}
              </View>
            ),
          })}
        </>
      )}
      <View style={[styles.apart, { borderTopColor: colors.border }]}>{zone(3, {})}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  map: {
    gap: Spacing.sm,
  },
  pair: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  zone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  zoneCompact: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  grow: {
    flex: 1,
  },
  far: {
    borderStyle: 'dashed',
  },
  words: {
    flex: 1,
  },
  center: {
    alignItems: 'center',
  },
  end: {
    alignItems: 'flex-end',
  },
  form: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
    lineHeight: 30,
  },
  formCompact: {
    fontSize: Type.lg,
    lineHeight: 25,
  },
  zoneLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
    fontWeight: '600',
  },
  people: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  person: {
    alignItems: 'center',
  },
  personLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
  apart: {
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
