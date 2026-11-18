import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Radius, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Piece } from '@/utils/sentence';
import type { Phrase, PhraseRole, SentenceCard as Card } from '@/utils/sentenceCard';

interface SentenceCardProps {
  /** One card per sentence (sentenceCards in utils/sentenceCard.ts). */
  cards: readonly (Card & { text: string })[];
  /** Tapping a phrase jumps to its word's card below. */
  onPressPiece: (piece: Piece) => void;
}

/** Roles with a colour of their own: the core of the sentence stands out, the rest stays quiet. */
function roleColor(role: PhraseRole, colors: ReturnType<typeof useTheme>['colors']): string {
  if (role === 'predicate') return colors.indigoText;
  if (role === 'topic' || role === 'subject' || role === 'object') return colors.sageText;
  if (role === 'describes' || role === 'of') return colors.amberText;
  return colors.textSecondary;
}

/**
 * The sentence card's code-made parts on the breakdown screen: what kind of sentence it is, how it is built
 * (phrases, roles, what describes what, forms in plain English) and notes from rules. The translation
 * comes from the PC (docs/breakdown.md 4).
 */
export function SentenceCard({ cards, onPressPiece }: SentenceCardProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.cards}>
      {cards.map((card, cardIndex) => {
        // Phrases inside a clause that describes a noun are drawn together, with a line on the left.
        const inClause = new Set<number>();
        card.phrases.forEach((phrase, index) => {
          if (phrase.clauseStart === null) return;
          for (let i = phrase.clauseStart; i <= index; i += 1) inClause.add(i);
        });
        return (
          <View
            key={cardIndex}
            style={[styles.sentence, cardIndex > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}
          >
            {cards.length > 1 ? <Text style={[styles.sentenceText, { color: colors.text }]}>{card.text}</Text> : null}
            <Text style={[styles.type, { color: colors.amberText }]}>{card.type.label}</Text>
            <Text style={[styles.heading, { color: colors.textSecondary }]}>How it is built</Text>
            <View style={styles.phrases}>
              {card.phrases.map((phrase, index) => (
                <PhraseRow
                  key={`${phrase.first}:${phrase.text}`}
                  phrase={phrase}
                  nested={inClause.has(index)}
                  color={roleColor(phrase.role, colors)}
                  onPress={phrase.head ? () => onPressPiece(phrase.head!) : undefined}
                />
              ))}
            </View>
            {card.notes.length > 0 ? (
              <>
                <Text style={[styles.heading, { color: colors.textSecondary }]}>Notes</Text>
                {card.notes.map((note) => (
                  <Text key={note} style={[styles.note, { color: colors.text }]}>
                    · {note}
                  </Text>
                ))}
              </>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

interface PhraseRowProps {
  phrase: Phrase;
  nested: boolean;
  color: string;
  onPress?: () => void;
}

function PhraseRow({ phrase, nested, color, onPress }: PhraseRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${phrase.text}: ${phrase.label}${phrase.english ? `, ${phrase.english}` : ''}`}
      style={({ pressed }) => [
        styles.row,
        nested && { borderLeftColor: colors.amber, borderLeftWidth: 2, paddingLeft: Spacing.sm },
        { opacity: pressed ? 0.5 : 1 },
      ]}
    >
      <Text style={[styles.phrase, { color: colors.text }]}>{phrase.text}</Text>
      <View style={styles.rowText}>
        <Text style={[styles.label, { color }]}>{phrase.label}</Text>
        {phrase.english ? <Text style={[styles.english, { color: colors.textSecondary }]}>{phrase.english}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cards: { gap: Spacing.md },
  sentence: { gap: Spacing.sm, paddingTop: Spacing.xs },
  sentenceText: { fontFamily: Fonts.kanji, fontSize: Type.lg, paddingTop: Spacing.sm },
  type: { fontFamily: Fonts.latin, fontSize: Type.md, fontWeight: '600' },
  heading: { ...SECTION_TITLE_STYLE, fontSize: Type.xs, marginTop: Spacing.xs },
  phrases: { gap: Spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.sm,
  },
  phrase: { fontFamily: Fonts.kanji, fontSize: Type.lg, minWidth: 96, flexShrink: 0, maxWidth: '45%' },
  rowText: { flex: 1, gap: 2 },
  label: { fontFamily: Fonts.latin, fontSize: Type.sm, fontWeight: '600' },
  english: { fontFamily: Fonts.latin, fontSize: Type.sm },
  note: { fontFamily: Fonts.ui, fontSize: Type.md, lineHeight: 21 },
});
