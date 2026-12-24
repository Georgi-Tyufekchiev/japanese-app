import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PRESSED_OPACITY, SECTION_TITLE_STYLE, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Piece } from '@/utils/sentence';
import type { Phrase, PhraseRole, SentenceCard as Card } from '@/utils/sentenceCard';

interface SentenceCardProps {
  /** One card per sentence (sentenceCards in utils/sentenceCard.ts). */
  cards: readonly (Card & { text: string })[];
  /** Tapping a phrase goes to its word (its row on the breakdown, its page from a saved line). */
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
 * How a sentence is built, under that heading on the breakdown and saved line pages: what kind of sentence it is, its
 * phrases (the Japanese, then its role and English, a hairline between) and notes from rules. The translation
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
            <Text style={[styles.type, { color: colors.text }]}>{card.type.label}</Text>
            <View>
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
                <Text style={[styles.heading, { color: colors.text }]}>Notes</Text>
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
  const said = `${phrase.text}: ${phrase.label}${phrase.english ? `, ${phrase.english}` : ''}`;
  const content = (
    <>
      <Text style={[styles.phrase, { color: colors.text }]}>{phrase.text}</Text>
      <Text style={[styles.label, { color }]}>{phrase.label}</Text>
      {phrase.english ? <Text style={[styles.english, { color: colors.textSecondary }]}>{phrase.english}</Text> : null}
    </>
  );
  const row = [styles.row, { borderBottomColor: colors.border }, nested && [styles.nested, { borderLeftColor: colors.textSecondary }]];
  return onPress ? (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={said}
      style={({ pressed }) => [row, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      {content}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={said} style={row}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { gap: Spacing.md },
  sentence: { gap: Spacing.xs, paddingTop: Spacing.xs },
  sentenceText: { ...TextStyles.jpSentence, paddingTop: Spacing.sm },
  type: { ...TextStyles.rowTitle },
  heading: { ...SECTION_TITLE_STYLE, marginTop: Spacing.sm },
  row: { minHeight: 44, gap: 2, paddingVertical: Spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  // A clause that describes a noun, drawn together.
  nested: { borderLeftWidth: 2, paddingLeft: Spacing.ms },
  phrase: { ...TextStyles.jpRow },
  label: { ...TextStyles.meta },
  english: { ...TextStyles.rowDetail },
  note: { ...TextStyles.rowDetail },
});
