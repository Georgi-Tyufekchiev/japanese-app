import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { Fonts, Type } from '@/constants/theme';
import { knowledgeOf, type FuriganaPart, type Knowledge, type SongPiece } from '@/utils/reelsFeed';
import { isAnswerPiece } from '@/utils/reelsQuiz';

import { UnderlineBar } from './LyricLine';
import { LYRIC_SHADOW, R, TEXT_SHADOW, Tint } from './palette';

/**
 * How the line of a quiz or a Remember card shows its word:
 *   blank: the word is an amber box on the baseline (a hearing quiz); once answered, the word drops into it in sage;
 *   highlight: the word stands out (a meaning quiz), amber when new, sage when saved;
 *   target: a saved word, white with a sage glow and dotted line (a Remember card); its furigana waits for the answer.
 */
export type AnswerMode = 'blank' | 'highlight' | 'target';

interface AnswerLineProps {
  pieces: readonly SongPiece[];
  answer: SongPiece;
  mode: AnswerMode;
  /** Answered (quiz) or shown (Remember). */
  settled: boolean;
  knowledge: Knowledge;
  furigana: boolean;
  fontSize: number;
  reduceMotion: boolean;
}

const partsOf = (piece: SongPiece): FuriganaPart[] => (piece.furigana.length > 0 ? piece.furigana : [{ text: piece.surface, reading: null }]);

/** Does this piece show its readings? Every piece when the learner's furigana is on; the answer's own rule decides for the answer. */
function readingsShown(piece: SongPiece, answer: SongPiece, mode: AnswerMode, settled: boolean, furigana: boolean): boolean {
  if (!isAnswerPiece(piece, answer)) return furigana;
  if (mode === 'blank') return settled;
  if (mode === 'highlight') return true;
  return settled;
}

/** The letters of a piece with their readings over them (a row of readings is kept when `reserve`, so all pieces stand level). */
function Glyphs({ piece, readings, reserve, fontSize, color, shadow }: { piece: SongPiece; readings: boolean; reserve: boolean; fontSize: number; color: string; shadow: object }) {
  const readingSize = Math.max(Type.xs, Math.round(fontSize * 0.42));
  return (
    <View style={styles.units}>
      {partsOf(piece).map((part, n) => (
        <View key={n} style={styles.unit}>
          {reserve ? (
            <Text maxFontSizeMultiplier={1.2} style={[styles.reading, { fontSize: readingSize, lineHeight: Math.round(readingSize * 1.3) }]}>
              {readings && part.reading ? part.reading : ' '}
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

/** The word in its box after the answer: it drops in from above (no drop under Reduce Motion). */
function Dropped({ children, reduceMotion }: { children: ReactNode; reduceMotion: boolean }) {
  const [drop] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) return;
    const animation = Animated.timing(drop, { toValue: 1, duration: 480, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [drop, reduceMotion]);
  const translateY = drop.interpolate({ inputRange: [0, 1], outputRange: [-46, 0] });
  return <Animated.View style={{ opacity: drop, transform: [{ translateY }] }}>{children}</Animated.View>;
}

export function AnswerLine({ pieces, answer, mode, settled, knowledge, furigana, fontSize, reduceMotion }: AnswerLineProps) {
  const reserve = pieces.some((p) => readingsShown(p, answer, mode, settled, furigana) && partsOf(p).some((part) => part.reading));
  const bar = <View style={styles.bar} />;
  return (
    <View style={styles.line}>
      {pieces.map((piece, n) => {
        if (!isAnswerPiece(piece, answer)) {
          return (
            <View key={n} style={styles.piece}>
              <Glyphs piece={piece} readings={furigana} reserve={reserve} fontSize={fontSize} color={R.text} shadow={LYRIC_SHADOW} />
              {bar}
            </View>
          );
        }
        const chars = Math.max(1, Array.from(piece.surface).length);
        if (mode === 'blank' && !settled) {
          const readingSize = Math.max(Type.xs, Math.round(fontSize * 0.42));
          return (
            <View key={n} style={styles.piece} accessible accessibilityLabel="blank">
              {reserve ? <View style={{ height: Math.round(readingSize * 1.3) }} /> : null}
              <View style={[styles.slot, { width: Math.round((Math.max(2, chars) + 0.4) * fontSize), height: Math.round(fontSize * 1.3) }]} />
              {bar}
            </View>
          );
        }
        if (mode === 'blank') {
          return (
            <Dropped key={n} reduceMotion={reduceMotion}>
              <View style={styles.piece}>
                <Glyphs piece={piece} readings reserve={reserve} fontSize={fontSize} color={R.sageText} shadow={LYRIC_SHADOW} />
                <View style={[styles.bar, styles.barSage]} />
              </View>
            </Dropped>
          );
        }
        if (mode === 'highlight') {
          const saved = knowledgeOf(knowledge, piece.wordId as number) === 'learning';
          return (
            <View key={n} style={[styles.piece, styles.highlight, { backgroundColor: saved ? Tint.sage : Tint.amber }]}>
              <Glyphs piece={piece} readings reserve={reserve} fontSize={fontSize} color={R.text} shadow={LYRIC_SHADOW} />
              <UnderlineBar kind={saved ? 'saved' : 'new'} chars={chars} fontSize={fontSize} />
            </View>
          );
        }
        return (
          <View key={n} style={[styles.piece, styles.target]}>
            <Glyphs piece={piece} readings={settled} reserve={reserve} fontSize={fontSize} color={R.text} shadow={styles.glow} />
            <UnderlineBar kind="saved" chars={chars} fontSize={fontSize} />
          </View>
        );
      })}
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
    fontFamily: Fonts.uiBold,
  },
  bar: {
    height: 3,
    marginTop: 4,
  },
  barSage: {
    backgroundColor: R.sageText,
    borderRadius: 2,
  },
  slot: {
    backgroundColor: Tint.amberSlot,
    borderBottomWidth: 5,
    borderBottomColor: R.amberText,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
  highlight: {
    paddingHorizontal: 5,
    borderRadius: 8,
  },
  target: {
    paddingHorizontal: 6,
  },
  glow: {
    textShadowColor: Tint.sageGlow,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 18,
  },
});
