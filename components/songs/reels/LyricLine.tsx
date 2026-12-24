import { memo, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import { Fonts, Radius, Type } from '@/constants/theme';
import { asSung } from '@/utils/lineBreakdown';
import type { FeedLine, Knowledge, SongPiece } from '@/utils/reelsFeed';
import { isTappable } from '@/utils/reelsGrammar';
import { hasJapanese } from '@/utils/songLines';
import { isAnswerPiece } from '@/utils/reelsQuiz';
import { glossLabel, lineClusters, pieceWindows, SWEEP_DIM, underlineOf, type Underline } from '@/utils/reelsView';

import { LYRIC_SHADOW, R, TEXT_SHADOW, Tint } from './palette';

/** What a tapped word gives the screen: its place in the line, a node to measure, and where the finger was. */
export interface WordTap {
  index: number;
  node: MeasurableNode | null;
  pageX: number;
  pageY: number;
}
export interface MeasurableNode {
  measureInWindow?: (callback: (x: number, y: number, width: number, height: number) => void) => void;
}

interface LyricLineProps {
  pieces: readonly SongPiece[];
  /** The lines of a phrase made of several. */
  parts?: FeedLine['parts'];
  /** The line as plain text, for a line that has no pieces. */
  text: string;
  knowledge: Knowledge;
  furigana: boolean;
  fontSize: number;
  /** 0 → 1 over the line while the clip plays: the pieces brighten one by one. null: no sweep (every piece fully bright). */
  sweep: Animated.Value | null;
  /** The piece whose word is open in the panel. */
  picked?: number | null;
  /** The word a quiz just asked: it stays lit in the opened line. */
  lit?: SongPiece | null;
  onWordPress: (tap: WordTap) => void;
  /** A word held down: it is copied. */
  onWordHold?: (index: number) => void;
}

/** English and its marks (What's, me?) between the Japanese are sung, not studied: a step smaller than the line. */
const SUNG_ENGLISH = 0.7;
export const sungSize = (piece: SongPiece, fontSize: number): number => (hasJapanese(piece.surface) || !/[A-Za-z0-9(),.&'’"“”?!:;…-]/.test(piece.surface) ? fontSize : Math.round(fontSize * SUNG_ENGLISH));

const DOT = 3;
const DOT_GAP = 3;

/** The amber bar or the dotted sage line under a word (clipped to the word's width, so any word fits). */
export function UnderlineBar({ kind, chars, fontSize }: { kind: Underline; chars: number; fontSize: number }) {
  if (kind === 'none') return <View style={styles.bar} />;
  if (kind === 'new') return <View style={[styles.bar, styles.barNew]} />;
  const count = Math.ceil((Math.max(1, chars) * fontSize) / (DOT + DOT_GAP)) + 2;
  return (
    <View style={[styles.bar, styles.barDots]}>
      <View style={styles.dots}>
        {Array.from({ length: count }, (_, n) => (
          <View key={n} style={styles.dot} />
        ))}
      </View>
    </View>
  );
}

/** One piece: furigana over its base (per part), the underline under it. Never breaks inside. */
function PieceBody({ piece, kind, furigana, fontSize: lineSize }: { piece: SongPiece; kind: Underline; furigana: boolean; fontSize: number }) {
  const fontSize = sungSize(piece, lineSize);
  const readingSize = Math.max(Type.xs, Math.round(fontSize * 0.42));
  const parts = piece.furigana.length > 0 ? piece.furigana : [{ text: piece.surface, reading: null }];
  // Only a word with a reading has the row for it: the pieces stand on their letters, and a row of kana or English has no hole over it.
  const anyReading = furigana && parts.some((p) => p.reading);
  return (
    <View style={styles.pieceBody}>
      <View style={styles.units}>
        {parts.map((part, n) => (
          <View key={n} style={styles.unit}>
            {anyReading ? (
              <Text
                maxFontSizeMultiplier={1.2}
                style={[styles.reading, { fontSize: readingSize, lineHeight: Math.round(readingSize * 1.3) }]}
              >
                {part.reading ?? ' '}
              </Text>
            ) : null}
            <Text maxFontSizeMultiplier={1.2} style={[styles.base, { fontSize, lineHeight: Math.round(fontSize * 1.3) }]}>
              {part.text}
            </Text>
          </View>
        ))}
      </View>
      <UnderlineBar kind={kind} chars={Array.from(piece.surface).length} fontSize={fontSize} />
    </View>
  );
}

interface PieceViewProps {
  piece: SongPiece;
  index: number;
  kind: Underline;
  furigana: boolean;
  picked: boolean;
  lit: boolean;
  /** The space after a word belongs to it: a tap there is still a tap on the word. */
  gap: number;
  fontSize: number;
  opacity: Animated.AnimatedInterpolation<number> | number;
  onWordPress: (tap: WordTap) => void;
  onWordHold?: (index: number) => void;
}

function PieceView({ piece, index, kind, furigana, picked, lit, gap, fontSize, opacity, onWordPress, onWordHold }: PieceViewProps) {
  const node = useRef<MeasurableNode | null>(null);
  const canTap = isTappable(piece);
  const body = <PieceBody piece={piece} kind={kind} furigana={furigana} fontSize={fontSize} />;
  return (
    <Animated.View style={[styles.piece, { opacity }]}>
      {canTap ? (
        <Pressable
          ref={(ref) => {
            node.current = ref as unknown as MeasurableNode | null;
          }}
          onPress={(event: GestureResponderEvent) =>
            onWordPress({ index, node: node.current, pageX: event.nativeEvent.pageX ?? 0, pageY: event.nativeEvent.pageY ?? 0 })
          }
          onLongPress={onWordHold ? () => onWordHold(index) : undefined}
          style={{ paddingRight: gap }}
          accessibilityRole="button"
          accessibilityState={{ selected: picked }}
          accessibilityLabel={`${piece.surface}${piece.gloss ? `, ${glossLabel(asSung(piece))}` : ''}`}
        >
          <View style={[styles.pad, (picked || lit) && styles.picked]}>{body}</View>
        </Pressable>
      ) : (
        <View style={[styles.padTight, { paddingRight: gap }]}>{body}</View>
      )}
    </Animated.View>
  );
}

/**
 * The line, large, wrapping only between words (`lineClusters`). New words are underlined amber, saved ones dotted sage, known ones plain.
 * While the clip plays the pieces brighten one by one (`sweep`): opacity 0.7 → 1, each over its share of the line.
 */
export const LyricLine = memo(function LyricLine({ pieces, parts, text, knowledge, furigana, fontSize, sweep, picked = null, lit = null, onWordPress, onWordHold }: LyricLineProps) {
  if (pieces.length === 0) {
    return (
      <Text style={[styles.base, { fontSize, lineHeight: Math.round(fontSize * 1.5) }]}>
        {text}
      </Text>
    );
  }
  const windows = pieceWindows(pieces, parts);
  const gap = Math.round(fontSize * 0.26);
  return (
    <View style={styles.line}>
      {lineClusters(pieces).map((cluster) => (
        <View key={cluster.pieces[0]} style={styles.cluster}>
          {cluster.pieces.map((n, at) => {
            const w = windows[n];
            const opacity = sweep
              ? sweep.interpolate({ inputRange: [w.start, Math.max(w.end, w.start + 0.0001)], outputRange: [SWEEP_DIM, 1], extrapolate: 'clamp' })
              : 1;
            return (
              <PieceView
                key={n}
                piece={pieces[n]}
                index={n}
                kind={underlineOf(pieces[n], knowledge)}
                furigana={furigana}
                picked={picked === n}
                lit={!!lit && isAnswerPiece(pieces[n], lit)}
                gap={cluster.space && at === cluster.pieces.length - 1 ? gap : 0}
                fontSize={fontSize}
                opacity={opacity}
                onWordPress={onWordPress}
                onWordHold={onWordHold}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
  },
  cluster: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  // Each piece carries its own padding (the word's hit area) instead of a gap or a hitSlop, so two hit areas never
  // overlap. A one-kana word stays as narrow as it is written: widened to 44 it tore holes in the line.
  pad: {
    paddingHorizontal: 2,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  /** Marks and English words: set as text, with only the row's height kept. */
  padTight: {
    paddingVertical: 3,
  },
  picked: {
    backgroundColor: Tint.picked,
  },
  piece: {
    alignItems: 'center',
  },
  pieceBody: {
    alignItems: 'stretch',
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
    color: R.text,
    ...LYRIC_SHADOW,
  },
  bar: {
    height: 3,
    marginTop: 4,
    borderRadius: 2,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
  },
  barNew: {
    backgroundColor: R.amberText,
  },
  barDots: {
    backgroundColor: 'transparent',
  },
  /** Out of the layout: the row of dots is a little longer than the word and must not widen it. */
  dots: {
    position: 'absolute',
    left: 0,
    flexDirection: 'row',
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    marginRight: DOT_GAP,
    backgroundColor: R.sageText,
  },
});
