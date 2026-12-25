import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Fonts, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type, type ThemeColors } from '@/constants/theme';
import type { Tag } from '@/utils/breakdownTags';
import type { ExplainPoint, LineExplanation } from '@/utils/explain';
import { placePoints } from '@/utils/explainPlaces';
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

/** The reasons for one row, a short paragraph each, the particle first. */
function Reasons({ points, colors }: { points: readonly ExplainPoint[]; colors: ThemeColors }) {
  return (
    <View style={styles.reasons}>
      {points.map((point, n) => (
        <Text key={n} style={[styles.why, { color: colors.textSecondary }]}>
          <Text style={[styles.particle, { color: colors.text }]} accessibilityLanguage="ja-JP">
            {point.text}
          </Text>
          {`  ${point.why}`}
        </Text>
      ))}
    </View>
  );
}

/** "✦ Why" or "✦ More": the AI's mark is amber. */
function Reveal({ word, label, open, colors, onPress }: { word: string; label: string; open: boolean; colors: ThemeColors; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [styles.reveal, pressed && styles.pressed]}
    >
      <Text style={[styles.tag, { color: colors.textSecondary }]} maxFontSizeMultiplier={1.2}>
        <Text style={{ color: colors.amberText }}>✦ </Text>
        {word}
      </Text>
    </Pressable>
  );
}

interface RowProps {
  block: LineBlock;
  cells: readonly ChainCell[];
  /** The reasons this phrase holds; empty: nothing to open. */
  points: readonly ExplainPoint[];
  open: boolean;
  colors: ThemeColors;
  onToggle: () => void;
  onGrammar: (id: string) => void;
  onCopy: (text: string) => void;
}

/** Every phrase looks the same: the phrase, its English beside it, and the labels of its particles and endings below. */
function Row({ block, cells, points, open, colors, onToggle, onGrammar, onCopy }: RowProps) {
  const scale = Math.min(useWindowDimensions().fontScale, 1.2);
  const y = Spacing.sm + (READING_LINE + PHRASE_LINE / 2) * scale;
  const why = points.length > 0;
  return (
    <View style={styles.block}>
      <Chain cells={cells} y={y} colors={colors} />
      <View style={[styles.column, { borderTopColor: colors.border }]}>
        <View style={styles.body}>
          <Pressable
            onPress={why ? onToggle : undefined}
            onLongPress={() => onCopy(block.text)}
            accessibilityRole={why ? 'button' : 'text'}
            accessibilityLabel={block.text}
            accessibilityHint="Long-press to copy"
            accessibilityState={why ? { expanded: open } : undefined}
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
            {block.tags.length > 0 || why ? (
              <View style={styles.tags}>
                {block.tags.map((tag, n) => (
                  <Label key={n} {...tag} colors={colors} onGrammar={onGrammar} />
                ))}
                {why ? <Reveal word="Why" label={`Why, ${block.text}`} open={open} colors={colors} onPress={onToggle} /> : null}
              </View>
            ) : null}
          </View>
        </View>
        {why && open ? <Reasons points={points} colors={colors} /> : null}
      </View>
    </View>
  );
}

interface PhraseRowsProps {
  line: string;
  blocks: readonly LineBlock[];
  explanation: LineExplanation | null;
  /** The explanation has just arrived from a tap: its first reason opens by itself. */
  arrived: boolean;
  colors: ThemeColors;
  onGrammar: (id: string) => void;
  onCopy: (text: string) => void;
}

/** A place in the list: a phrase's number, or the reasons no phrase holds. */
type Place = number | 'rest';

/**
 * How the line works (docs/songs.md 11.10): one row per phrase. The AI's reason for a particle is inside its phrase's row,
 * closed until tapped, one row at a time. One line per mount.
 */
export function PhraseRows({ line, blocks, explanation, arrived, colors, onGrammar, onCopy }: PhraseRowsProps) {
  const chain = useMemo(() => chainOf(blocks.map((b) => b.to)), [blocks]);
  const placed = useMemo(() => (explanation ? placePoints(line, blocks, explanation.points) : null), [line, blocks, explanation]);
  /** What was opened or closed by hand, in which answer. */
  const [chosen, setChosen] = useState<{ answer: string; place: Place | null } | null>(null);
  const answer = explanation?.createdAt ?? '';
  const first = placed ? placed.at.findIndex((points) => points.length > 0) : -1;
  const auto: Place | null = !arrived || !placed ? null : first >= 0 ? first : placed.rest.length > 0 ? 'rest' : null;
  const open = chosen?.answer === answer ? chosen.place : auto;
  const toggle = (place: Place) => setChosen({ answer, place: open === place ? null : place });
  return (
    <View>
      {blocks.map((block, n) => (
        <Row
          key={n}
          block={block}
          cells={chain[n]}
          points={placed?.at[n] ?? []}
          open={open === n}
          colors={colors}
          onToggle={() => toggle(n)}
          onGrammar={onGrammar}
          onCopy={onCopy}
        />
      ))}
      {placed && placed.rest.length > 0 ? (
        <View style={[styles.rest, { borderTopColor: colors.border }]}>
          <Reveal word="More" label="More reasons" open={open === 'rest'} colors={colors} onPress={() => toggle('rest')} />
          {open === 'rest' ? <Reasons points={placed.rest} colors={colors} /> : null}
        </View>
      ) : null}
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
  column: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  body: {
    flexDirection: 'row',
    gap: Spacing.md,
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
  reveal: {
    minHeight: 28,
    minWidth: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.xs,
  },
  reasons: {
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
  },
  particle: {
    fontFamily: Fonts.kanji,
    fontSize: Type.body,
  },
  why: {
    ...TextStyles.body,
  },
  rest: {
    paddingVertical: Spacing.sm,
    paddingLeft: CHAIN_WIDTH + Spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
