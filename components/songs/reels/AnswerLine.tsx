import { useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { knowledgeOf, type FeedLine, type FuriganaPart, type Knowledge, type SongPiece } from '@/utils/reelsFeed';
import { isTappable } from '@/utils/reelsGrammar';
import { isAnswerPiece } from '@/utils/reelsQuiz';
import { lineClusters, pieceWindows, SWEEP_DIM } from '@/utils/reelsView';

import { sungSize, UnderlineBar, type MeasurableNode, type WordTap } from './LyricLine';
import { LYRIC_SHADOW, R, TEXT_SHADOW, Tint } from './palette';

/**
 * How the line of a quiz or Remember card shows its word (docs/songs.md 13.2):
 *   blank: the word is an amber box on the baseline (a hearing question); after a wrong pick (`hint`) the word stands in
 *     it in amber and lights up as the sweep reaches it (no sweep under Reduce Motion: it just shows);
 *   highlight: the word stands out (a meaning question), amber when new, sage when saved.
 * Once the right word is picked the card is a plain line card (LyricLine), not this.
 */
export type AnswerMode = 'blank' | 'highlight';

interface AnswerLineProps {
  pieces: readonly SongPiece[];
  /** The lines of a phrase made of several. */
  parts?: FeedLine['parts'];
  answer: SongPiece;
  mode: AnswerMode;
  /** A wrong pick was made: the answer shows in the blank. */
  hint: boolean;
  /** 0 → 1 while the clip plays (the pieces brighten one by one); null: none. */
  sweep: Animated.Value | null;
  knowledge: Knowledge;
  furigana: boolean;
  fontSize: number;
  /** The piece whose word is open in the panel. */
  picked?: number | null;
  /** The other words of the line can be tapped as on a line card; the one that is asked cannot. */
  onWordPress?: (tap: WordTap) => void;
}

const partsOf = (piece: SongPiece): FuriganaPart[] => (piece.furigana.length > 0 ? piece.furigana : [{ text: piece.surface, reading: null }]);

/** The letters of a piece with their readings over them (only a word with a reading has their row; the pieces stand on their letters). */
function Glyphs({ piece, readings, fontSize: lineSize, color, shadow }: { piece: SongPiece; readings: boolean; fontSize: number; color: string; shadow: object }) {
  const fontSize = sungSize(piece, lineSize);
  const reserve = readings && partsOf(piece).some((part) => part.reading);
  const readingSize = Math.max(Type.xs, Math.round(fontSize * 0.42));
  return (
    <View style={styles.units}>
      {partsOf(piece).map((part, n) => (
        <View key={n} style={styles.unit}>
          {reserve ? (
            <Text maxFontSizeMultiplier={1.2} style={[styles.reading, { fontSize: readingSize, lineHeight: Math.round(readingSize * 1.3) }]}>
              {part.reading ?? ' '}
            </Text>
          ) : null}
          <Text maxFontSizeMultiplier={1.2} style={[styles.base, shadow, { color, fontSize, lineHeight: Math.round(fontSize * 1.3) }]}>
            {part.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** One piece's place in the line: its opacity follows the sweep over its share of the line. */
function Lit({ sweep, start, end, from, children }: { sweep: Animated.Value | null; start: number; end: number; from: number; children: ReactNode }) {
  if (!sweep) return <View style={styles.piece}>{children}</View>;
  const opacity = sweep.interpolate({ inputRange: [start, Math.max(end, start + 0.0001)], outputRange: [from, 1], extrapolate: 'clamp' });
  return <Animated.View style={[styles.piece, { opacity }]}>{children}</Animated.View>;
}

export function AnswerLine({ pieces, parts, answer, mode, hint, sweep, knowledge, furigana, fontSize, picked = null, onWordPress }: AnswerLineProps) {
  const nodes = useRef(new Map<number, MeasurableNode | null>());
  // The answer's readings show when it does (a meaning question, or the word lit); the others by the learner's setting.
  const windows = pieceWindows(pieces, parts);
  const bar = <View style={styles.bar} />;
  const drawPiece = (n: number) => {
    const piece = pieces[n];
    const w = windows[n];
    if (!isAnswerPiece(piece, answer)) {
      const glyphs = (
        <>
          <Glyphs piece={piece} readings={furigana} fontSize={fontSize} color={R.text} shadow={LYRIC_SHADOW} />
          {bar}
        </>
      );
      return (
        <Lit key={n} sweep={sweep} start={w.start} end={w.end} from={SWEEP_DIM}>
          {onWordPress && isTappable(piece) ? (
            <Pressable
              ref={(ref) => {
                nodes.current.set(n, ref as unknown as MeasurableNode | null);
              }}
              onPress={(event) => onWordPress({ index: n, node: nodes.current.get(n) ?? null, pageX: event.nativeEvent.pageX ?? 0, pageY: event.nativeEvent.pageY ?? 0 })}
              accessibilityRole="button"
              accessibilityLabel={piece.surface}
              style={[styles.tappable, picked === n && styles.picked]}
            >
              {glyphs}
            </Pressable>
          ) : (
            glyphs
          )}
        </Lit>
      );
    }
    const chars = Math.max(1, Array.from(piece.surface).length);
    if (mode === 'blank' && !hint) {
      return (
        <View key={n} style={styles.piece} accessible accessibilityLabel="blank">
          <View style={[styles.slot, { width: Math.round((Math.max(2, chars) + 0.4) * fontSize), height: Math.round(fontSize * 1.3) }]} />
          {bar}
        </View>
      );
    }
    if (mode === 'blank') {
      return (
        <Lit key={n} sweep={sweep} start={w.start} end={w.end} from={0.25}>
          <Glyphs piece={piece} readings fontSize={fontSize} color={R.amberText} shadow={LYRIC_SHADOW} />
          <View style={[styles.bar, styles.barAmber]} />
        </Lit>
      );
    }
    const saved = knowledgeOf(knowledge, piece.wordId as number) === 'learning';
    return (
      <View key={n} style={[styles.piece, styles.highlight, { backgroundColor: saved ? Tint.sage : Tint.amber }]}>
        <Glyphs piece={piece} readings fontSize={fontSize} color={R.text} shadow={LYRIC_SHADOW} />
        <UnderlineBar kind={saved ? 'saved' : 'new'} chars={chars} fontSize={fontSize} />
      </View>
    );
  };
  // Wrapped only between words, as on a line card: a particle stays with its word.
  return (
    <View style={styles.line}>
      {lineClusters(pieces).map((cluster) => (
        <View key={cluster.pieces[0]} style={[styles.cluster, cluster.space && { marginRight: Math.round(fontSize * 0.26) }]}>
          {cluster.pieces.map(drawPiece)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'flex-end',
    rowGap: 4,
    columnGap: 2,
  },
  cluster: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    columnGap: 2,
  },
  piece: {
    alignItems: 'center',
  },
  units: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  unit: {
    alignItems: 'center',
  },
  reading: {
    fontFamily: Fonts.ui,
    color: R.text,
    ...TEXT_SHADOW,
  },
  base: {
    fontFamily: Fonts.kanjiBold,
  },
  bar: {
    height: 3,
    marginTop: 4,
  },
  barAmber: {
    backgroundColor: R.amberText,
    borderRadius: 2,
  },
  slot: {
    backgroundColor: Tint.amberSlot,
    borderBottomWidth: 5,
    borderBottomColor: R.amberText,
    borderTopLeftRadius: Radius.sm,
    borderTopRightRadius: Radius.sm,
  },
  tappable: {
    alignItems: 'center',
    borderRadius: Radius.sm,
  },
  picked: {
    backgroundColor: Tint.picked,
  },
  highlight: {
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.sm,
  },
});
