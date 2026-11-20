import { StyleSheet, Text, View } from 'react-native';

import { Fonts, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { DialogueLineWords } from '@/services/db/speakingTest';

interface LineNotesProps {
  words: DialogueLineWords;
  /** The learner's lesson: patterns from later lessons (or outside the book) are shown apart, in amber. */
  lesson: number | null;
  /** A pattern the conversation aims at: named first when the line uses it. */
  targetId?: string | null;
  /** Leave out "Uses …" (the learner's own lines). */
  hideUsed?: boolean;
}

/** Under a line of the speaking test: the source's words it uses, words not yet met, and its grammar. */
export function LineNotes({ words, lesson, targetId = null, hideUsed = false }: LineNotesProps) {
  const { colors } = useTheme();
  // Without a lesson there is no ceiling: every pattern is just grammar.
  const known = words.patterns.filter((p) => lesson === null || (p.lesson !== null && p.lesson <= lesson));
  const later = words.patterns.filter((p) => !known.includes(p));
  const hit = targetId !== null && words.patterns.some((p) => p.id === targetId);
  const quiet = [styles.note, { color: colors.textSecondary }];
  const amber = [styles.note, { color: colors.amberText }];
  return (
    <View style={styles.notes}>
      {!hideUsed && words.used.length > 0 ? <Text style={quiet}>Uses {words.used.join(' · ')}</Text> : null}
      {words.unmet.length > 0 ? <Text style={amber}>New {words.unmet.join(' · ')}</Text> : null}
      {known.length > 0 ? (
        <Text style={quiet}>
          {hit ? <Text style={{ color: colors.indigoText }}>✓ target  </Text> : null}
          Grammar {known.map((p) => p.name).join(' · ')}
        </Text>
      ) : null}
      {later.length > 0 ? <Text style={amber}>Later {later.map((p) => (p.lesson ? `${p.name} (L${p.lesson})` : p.name)).join(' · ')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  notes: {
    gap: 2,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    lineHeight: 16,
  },
});
