import { memo, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import { Fonts, Radius, Type } from '@/constants/theme';
import type { FeedLine, Knowledge, SongPiece } from '@/utils/reelsFeed';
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
  /** A gloss in its own row under every word (particles and endings get none: the row was noise). */
  explain: boolean;
  fontSize: number;
  /** 0 → 1 over the line while the clip plays: the pieces brighten one by one. null: no sweep (every piece fully bright). */
  sweep: Animated.Value | null;
  /** The piece whose word is open in the panel. */
  picked?: number | null;
  onWordPress: (tap: WordTap) => void;
}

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
function PieceBody({ piece, kind, furigana, reserve, fontSize }: { piece: SongPiece; kind: Underline; furigana: boolean; reserve: boolean; fontSize: number }) {
  const readingSize = Math.max(Type.xs, Math.round(fontSize * 0.42));
  const parts = piece.furigana.length > 0 ? piece.furigana : [{ text: piece.surface, reading: null }];
  // Every piece of a line with furigana keeps the row for it, so the letters of all the pieces stand on one line.
  const anyReading = reserve;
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
                {furigana && part.reading ? part.reading : ' '}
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
  /** Some piece of the line has a reading to show (so every piece keeps the row for it). */
  reserve: boolean;
  explain: boolean;
  picked: boolean;
  fontSize: number;
  opacity: Animated.AnimatedInterpolation<number> | number;
  onWordPress: (tap: WordTap) => void;
}

function PieceView({ piece, index, kind, furigana, reserve, explain, picked, fontSize, opacity, onWordPress }: PieceViewProps) {
  const node = useRef<MeasurableNode | null>(null);
  const isWord = piece.kind === 'word' && piece.wordId != null;
  const gloss = explain && piece.kind === 'word' ? glossLabel(piece.gloss) : '';
  const body = <PieceBody piece={piece} kind={kind} furigana={furigana} reserve={reserve} fontSize={fontSize} />;
  return (
    <Animated.View style={[styles.piece, { opacity }]}>
      {isWord ? (
        <Pressable
          ref={(ref) => {
            node.current = ref as unknown as MeasurableNode | null;
          }}
          onPress={(event: GestureResponderEvent) =>
            onWordPress({ index, node: node.current, pageX: event.nativeEvent.pageX ?? 0, pageY: event.nativeEvent.pageY ?? 0 })
          }
          style={[styles.pad, picked && styles.picked]}
          accessibilityRole="button"
          accessibilityState={{ selected: picked }}
          accessibilityLabel={`${piece.surface}${piece.gloss ? `, ${glossLabel(piece.gloss)}` : ''}`}
        >
          {body}
        </Pressable>
      ) : (
        <View style={piece.kind === 'grammar' ? styles.pad : styles.padTight}>{body}</View>
      )}
      {explain ? (
        <Text
          numberOfLines={2}
          maxFontSizeMultiplier={1.2}
          style={[styles.gloss, { maxWidth: Math.round(fontSize * 2.6) }]}
        >
          {gloss}
        </Text>
      ) : null}
    </Animated.View>
  );
}

/**
 * The line, large, wrapping only between words (`lineClusters`). New words are underlined amber, saved ones dotted sage, known ones plain.
 * While the clip plays the pieces brighten one by one (`sweep`): opacity 0.7 → 1, each over its share of the line.
 */
export const LyricLine = memo(function LyricLine({ pieces, parts, text, knowledge, furigana, explain, fontSize, sweep, picked = null, onWordPress }: LyricLineProps) {
  if (pieces.length === 0) {
    return (
      <Text style={[styles.base, { fontSize, lineHeight: Math.round(fontSize * 1.5) }]}>
        {text}
      </Text>
    );
  }
  const windows = pieceWindows(pieces, parts);
  const reserve = furigana && pieces.some((p) => p.furigana.some((part) => part.reading));
  const gap = Math.round(fontSize * 0.26);
  return (
    <View style={styles.line}>
      {lineClusters(pieces).map((cluster) => (
        <View key={cluster.pieces[0]} style={[styles.cluster, cluster.space && { marginRight: gap }]}>
          {cluster.pieces.map((n) => {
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
                reserve={reserve}
                explain={explain}
                picked={picked === n}
                fontSize={fontSize}
                opacity={opacity}
                onWordPress={onWordPress}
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
    alignItems: 'flex-start',
  },
  cluster: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  // Each piece carries its own padding (the word's hit area) instead of a gap or a hitSlop, so two hit areas never
  // overlap. A one-kana word stays as narrow as it is written: widened to 44 it tore holes in the line.
  pad: {
    paddingHorizontal: 2,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  /** Marks and foreign words: set as text, with only the row's height kept. */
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
    fontFamily: Fonts.uiBold,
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
  gloss: {
    textAlign: 'center',
    fontFamily: Fonts.uiBold,
    fontSize: Type.xs,
    lineHeight: Math.round(Type.xs * 1.25),
    color: R.amberText,
    ...TEXT_SHADOW,
  },
});
