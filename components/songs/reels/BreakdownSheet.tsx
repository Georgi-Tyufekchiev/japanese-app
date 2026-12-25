import { Bookmark, Copy } from 'lucide-react-native';
import { useMemo, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ExplainSection } from '@/components/explain/ExplainSection';
import { FilledButton } from '@/components/FilledButton';
import { Fonts, IconSize, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import type { Tag } from '@/utils/breakdownTags';
import { lineBreakdown, phraseUnits, type Bit, type BlockPart, type LineBlock } from '@/utils/lineBreakdown';
import { chainOf, MAX_LANES, type ChainCell } from '@/utils/lineChain';
import type { SongPiece } from '@/utils/reelsFeed';

import { R } from './palette';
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
  /** The English that may choose a particle's meaning: the song's stored translation, never the PC's. */
  glossFrom: string | null;
  /** The translation is a machine's (✦). */
  machine: boolean;
  credit: TranslationCredit | null;
  onGrammar: (id: string) => void;
  onCopy: (text: string) => void;
  onClose: () => void;
  bottomInset: number;
  reduceMotion: boolean;
  /** The human English that may go to the AI with the line. */
  explainEnglish: string | null;
  /** "Artist · Song". */
  songName: string | null;
  /** Whether the line is in Saved lines; null while that is read. */
  saved: boolean | null;
  onToggleSaved: () => void;
  /** The screen's toast, over the sheet. */
  overlay?: ReactNode;
}

/** A phrase with its readings over it; its particle or ending in the grammar's colour. */
function Phrase({ parts }: { parts: readonly BlockPart[] }) {
  return (
    <View style={styles.words}>
      {phraseUnits(parts).map((unit, u) => (
        <View key={u} style={[styles.words, styles.whole]}>
          {unit.map((part, n) => (
            <View key={n} style={styles.unit}>
              <Text style={styles.reading} maxFontSizeMultiplier={1.2}>
                {part.reading ?? ' '}
              </Text>
              <Text style={[styles.phrase, part.glue && styles.glue]} maxFontSizeMultiplier={1.2}>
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
function English({ bits }: { bits: readonly Bit[] }) {
  return bits.map((bit, n) => (
    <Text key={n} style={bit.glue ? styles.glue : undefined}>
      {n > 0 ? ' ' : ''}
      {bit.text}
    </Text>
  ));
}

/** One particle or ending and what it does here; a tap opens its grammar. */
function Label({ text, says, patternId, onGrammar }: Tag & { onGrammar: (id: string) => void }) {
  const body = (
    <Text style={styles.tag} maxFontSizeMultiplier={1.2}>
      <Text style={styles.name}>{text}</Text>
      {`  ${says}`}
    </Text>
  );
  if (patternId === null) {
    return (
      <View style={styles.tagBox} accessible accessibilityLabel={`${text}, ${says}`}>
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
      style={({ pressed }) => [styles.tagBox, pressed && SHARED.pressed]}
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
  // As wide in every line, so the phrases always start at the same place.
  const width = MAX_LANES * LANE + ARM;
  return (
    <View style={{ width }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {cells.map((cell, lane) => {
        const left = (MAX_LANES - 1 - lane) * LANE;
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

/** Every phrase looks the same: the phrase, its English beside it, and the labels of its particles and endings below. */
function Block({ block, cells, onGrammar, onCopy }: { block: LineBlock; cells: readonly ChainCell[]; onGrammar: (id: string) => void; onCopy: (text: string) => void }) {
  const scale = Math.min(useWindowDimensions().fontScale, 1.2);
  const y = Spacing.sm + (READING_LINE + PHRASE_LINE / 2) * scale;
  return (
    <View style={styles.block}>
      <Chain cells={cells} y={y} />
      <View style={styles.body}>
        <Pressable onPress={() => onCopy(block.text)} accessibilityRole="button" accessibilityLabel={`${block.text}, copy`} style={({ pressed }) => [styles.left, pressed && SHARED.pressed]}>
          <Phrase parts={block.parts} />
        </Pressable>
        <View style={[styles.right, { paddingTop: READING_LINE * scale }]}>
          <Text style={styles.english} maxFontSizeMultiplier={1.2}>
            <English bits={block.english} />
          </Text>
          {block.tags.length > 0 ? (
            <View style={styles.tags}>
              {block.tags.map((tag, n) => (
                <Label key={n} {...tag} onGrammar={onGrammar} />
              ))}
            </View>
          ) : null}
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
 * How the line works, over the card (docs/songs.md 11.10): the line and its English, then each phrase with its English and a
 * label for each particle and ending. What a word means is a tap on the line away, so it is not here. The line, its
 * English and each phrase (a tap) can be copied.
 */
export function BreakdownSheet({ pieces, text, translation, glossFrom, machine, credit, onGrammar, onCopy, onClose, bottomInset, reduceMotion, explainEnglish, songName, saved, onToggleSaved, overlay }: BreakdownSheetProps) {
  const blocks = useMemo(() => lineBreakdown(pieces, glossFrom), [pieces, glossFrom]);
  const chain = useMemo(() => chainOf(blocks.map((b) => b.to)), [blocks]);
  const url = credit?.url;
  return (
    <Sheet title="Breakdown" onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion} scrolls overlay={overlay}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: Spacing.md + bottomInset }}>
        <View style={styles.top}>
          <Text style={styles.line}>{text}</Text>
          <CopyButton label="Copy the line" onPress={() => onCopy(text)} />
        </View>
        {translation ? (
          <View style={styles.top}>
            <Text style={styles.translation}>
              {machine ? <Text style={styles.machine}>✦ </Text> : null}
              {translation}
            </Text>
            <CopyButton label="Copy the translation" onPress={() => onCopy(translation)} />
          </View>
        ) : null}
        <FilledButton
          label={saved ? 'Saved' : 'Save line'}
          accessibilityLabel={saved ? 'Saved, tap to take back' : 'Save line'}
          icon={Bookmark}
          variant="plain"
          disabled={saved === null}
          onPress={onToggleSaved}
          style={styles.save}
        />
        <View style={styles.blocks}>
          {blocks.map((block, n) => (
            <Block key={n} block={block} cells={chain[n]} onGrammar={onGrammar} onCopy={onCopy} />
          ))}
        </View>
        {translation && credit ? (
          url ? (
            <Pressable
              onPress={() => void Linking.openURL(url).catch(() => undefined)}
              accessibilityRole="link"
              style={({ pressed }) => [styles.credit, pressed && SHARED.pressed]}
            >
              <Text style={styles.creditText}>{credit.label}</Text>
            </Pressable>
          ) : (
            <View style={styles.credit}>
              <Text style={styles.creditText}>{credit.label}</Text>
            </View>
          )
        ) : null}
        <View style={styles.explain}>
          <ExplainSection line={{ text, english: explainEnglish }} title={songName} colors={R} onNoKey={onClose} />
        </View>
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
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    lineHeight: 32,
    color: R.text,
  },
  translation: {
    flex: 1,
    ...TextStyles.body,
    color: R.textSecondary,
  },
  // Its label on the sheet's edge, not the button's padding.
  save: {
    alignSelf: 'flex-start',
    marginLeft: -Spacing.sm,
  },
  explain: {
    marginTop: Spacing.lg,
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
    borderTopColor: R.border,
  },
  left: {
    width: '46%',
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
    color: R.textSecondary,
  },
  phrase: {
    fontFamily: Fonts.kanji,
    fontSize: Type.lg,
    lineHeight: PHRASE_LINE,
    color: R.text,
  },
  glue: {
    color: R.indigoText,
  },
  machine: {
    color: R.amberText,
  },
  english: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
    lineHeight: PHRASE_LINE,
    fontWeight: '600',
    color: R.text,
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
    backgroundColor: R.indigoSoft,
  },
  tag: {
    ...TextStyles.meta,
    color: R.textSecondary,
  },
  name: {
    fontWeight: '600',
    color: R.indigoText,
  },
  credit: {
    minHeight: 44,
    marginTop: Spacing.sm,
    justifyContent: 'center',
  },
  creditText: {
    ...TextStyles.meta,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
});
