import { ChevronRight } from 'lucide-react-native';
import { useMemo } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { lineBreakdown, type Bit, type BlockPart, type LineBlock } from '@/utils/lineBreakdown';
import type { SongPiece } from '@/utils/reelsFeed';

import { R, Scrim, Tint } from './palette';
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

const plainText = (bits: readonly Bit[]): string => bits.map((b) => b.text).join(' ');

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

function Block({ block, onGrammar }: { block: LineBlock; onGrammar: (id: string) => void }) {
  const { link } = block;
  return (
    <View style={styles.block}>
      <View style={styles.left}>
        <Phrase parts={block.parts} />
      </View>
      <View style={styles.right}>
        <Text style={[styles.english, styles.head]}>{block.english.length > 0 ? <English bits={block.english} /> : '?'}</Text>
        {link ? <Point name={`→ ${link.to}`} meaning={link.how ?? ''} patternId={link.patternId} isNew={link.isNew} onGrammar={onGrammar} /> : null}
        {block.rows.map((row, n) => (
          <Point key={n} name={row.text} meaning={row.meaning} patternId={row.patternId} isNew={row.isNew} onGrammar={onGrammar} />
        ))}
      </View>
    </View>
  );
}

/**
 * How the line works, over the card (docs/songs.md 11.10): the line and its English, the same phrases in the order English
 * has them, then each phrase with what it belongs to and the endings that make it so. What a word means is a tap on the
 * line away, so it is not here.
 */
export function BreakdownSheet({ pieces, text, translation, machine, credit, lesson, onGrammar, onClose, bottomInset, reduceMotion }: BreakdownSheetProps) {
  const { blocks, order } = useMemo(() => lineBreakdown(pieces, lesson, translation), [pieces, lesson, translation]);
  const url = credit?.url;
  return (
    <Sheet title="Breakdown" onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Text style={styles.line}>{text}</Text>
        {translation ? (
          <Text style={styles.translation}>
            {machine ? <Text style={styles.isNew}>✦ </Text> : null}
            {translation}
          </Text>
        ) : null}
        {order.length > 0 ? (
          <View style={styles.order}>
            <Text style={styles.caption}>In English order</Text>
            {order.map((clause, n) => (
              <View key={n} style={styles.clause} accessible accessibilityLabel={clause.map(plainText).join(', ')}>
                {clause.map((bits, k) => (
                  <Text key={k} style={[styles.chunk, styles.english]}>
                    <English bits={bits} />
                  </Text>
                ))}
              </View>
            ))}
            <Text style={[styles.caption, styles.second]}>In Japanese order</Text>
          </View>
        ) : null}
        {blocks.map((block, n) => (
          <Block key={n} block={block} onGrammar={onGrammar} />
        ))}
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
  content: {
    paddingBottom: Spacing.sm,
  },
  line: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    lineHeight: 26,
    color: R.text,
  },
  translation: {
    marginTop: Spacing.xs,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
    color: R.textSecondary,
  },
  order: {
    marginTop: Spacing.md,
  },
  caption: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    lineHeight: 16,
    color: R.textSecondary,
  },
  second: {
    marginTop: Spacing.md,
  },
  clause: {
    marginTop: Spacing.xs,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  chunk: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    backgroundColor: Tint.chunk,
  },
  block: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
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
    lineHeight: 15,
    color: R.textSecondary,
  },
  phrase: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    lineHeight: 26,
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
