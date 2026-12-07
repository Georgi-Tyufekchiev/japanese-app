import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';

import { RubyText } from '@/components/RubyText';
import { Fonts, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { KEIGO_TIERS, keigoPartFor, POLITE_GIFTS, POLITE_SIDES } from '@/utils/diagrams/keigo';
import { parseRubyText, rubySpokenText, stripRuby } from '@/utils/ruby';
import { speakJapanese } from '@/utils/speech';

import type { DiagramProps } from './types';

/** Say a verb in ruby syntax by its reading (参る as まいる). */
const say = (verb: string) => {
  void Haptics.selectionAsync();
  void speakJapanese(rubySpokenText(parseRubyText(verb)));
};

const ARROW_WIDTH = 16;
const ARROW_HEIGHT = 40;

/** A plain vertical arrow between the tiers: up to the superior, or down to me (as the giving page's Arrow). */
function Arrow({ up, color }: { up: boolean; color: string }) {
  const mid = ARROW_WIDTH / 2;
  const tip = up ? 4 : ARROW_HEIGHT - 4;
  const back = up ? 10 : ARROW_HEIGHT - 10;
  return (
    <Svg width={ARROW_WIDTH} height={ARROW_HEIGHT} viewBox={`0 0 ${ARROW_WIDTH} ${ARROW_HEIGHT}`}>
      <Line x1={mid} y1={4} x2={mid} y2={ARROW_HEIGHT - 4} stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Polyline points={`${mid - 5},${back} ${mid},${tip} ${mid + 5},${back}`} fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Whose action: the other person's tier (respectful) above mine (humble), each with its form and special verbs. */
function Tiers({ highlight, compact }: Omit<DiagramProps, 'id'>) {
  const { colors } = useTheme();
  const marked = keigoPartFor(highlight);
  return (
    <View style={styles.diagram}>
      {KEIGO_TIERS.map((tier) => {
        const on = marked === tier.side;
        return (
          <View
            key={tier.side}
            style={[
              styles.tier,
              compact && styles.tierCompact,
              on ? { backgroundColor: colors.indigoSoft } : { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth },
            ]}
          >
            <View style={styles.tierHead} accessible accessibilityLabel={`${tier.who}: ${tier.kind.toLowerCase()}, ${tier.form}`}>
              <Text style={[styles.side, { color: tier.side === 'mine' ? colors.indigoText : colors.textSecondary }]}>{tier.who}</Text>
              <Text style={[styles.kind, { color: colors.textSecondary }]}>{tier.kind}</Text>
            </View>
            <Text style={[compact ? styles.formCompact : styles.form, { color: on ? colors.indigoText : colors.text }]} importantForAccessibility="no" accessibilityElementsHidden>
              {tier.form}
            </Text>
            <View style={styles.verbs}>
              {tier.verbs.map((verb) => (
                <Pressable
                  key={verb}
                  onPress={() => say(verb)}
                  accessibilityRole="button"
                  accessibilityLabel={`${stripRuby(verb)}, ${tier.kind.toLowerCase()}`}
                  style={({ pressed }) => [styles.verb, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                >
                  <RubyText text={verb} fontSize={compact ? Type.md : Type.lg} />
                </Pressable>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Up and down: the superior's tier above mine, the polite giving verbs as arrows between them; a tap says the verb. */
function Gifts({ highlight, compact }: Omit<DiagramProps, 'id'>) {
  const { colors } = useTheme();
  const arrow = keigoPartFor(highlight) === 'gifts' ? colors.indigo : colors.textSecondary;
  const endSize = compact ? Type.sm : Type.md;
  return (
    <View style={styles.diagram}>
      <View style={[styles.tier, compact && styles.tierCompact, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }]}>
        <Text style={[styles.side, { color: colors.textSecondary }]}>{POLITE_SIDES.superior}</Text>
        <View style={styles.columns} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {POLITE_GIFTS.map((gift) => (
            <RubyText key={gift.verb} text={gift.superior} fontSize={endSize} style={styles.end} />
          ))}
        </View>
      </View>
      <View style={[styles.columns, styles.gifts]}>
        {POLITE_GIFTS.map((gift) => (
          <Pressable
            key={gift.verb}
            onPress={() => say(gift.verb)}
            accessibilityRole="button"
            accessibilityLabel={`${stripRuby(gift.verb)}, ${gift.meaning}: ${gift.up ? `${stripRuby(gift.mine)} to ${stripRuby(gift.superior)}` : `${stripRuby(gift.superior)} to ${stripRuby(gift.mine)}`}`}
            style={({ pressed }) => [styles.gift, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <Arrow up={gift.up} color={arrow} />
            <View style={styles.giftText}>
              <RubyText text={gift.verb} fontSize={endSize} />
              <Text style={[styles.meaning, { color: colors.textSecondary }]}>{gift.meaning}</Text>
            </View>
          </Pressable>
        ))}
      </View>
      <View style={[styles.tier, compact && styles.tierCompact, { backgroundColor: colors.indigoSoft }]}>
        <View style={styles.columns} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {POLITE_GIFTS.map((gift) => (
            <RubyText key={gift.verb} text={gift.mine} fontSize={endSize} style={styles.end} />
          ))}
        </View>
        <Text style={[styles.side, { color: colors.indigoText }]}>{POLITE_SIDES.mine}</Text>
      </View>
    </View>
  );
}

/**
 * The keigo diagrams (utils/diagrams/keigo.ts) on the phone: the other person above, me below. `keigo`: whose action
 * each kind is for; `giving-polite`: the polite giving verbs as arrows between a superior and me. The pattern being
 * viewed is marked indigo; `compact` (a sheet) is tighter.
 */
export function KeigoDiagram({ id, highlight, compact }: DiagramProps) {
  return id === 'giving-polite' ? <Gifts highlight={highlight} compact={compact} /> : <Tiers highlight={highlight} compact={compact} />;
}

const styles = StyleSheet.create({
  diagram: {
    gap: Spacing.sm,
  },
  tier: {
    gap: Spacing.xs,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  tierCompact: {
    paddingVertical: Spacing.xs,
  },
  tierHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.sm,
  },
  side: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
    fontWeight: '600',
  },
  kind: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
  form: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 26,
  },
  formCompact: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
  },
  verbs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.md,
  },
  verb: {
    minHeight: 44,
    justifyContent: 'center',
  },
  columns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  end: {
    flex: 1,
  },
  /** Inset as the tiers' insides, so each arrow stands under its two ends. */
  gifts: {
    paddingHorizontal: Spacing.sm,
  },
  gift: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
  },
  giftText: {
    flex: 1,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
});
