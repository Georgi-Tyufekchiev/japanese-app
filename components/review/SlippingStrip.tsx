import { RotateCcw } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { NoteCard } from '@/components/NoteCard';
import { Fonts, IconSize, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getWordsSharingReading } from '@/services/db';
import type { KanjiDetails, Word, WordDetails } from '@/types/kanji';

const MIXED_UP_SHOWN = 4;

interface SlippingStripProps {
  /** How often the card has been forgotten (FSRS lapses). */
  lapses: number;
  subject: { kind: 'kanji'; kanji: KanjiDetails } | { kind: 'word'; word: WordDetails };
  onNoteSaved: (note: string | null) => void;
}

/**
 * On the back of a card that keeps slipping (SLIP_LAPSES): its note, to edit right there (a mnemonic often makes it
 * stick), and what it may be mixed up with: a kanji's lookalikes, or the words read the same.
 */
export function SlippingStrip({ lapses, subject, onNoteSaved }: SlippingStripProps) {
  const { colors } = useTheme();
  const [sameReading, setSameReading] = useState<{ wordId: number; words: Word[] } | null>(null);
  const wordId = subject.kind === 'word' ? subject.word.id : null;

  useEffect(() => {
    if (wordId === null) return;
    let active = true;
    getWordsSharingReading(wordId, MIXED_UP_SHOWN)
      .then((words) => {
        if (active) setSameReading({ wordId, words });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [wordId]);

  const mixedUp =
    subject.kind === 'kanji'
      ? subject.kanji.lookalikes.slice(0, MIXED_UP_SHOWN).map((k) => ({ key: k.id, text: k.literal, meaning: k.meanings[0] ?? '' }))
      : sameReading?.wordId === wordId
        ? sameReading.words.map((w) => ({ key: w.id, text: w.word, meaning: w.meaning }))
        : [];

  return (
    <View style={[styles.strip, { borderTopColor: colors.border }]}>
      <View style={styles.head}>
        <RotateCcw size={IconSize.sm} color={colors.amber} />
        <Text style={[styles.title, { color: colors.amberText }]}>Keeps slipping · forgotten {lapses} times</Text>
      </View>
      <NoteCard
        subject={
          subject.kind === 'kanji'
            ? { kind: 'kanji', id: subject.kanji.id, literal: subject.kanji.literal }
            : { kind: 'word', id: subject.word.id, text: subject.word.word }
        }
        note={subject.kind === 'kanji' ? subject.kanji.note : subject.word.note}
        onSaved={onNoteSaved}
      />
      {mixedUp.length > 0 ? (
        <View style={styles.mixedUp}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {subject.kind === 'kanji' ? 'Looks like' : 'Also read the same'}
          </Text>
          {mixedUp.map((item) => (
            <View key={item.key} style={styles.row}>
              <Text style={[styles.text, { color: colors.text }]}>{item.text}</Text>
              <Text style={[styles.meaning, { color: colors.textSecondary }]}>
                {item.meaning}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // No box: a hairline sets it off from the card's facts above, and amber marks it as guidance.
  strip: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.md,
    gap: Spacing.sm,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  title: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  mixedUp: {
    gap: Spacing.xs,
  },
  label: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.sm,
  },
  text: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
  },
  meaning: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
  },
});
