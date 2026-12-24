import { Grid3x3, ListOrdered, Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { DrawnKanji } from '@/components/DrawnKanji';
import { FilledButton } from '@/components/FilledButton';
import { groupKey } from '@/components/kanji/groups';
import { KanjiGlyph } from '@/components/KanjiGlyph';
import {
  Fonts,
  IconSize,
  jlptTextColor,
  leitnerTextColor,
  PRESSED_OPACITY,
  Radius,
  Spacing,
  TextStyles,
  Type,
} from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { leitnerName, READING_TYPE_LABELS, type KanjiDetails } from '@/types/kanji';
import { readingLabel, type ReadingGroup } from '@/utils/readingGroups';

/** Above this Dynamic Type scale the hero's text goes under the kanji instead of beside it (the column is too narrow). */
const STACK_FONT_SCALE = 1.35;
/** The glyph on its practice square; with stroke numbers it is drawn large enough to read them. */
const GLYPH = 112;
const NUMBERED_GLYPH = 220;

interface KanjiHeroProps {
  details: KanjiDetails;
  /** Every reading of the kanji, with the words that read it that way. */
  groups: ReadingGroup[];
  /** A reading with words was pressed: go to them. */
  onJump: (key: string) => void;
  onPractise: () => void;
  onSheet: () => void;
  /** Where the glyph ends, so the header can name the kanji once it has scrolled away. */
  onGlyphLayout: (event: LayoutChangeEvent) => void;
}

/**
 * The top of a kanji's page: the glyph writing itself on its practice square (tap to write it again), what it means and
 * how it is read beside it, then writing practice.
 */
export function KanjiHero({ details, groups, onJump, onPractise, onSheet, onGlyphLayout }: KanjiHeroProps) {
  const { colors, isDark } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [numbers, setNumbers] = useState(false);
  // A new count plays the strokes again.
  const [played, setPlayed] = useState(0);
  const stack = numbers || fontScale > STACK_FONT_SCALE;
  const [meaning, ...others] = details.meanings;

  return (
    <View style={styles.hero}>
      <View style={[styles.top, stack && styles.stacked]}>
        <View style={styles.glyphColumn} onLayout={onGlyphLayout}>
          <Pressable
            onPress={() => setPlayed((n) => n + 1)}
            disabled={numbers}
            accessibilityRole="button"
            accessibilityLabel={`${details.literal}, play the strokes`}
            style={({ pressed }) => [styles.square, { backgroundColor: colors.surface, opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            {numbers ? (
              <KanjiGlyph strokePaths={details.strokePaths} strokeStarts={details.strokeStarts} size={NUMBERED_GLYPH} />
            ) : (
              <DrawnKanji key={`${details.literal}${played}`} strokePaths={details.strokePaths} size={GLYPH} showGrid />
            )}
          </Pressable>
          <Pressable
            onPress={() => setNumbers((v) => !v)}
            style={({ pressed }) => [styles.numbers, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            accessibilityRole="switch"
            accessibilityState={{ checked: numbers }}
            accessibilityLabel="Show stroke order numbers"
          >
            <ListOrdered color={numbers ? colors.indigo : colors.textSecondary} size={IconSize.md} />
            <Text style={[styles.numbersLabel, { color: numbers ? colors.indigoText : colors.textSecondary }]}>
              Stroke order
            </Text>
          </Pressable>
        </View>
        <View style={[styles.text, stack && styles.textStacked]}>
          <Text style={[styles.meaning, { color: colors.text }]} lineBreakStrategyIOS="push-out">
            {meaning}
          </Text>
          {others.length > 0 ? (
            <Text style={[styles.others, { color: colors.textSecondary }]} lineBreakStrategyIOS="push-out">
              {others.join(', ')}
            </Text>
          ) : null}
          <View style={styles.readings}>
            <Readings type="on" groups={groups} onJump={onJump} />
            <Readings type="kun" groups={groups} onJump={onJump} />
          </View>
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            {details.jlpt ? (
              <>
                <Text style={{ color: jlptTextColor(details.jlpt, isDark) }}>JLPT N{details.jlpt}</Text>
                {' · '}
              </>
            ) : null}
            <Text style={{ color: leitnerTextColor(details.leitnerBox, isDark) }}>{leitnerName(details.leitnerBox)}</Text>
          </Text>
        </View>
      </View>
      {/* Large text: one above the other, so neither label breaks. */}
      <View style={[styles.actions, fontScale > STACK_FONT_SCALE && styles.actionsStacked]}>
        <FilledButton
          label="Practise strokes"
          icon={Pencil}
          onPress={onPractise}
          style={fontScale > STACK_FONT_SCALE ? undefined : styles.primary}
        />
        <FilledButton label="Sheet" icon={Grid3x3} variant="outline" accessibilityLabel="Practice sheet" onPress={onSheet} />
      </View>
    </View>
  );
}

/**
 * On or kun readings: the same readings as "In words" (one per reading, in its notation there), in their own colours
 * (on blue, kun green); kun okurigana (after the dot) is dimmed. A reading with example words jumps to them; one with
 * none (the "Also read" line) is quiet and not a link.
 */
function Readings({ type, groups, onJump }: { type: 'on' | 'kun'; groups: ReadingGroup[]; onJump: (key: string) => void }) {
  const { colors } = useTheme();
  const accent = type === 'on' ? colors.indigoText : colors.sageText;
  const readings = groups.filter((group) => group.type === type && group.reading);
  return (
    <View style={styles.readingRow}>
      <View style={[styles.slot, styles.typeSlot]}>
        <Text style={[styles.type, { color: colors.textSecondary }]}>{READING_TYPE_LABELS[type]}</Text>
      </View>
      <View style={styles.readingList}>
        {readings.length === 0 ? (
          <View style={styles.slot}>
            <Text style={[styles.reading, { color: colors.textSecondary }]}>—</Text>
          </View>
        ) : null}
        {readings.map((group) => {
          const reading = group.reading ?? '';
          const [stem, okurigana] = reading.replace(/-/g, '〜').split('.');
          const linked = group.words.length > 0;
          const text = (
            <Text style={[styles.reading, { color: linked ? accent : colors.textSecondary }]}>
              {stem}
              {okurigana ? <Text style={{ color: colors.textSecondary }}>{okurigana}</Text> : null}
            </Text>
          );
          return linked ? (
            <Pressable
              key={groupKey(group)}
              onPress={() => onJump(groupKey(group))}
              accessibilityRole="button"
              accessibilityLabel={`${readingLabel(reading)}, show its words`}
              style={({ pressed }) => [styles.slot, styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              {text}
            </Pressable>
          ) : (
            <View key={groupKey(group)} style={styles.slot}>
              {text}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: Spacing.md,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  // Large text or stroke numbers: the glyph gets the width to itself and the text goes under it.
  stacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  glyphColumn: {
    alignSelf: 'flex-start',
    alignItems: 'center',
  },
  square: {
    padding: Spacing.sm,
    borderRadius: Radius.sm,
  },
  numbers: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
    gap: Spacing.xs,
  },
  numbersLabel: {
    ...TextStyles.meta,
  },
  text: {
    flex: 1,
  },
  textStacked: {
    flex: 0,
  },
  meaning: {
    ...TextStyles.title,
  },
  others: {
    ...TextStyles.rowDetail,
  },
  readings: {
    marginTop: Spacing.xs,
  },
  readingRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  // Each reading is a 44 pt row, so the links are full-size targets that never overlap.
  slot: {
    minHeight: 44,
    justifyContent: 'center',
  },
  link: {
    minWidth: 44,
  },
  typeSlot: {
    minWidth: 40,
  },
  type: {
    fontFamily: Fonts.kanji,
    fontSize: Type.sm,
  },
  readingList: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.sm,
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
    lineHeight: 26,
  },
  meta: {
    ...TextStyles.meta,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.ms,
  },
  actionsStacked: {
    flexDirection: 'column',
  },
  primary: {
    flex: 1,
  },
});
