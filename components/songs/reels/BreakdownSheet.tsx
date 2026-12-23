import { ChevronRight, Copy } from 'lucide-react-native';
import { useMemo } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Fonts, IconSize, Spacing, Type } from '@/constants/theme';
import { lineBreakdown, type Bit, type BlockPart, type LineBlock } from '@/utils/lineBreakdown';
import { chainOf, type ChainCell } from '@/utils/lineChain';
import type { SongPiece } from '@/utils/reelsFeed';

import { R, Scrim } from './palette';
import { SHARED } from './shared';
import { Sheet } from './Sheet';

/** Where a line's translation came from: a link when the page is known. */
export interface TranslationCredit {
  label: string;
  url: string | null;
}

interface BreakdownSheetProps {
  /** The card's line, as it is on the card. */
  pieces: readonly SongPiece[];
  text: string;
  translation: string | null;
  /** The translation is Apple's (✦). */
  machine: boolean;
  credit: TranslationCredit | null;
  /** The learner's lesson: grammar past it is new. */
  lesson: number | null;
  onGrammar: (id: string) => void;
  onCopy: (text: string) => void;
  onClose: () => void;
  bottomInset: number;
  reduceMotion: boolean;
}

/** A phrase with its readings over it; its particle or ending in the grammar's colour. */
function Phrase({ parts }: { parts: readonly BlockPart[] }) {
  const ruby = parts.some((p) => p.reading);
  return (
    <View style={styles.words}>
      {parts.map((part, n) => (
        <View key={n} style={styles.unit}>
          {ruby ? (
            <Text style={styles.reading} maxFontSizeMultiplier={1.2}>
              {part.reading ?? ' '}
            </Text>
          ) : null}
          <Text style={[styles.phrase, part.glue && styles.glue]} maxFontSizeMultiplier={1.2}>
            {part.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** English with the words that a particle says in the grammar's colour. */
function English({ bits }: { bits: readonly Bit[] }) {
  return bits.map((bit, n) => (
    <Text key={n} style={bit.glue ? styles.glue : undefined}>
      {n > 0 ? ' ' : ''}
      {bit.text}
    </Text>
  ));
}

/** One thing that makes the phrase what it is; a tap opens its grammar. */
function Point({ name, meaning, patternId, isNew, onGrammar }: { name: string; meaning: string; patternId: string | null; isNew: boolean; onGrammar: (id: string) => void }) {
  const label = [name, meaning].filter(Boolean).join(', ');
  const body = (
    <>
      <Text style={styles.point}>
        <Text style={[styles.name, patternId !== null && styles.glue, isNew && styles.isNew]}>{name}</Text>
        {meaning ? `  ${meaning}` : ''}
      </Text>
      {patternId !== null ? <ChevronRight size={IconSize.sm} color={R.textSecondary} /> : null}
    </>
  );
  if (patternId === null) {
    return (
      <View style={styles.row} accessible accessibilityLabel={label}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => onGrammar(patternId)}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="button"
      accessibilityLabel={`Grammar: ${label}${isNew ? ', new' : ''}`}
      style={({ pressed }) => [styles.row, pressed && SHARED.pressed]}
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

/** The line beside the phrases: each runs down into the one it belongs to, with an arrow where it lands. */
function Chain({ cells, y }: { cells: readonly ChainCell[]; y: number }) {
  if (cells.length === 0) return null;
  const width = cells.length * LANE + ARM;
  return (
    <View style={{ width }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {cells.map((cell, lane) => {
        const left = (cells.length - 1 - lane) * LANE;
        return (
          <View key={lane} style={StyleSheet.absoluteFill}>
            {cell.up ? <View style={[styles.stroke, { left, top: 0, height: y, width: STROKE }]} /> : null}
            {cell.down ? <View style={[styles.stroke, { left, top: y, bottom: 0, width: STROKE }]} /> : null}
            {cell.from || cell.into ? <View style={[styles.stroke, { left, top: y - STROKE / 2, height: STROKE, width: width - left - ARM / 2 }]} /> : null}
            {cell.into ? <View style={[styles.arrow, { left: width - ARM / 2 - 2, top: y - 4 }]} /> : null}
          </View>
        );
      })}
    </View>
  );
}

function Block({ block, cells, onGrammar, onCopy }: { block: LineBlock; cells: readonly ChainCell[]; onGrammar: (id: string) => void; onCopy: (text: string) => void }) {
  const { link } = block;
  const scale = Math.min(useWindowDimensions().fontScale, 1.2);
  const y = Spacing.sm + ((block.parts.some((p) => p.reading) ? READING_LINE : 0) + PHRASE_LINE / 2) * scale;
  return (
    <View style={styles.block}>
      <Chain cells={cells} y={y} />
      <View style={styles.body}>
      <Pressable onPress={() => onCopy(block.text)} accessibilityRole="button" accessibilityLabel={`${block.text}, copy`} style={({ pressed }) => [styles.left, pressed && SHARED.pressed]}>
        <Phrase parts={block.parts} />
      </Pressable>
      <View style={styles.right}>
        <Text style={[styles.english, styles.head]}>{block.english.length > 0 ? <English bits={block.english} /> : '?'}</Text>
        {link ? <Point name={`→ ${link.to}`} meaning={link.how ?? ''} patternId={link.patternId} isNew={link.isNew} onGrammar={onGrammar} /> : null}
        {block.rows.map((row, n) => (
          <Point key={n} name={row.text} meaning={row.meaning} patternId={row.patternId} isNew={row.isNew} onGrammar={onGrammar} />
        ))}
      </View>
      </View>
    </View>
  );
}

function CopyButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.copy, pressed && SHARED.pressed]}>
      <Copy size={IconSize.md} color={R.textSecondary} />
    </Pressable>
  );
}

/**
 * How the line works, over the card (docs/songs.md 11.10): the line and its English, then each phrase with what it belongs
 * to and the endings that make it so. What a word means is a tap on the line away, so it is not here. The line, its
 * English and each phrase (a tap) can be copied.
 */
export function BreakdownSheet({ pieces, text, translation, machine, credit, lesson, onGrammar, onCopy, onClose, bottomInset, reduceMotion }: BreakdownSheetProps) {
  const blocks = useMemo(() => lineBreakdown(pieces, lesson, translation), [pieces, lesson, translation]);
  const chain = useMemo(() => chainOf(blocks.map((b) => b.to)), [blocks]);
  const url = credit?.url;
  return (
    <Sheet title="Breakdown" onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion} scrolls>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: Spacing.md + bottomInset }}>
        <View style={styles.top}>
          <Text style={styles.line}>{text}</Text>
          <CopyButton label="Copy the line" onPress={() => onCopy(text)} />
        </View>
        {translation ? (
          <View style={styles.top}>
            <Text style={styles.translation}>
              {machine ? <Text style={styles.isNew}>✦ </Text> : null}
              {translation}
            </Text>
            <CopyButton label="Copy the translation" onPress={() => onCopy(translation)} />
          </View>
        ) : null}
        <View style={styles.blocks}>
        {blocks.map((block, n) => (
          <Block key={n} block={block} cells={chain[n]} onGrammar={onGrammar} onCopy={onCopy} />
        ))}
        </View>
        {translation && credit ? (
          <Pressable
            onPress={() => {
              if (url) void Linking.openURL(url).catch(() => undefined);
            }}
            disabled={!url}
            accessibilityRole={url ? 'link' : 'text'}
            style={({ pressed }) => [styles.credit, pressed && SHARED.pressed]}
          >
            <Text style={styles.creditText}>{credit.label}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  copy: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: {
    flex: 1,
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    lineHeight: 26,
    color: R.text,
  },
  translation: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
    color: R.textSecondary,
  },
  blocks: {
    marginTop: Spacing.sm,
  },
  block: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  stroke: {
    position: 'absolute',
    backgroundColor: R.indigoText,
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
    borderLeftColor: R.indigoText,
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Scrim.hairline,
  },
  left: {
    width: '38%',
  },
  right: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  words: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
  },
  unit: {
    alignItems: 'center',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    lineHeight: READING_LINE,
    color: R.textSecondary,
  },
  phrase: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    lineHeight: PHRASE_LINE,
    color: R.text,
  },
  glue: {
    color: R.indigoText,
  },
  isNew: {
    color: R.amberText,
  },
  english: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    lineHeight: 21,
    color: R.text,
  },
  head: {
    paddingVertical: Spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 32,
  },
  point: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    lineHeight: 18,
    color: R.textSecondary,
  },
  name: {
    fontFamily: Fonts.uiBold,
    color: R.text,
  },
  credit: {
    minHeight: 44,
    marginTop: Spacing.sm,
    justifyContent: 'center',
  },
  creditText: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
});
