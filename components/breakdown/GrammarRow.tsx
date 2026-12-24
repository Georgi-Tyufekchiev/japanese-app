import { StyleSheet, Text, View } from 'react-native';

import { PatternLinks } from '@/components/breakdown/PatternLinks';
import { RubyNote } from '@/components/RubyNote';
import { Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { GrammarPattern } from '@/utils/grammarPatterns';
import type { ReferenceLink } from '@/utils/referencePages';
import type { Piece } from '@/utils/sentence';

/** A particle, copula or ending: as written, what it does, and where to read more. */
export function GrammarRow({
  piece,
  patterns,
  onOpenPattern,
  reference,
}: {
  piece: Extract<Piece, { kind: 'grammar' }>;
  patterns: GrammarPattern[];
  onOpenPattern: (pattern: GrammarPattern) => void;
  reference?: ReferenceLink;
}) {
  const { colors } = useTheme();
  const { grammar } = piece;
  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <Text style={[styles.japanese, { color: colors.text }]}>{grammar.text}</Text>
      <RubyNote text={grammar.meaning} style={[styles.meaning, { color: colors.text }]} />
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        {[grammar.kind, grammar.reading ? `read ${grammar.reading}` : null].filter(Boolean).join(' · ')}
      </Text>
      <RubyNote text={grammar.note} style={[styles.note, { color: colors.textSecondary }]} />
      <PatternLinks patterns={patterns} onOpenPattern={onOpenPattern} reference={reference} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: Spacing.xs,
    paddingVertical: Spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  japanese: {
    ...TextStyles.jpRow,
  },
  meaning: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  meta: {
    ...TextStyles.meta,
  },
  note: {
    ...TextStyles.rowDetail,
  },
});
