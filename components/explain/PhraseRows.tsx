import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Fonts, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type, type ThemeColors } from '@/constants/theme';
import type { Tag } from '@/utils/breakdownTags';
import { phraseUnits, type Bit, type BlockPart, type LineBlock } from '@/utils/lineBreakdown';
import { chainOf, MAX_LANES, type ChainCell } from '@/utils/lineChain';

/** A phrase with its readings over it; its particle or ending in the grammar's colour. */
function Phrase({ parts, colors }: { parts: readonly BlockPart[]; colors: ThemeColors }) {
  return (
    <View style={styles.words}>
      {phraseUnits(parts).map((unit, u) => (
        <View key={u} style={[styles.words, styles.whole]}>
          {unit.map((part, n) => (
            <View key={n} style={styles.unit}>
              <Text style={[styles.reading, { color: colors.textSecondary }]} maxFontSizeMultiplier={1.2}>
                {part.reading ?? ' '}
              </Text>
              <Text style={[styles.phrase, { color: part.glue ? colors.indigoText : colors.text }]} maxFontSizeMultiplier={1.2}>
                {part.text}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** English with the words that a particle says in the grammar's colour. */
function English({ bits, colors }: { bits: readonly Bit[]; colors: ThemeColors }) {
  return bits.map((bit, n) => (
    <Text key={n} style={bit.glue ? { color: colors.indigoText } : undefined}>
      {n > 0 ? ' ' : ''}
      {bit.text}
    </Text>
  ));
}

/** One particle or ending and what it does here; a tap opens its grammar. */
function Label({ text, says, patternId, colors, onGrammar }: Tag & { colors: ThemeColors; onGrammar: (id: string) => void }) {
  const box = [styles.tagBox, { backgroundColor: colors.indigoSoft }];
  const body = (
    <Text style={[styles.tag, { color: colors.textSecondary }]} maxFontSizeMultiplier={1.2}>
      <Text style={[styles.name, { color: colors.indigoText }]}>{text}</Text>
      {`  ${says}`}
    </Text>
  );
  if (patternId === null) {
    return (
      <View style={box} accessible accessibilityLabel={`${text}, ${says}`}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => onGrammar(patternId)}
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      accessibilityRole="button"
      accessibilityLabel={`Grammar: ${text}, ${says}`}
      style={({ pressed }) => [box, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

/** Between two lines of the chain. */
const LANE = 10;
/** From the line to the phrase. */
const ARM = 8;
const STROKE = 2;
const READING_LINE = 15;
const PHRASE_LINE = 26;
/** As wide in every line, so the phrases always start at the same place. */
const CHAIN_WIDTH = MAX_LANES * LANE + ARM;

/** The line beside the phrases: each runs down into the one it belongs to, with an arrow where it lands. */
function Chain({ cells, y, colors }: { cells: readonly ChainCell[]; y: number; colors: ThemeColors }) {
  const fill = { backgroundColor: colors.indigoText };
  return (
    <View style={{ width: CHAIN_WIDTH }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {cells.map((cell, lane) => {
        const left = (MAX_LANES - 1 - lane) * LANE;
        return (
          <View key={lane} style={StyleSheet.absoluteFill}>
            {cell.up ? <View style={[styles.stroke, fill, { left, top: 0, height: y, width: STROKE }]} /> : null}
            {cell.down ? <View style={[styles.stroke, fill, { left, top: y, bottom: 0, width: STROKE }]} /> : null}
            {cell.from || cell.into ? <View style={[styles.stroke, fill, { left, top: y - STROKE / 2, height: STROKE, width: CHAIN_WIDTH - left - ARM / 2 }]} /> : null}
            {cell.into ? <View style={[styles.arrow, { left: CHAIN_WIDTH - ARM / 2 - 2, top: y - 4, borderLeftColor: colors.indigoText }]} /> : null}
          </View>
        );
      })}
    </View>
  );
}

interface RowProps {
  block: LineBlock;
  cells: readonly ChainCell[];
  colors: ThemeColors;
  onGrammar: (id: string) => void;
  onCopy: (text: string) => void;
}

/** Every phrase looks the same: the phrase, its English beside it, and the labels of its particles and endings below. */
function Row({ block, cells, colors, onGrammar, onCopy }: RowProps) {
  const scale = Math.min(useWindowDimensions().fontScale, 1.2);
  const y = Spacing.sm + (READING_LINE + PHRASE_LINE / 2) * scale;
  return (
    <View style={styles.block}>
      <Chain cells={cells} y={y} colors={colors} />
      <View style={[styles.body, { borderTopColor: colors.border }]}>
        <Pressable
          onLongPress={() => onCopy(block.text)}
          accessibilityRole="text"
          accessibilityLabel={block.text}
          accessibilityHint="Long-press to copy"
          accessibilityActions={[{ name: 'copy', label: 'Copy' }]}
          onAccessibilityAction={() => onCopy(block.text)}
          style={({ pressed }) => [styles.left, pressed && styles.pressed]}
        >
          <Phrase parts={block.parts} colors={colors} />
        </Pressable>
        <View style={[styles.right, { paddingTop: READING_LINE * scale }]}>
          <Text style={[styles.english, { color: colors.text }]} maxFontSizeMultiplier={1.2}>
            <English bits={block.english} colors={colors} />
          </Text>
          {block.tags.length > 0 ? (
            <View style={styles.tags}>
              {block.tags.map((tag, n) => (
                <Label key={n} {...tag} colors={colors} onGrammar={onGrammar} />
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

interface PhraseRowsProps {
  blocks: readonly LineBlock[];
  colors: ThemeColors;
  onGrammar: (id: string) => void;
  onCopy: (text: string) => void;
}

/** How the line works (docs/songs.md 11.10): one row per phrase. */
export function PhraseRows({ blocks, colors, onGrammar, onCopy }: PhraseRowsProps) {
  const chain = useMemo(() => chainOf(blocks.map((b) => b.to)), [blocks]);
  return (
    <View>
      {blocks.map((block, n) => (
        <Row key={n} block={block} cells={chain[n]} colors={colors} onGrammar={onGrammar} onCopy={onCopy} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  block: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  stroke: {
    position: 'absolute',
  },
  arrow: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderTopWidth: 4,
    borderBottomWidth: 4,
    borderLeftWidth: 6,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  left: {
    width: '46%',
    minHeight: 44,
  },
  right: {
    flex: 1,
  },
  words: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
  },
  /** A word wider than the column still breaks, rather than run into the English. */
  whole: {
    maxWidth: '100%',
  },
  unit: {
    alignItems: 'center',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    lineHeight: READING_LINE,
  },
  phrase: {
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
    lineHeight: PHRASE_LINE,
  },
  english: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
    lineHeight: PHRASE_LINE,
    fontWeight: '600',
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.sm,
    rowGap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  tagBox: {
    minHeight: 28,
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.sm,
  },
  tag: {
    ...TextStyles.meta,
  },
  name: {
    fontWeight: '600',
  },
});
