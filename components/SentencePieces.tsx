import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RubyText } from '@/components/RubyText';
import { Fonts, Spacing, Type, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { wordGroup } from '@/utils/conjugation';
import { surfaceFurigana, type Piece, type WordMatch } from '@/utils/sentence';

type Colors = ReturnType<typeof useTheme>['colors'];

const OPENING = /^[「『（(【［]+$/;

/** Accent per kind of piece: verbs indigo, い-adjectives sage, な-adjectives amber, の-adjectives like nouns, grammar a quiet secondary (vermilion is a miss). */
export function pieceAccent(piece: Piece, match: WordMatch | null, colors: Colors): string {
  if (piece.kind === 'grammar') return colors.textSecondary;
  if (piece.kind !== 'word' || !match) return colors.textSecondary;
  const group = wordGroup(match.word.conjugation);
  if (group === 'i-adjective') return colors.sage;
  if (group === 'na-adjective') return colors.amber;
  if (group === 'no-adjective') return colors.text;
  if (group) return colors.indigo;
  return colors.text;
}

/** Furigana for a word piece as matched by `match` (the learner may have picked another word). */
export function pieceFurigana(piece: Extract<Piece, { kind: 'word' }>, match: WordMatch) {
  return match === piece.match ? piece.furigana : surfaceFurigana(match.word, piece.text);
}

interface SentencePiecesProps {
  pieces: readonly Piece[];
  fontSize?: number;
  furigana?: boolean;
  /** Indexes of pieces to highlight (e.g. where a grammar pattern appears). */
  highlight?: readonly number[];
  /** The word chosen for a piece, when the learner picked an alternative (by piece start). */
  picked?: Record<number, WordMatch>;
  onPressPiece?: (piece: Piece) => void;
  /** Set as plain text: no line under each word in its kind's colour (Today). */
  plain?: boolean;
}

/** A broken-down sentence: each piece with furigana, underlined in its kind's colour. */
export function SentencePieces({
  pieces,
  fontSize = Type.xl,
  furigana = true,
  highlight = [],
  picked = {},
  onPressPiece,
  plain = false,
}: SentencePiecesProps) {
  const { colors } = useTheme();
  // Punctuation wraps with the word it belongs to (a closing mark with the one before, an opening one with the one
  // after), so no line starts with 。 or ends with 「.
  const groups: number[][] = [];
  let opening: number[] = [];
  pieces.forEach((piece, index) => {
    if (piece.kind === 'punctuation' && OPENING.test(piece.text)) opening.push(index);
    else if (piece.kind === 'punctuation' && groups.length > 0 && opening.length === 0) groups[groups.length - 1].push(index);
    else {
      groups.push([...opening, index]);
      opening = [];
    }
  });
  if (opening.length > 0) groups.push(opening);

  const draw = (piece: Piece, index: number) => {
    if (piece.kind === 'punctuation') {
      return (
        <Text key={piece.start} style={[styles.punctuation, { color: colors.text, fontSize }]}>
          {piece.text}
        </Text>
      );
    }
    const match = piece.kind === 'word' ? (picked[piece.start] ?? piece.match) : null;
    const accent = pieceAccent(piece, match, colors);
    const segments = piece.kind === 'word' && match ? pieceFurigana(piece, match) : piece.furigana;
    const highlighted = highlight.includes(index);
    const look = (pressed: boolean) => [
      plain ? styles.plainPiece : styles.piece,
      {
        borderBottomColor: accent,
        borderStyle: piece.kind === 'unknown' ? ('dashed' as const) : ('solid' as const),
        backgroundColor: highlighted ? withAlpha(colors.amber, 0.25) : pressed ? withAlpha(accent, 0.15) : 'transparent',
      },
    ];
    const ruby = <RubyText segments={segments} fontSize={fontSize} hideReadings={!furigana} />;
    return onPressPiece ? (
      <Pressable
        key={piece.start}
        onPress={() => onPressPiece(piece)}
        accessibilityRole="button"
        accessibilityLabel={`${piece.text}: show details`}
        style={({ pressed }) => look(pressed)}
      >
        {ruby}
      </Pressable>
    ) : (
      <View key={piece.start} accessible accessibilityRole="text" accessibilityLabel={piece.text} style={look(false)}>
        {ruby}
      </View>
    );
  };

  return (
    <View style={styles.sentence}>
      {groups.map((group) => (
        <View key={pieces[group[0]].start} style={styles.group}>
          {group.map((index) => draw(pieces[index], index))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    maxWidth: '100%',
  },
  sentence: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    rowGap: Spacing.sm,
  },
  piece: {
    flexShrink: 1,
    borderBottomWidth: 2,
    marginHorizontal: 1,
    paddingHorizontal: 1,
    borderRadius: 3,
  },
  plainPiece: {
    flexShrink: 1,
    paddingHorizontal: 1,
    borderRadius: 3,
  },
  punctuation: {
    fontFamily: Fonts.ui,
  },
});
