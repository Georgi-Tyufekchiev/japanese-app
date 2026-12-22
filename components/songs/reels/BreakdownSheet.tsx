import { ChevronRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { breakDownTexts } from '@/services/db/breakdown';
import type { GrammarPoint } from '@/utils/reelsGrammar';
import type { Piece } from '@/utils/sentence';
import { sentenceCards, type Phrase, type PhraseRole } from '@/utils/sentenceCard';

import { R, Scrim } from './palette';
import { SHARED } from './shared';
import { Sheet } from './Sheet';

interface BreakdownSheetProps {
  /** The card's line as it is sung. */
  text: string;
  translation: string | null;
  /** The translation is Apple's (✦). */
  machine: boolean;
  grammar: readonly GrammarPoint[];
  onGrammar: (id: string) => void;
  onClose: () => void;
  bottomInset: number;
  reduceMotion: boolean;
}

interface Row {
  phrase: Phrase;
  /** The phrase's own pieces, without the marks after it. */
  pieces: Piece[];
  /** Inside a clause that describes a noun: a line on the left holds them together. */
  nested: boolean;
}

/** The phrases of the line with their part in it, from the app's own breakdown (`utils/sentenceCard.ts`). */
async function readRows(text: string): Promise<Row[]> {
  const [{ pieces }] = await breakDownTexts([text]);
  const rows: Row[] = [];
  let from = 0;
  for (const card of sentenceCards(pieces, { song: true })) {
    // A card counts from its own sentence's first piece.
    const own = pieces.slice(from);
    const nested = new Set<number>();
    card.phrases.forEach((phrase, n) => {
      if (phrase.clauseStart !== null) for (let k = phrase.clauseStart; k <= n; k++) nested.add(k);
    });
    card.phrases.forEach((phrase, n) => {
      const taken: Piece[] = [];
      let left = phrase.text.length;
      for (let k = phrase.first; k < own.length && left > 0; k++) {
        left -= own[k].text.length;
        if (own[k].kind !== 'punctuation') taken.push(own[k]);
      }
      rows.push({ phrase, pieces: taken, nested: nested.has(n) });
    });
    let length = card.text.length;
    while (from < pieces.length && length > 0) length -= pieces[from++].text.length;
  }
  return rows;
}

/** The core of the sentence has colours of its own, as on the Breakdown page. */
function roleColor(role: PhraseRole): string {
  if (role === 'predicate') return R.indigoText;
  if (role === 'topic' || role === 'subject' || role === 'object') return R.sageText;
  if (role === 'describes' || role === 'of') return R.amberText;
  return R.textSecondary;
}

function PhraseWords({ pieces }: { pieces: readonly Piece[] }) {
  const parts = pieces.flatMap((p) => (p.kind === 'punctuation' ? [{ text: p.text }] : p.furigana));
  const ruby = parts.some((p) => 'reading' in p && p.reading);
  return (
    <View style={styles.words}>
      {parts.map((part, n) => (
        <View key={n} style={styles.unit}>
          {ruby ? (
            <Text style={styles.reading} maxFontSizeMultiplier={1.2}>
              {('reading' in part && part.reading) || ' '}
            </Text>
          ) : null}
          <Text style={styles.word} maxFontSizeMultiplier={1.2}>
            {part.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The line taken apart, over the card: its English, each phrase with its part and meaning, and its grammar. */
export function BreakdownSheet({ text, translation, machine, grammar, onGrammar, onClose, bottomInset, reduceMotion }: BreakdownSheetProps) {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    let alive = true;
    readRows(text)
      .then((found) => alive && setRows(found))
      .catch(() => alive && setRows([]));
    return () => {
      alive = false;
    };
  }, [text]);
  return (
    <Sheet title="Breakdown" onClose={onClose} bottomInset={bottomInset} reduceMotion={reduceMotion}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {translation ? (
          <Text style={styles.english}>
            {machine ? <Text style={styles.machine}>✦ </Text> : null}
            {translation}
          </Text>
        ) : null}
        {rows === null ? <ActivityIndicator color={R.textSecondary} accessibilityLabel="Loading" /> : null}
        {rows?.length === 0 && grammar.length === 0 ? <Text style={styles.meaning}>Nothing to take apart here</Text> : null}
        {rows?.map(({ phrase, pieces, nested }, n) => (
          <View
            key={n}
            style={[styles.phrase, nested && styles.nested]}
            accessible
            accessibilityLabel={`${phrase.text}: ${phrase.label}${phrase.english ? `, ${phrase.english}` : ''}`}
          >
            <PhraseWords pieces={pieces} />
            <View style={styles.about}>
              {phrase.english ? <Text style={styles.gloss}>{phrase.english}</Text> : null}
              <Text style={[styles.role, { color: roleColor(phrase.role) }]}>{phrase.label}</Text>
            </View>
          </View>
        ))}
        {grammar.length > 0 ? (
          <>
            <Text style={styles.section} accessibilityRole="header">
              Grammar
            </Text>
            {grammar.map((point) => (
              <Pressable
                key={point.id}
                onPress={() => onGrammar(point.id)}
                accessibilityRole="button"
                accessibilityLabel={`${point.title}, ${point.meaning}${point.isNew ? ', new' : ''}`}
                style={({ pressed }) => [styles.point, pressed && SHARED.pressed]}
              >
                <View style={styles.pointText}>
                  <Text style={styles.pointTitle}>
                    {point.title}
                    {point.isNew ? <Text style={styles.isNew}> · new</Text> : null}
                  </Text>
                  <Text style={styles.meaning} numberOfLines={2}>
                    {point.meaning}
                  </Text>
                </View>
                <ChevronRight size={IconSize.sm} color={R.textSecondary} />
              </Pressable>
            ))}
          </>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  english: {
    marginBottom: Spacing.xs,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
    color: R.text,
  },
  machine: {
    color: R.amberText,
  },
  phrase: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  nested: {
    paddingLeft: Spacing.sm,
    borderLeftWidth: 2,
    borderLeftColor: R.amberText,
  },
  words: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    width: '42%',
  },
  unit: {
    alignItems: 'center',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    lineHeight: 15,
    color: R.textSecondary,
  },
  word: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.lg,
    lineHeight: 26,
    color: R.text,
  },
  about: {
    flex: 1,
  },
  gloss: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 21,
    color: R.text,
  },
  role: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  meaning: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    lineHeight: 18,
    color: R.textSecondary,
  },
  section: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Scrim.hairline,
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    color: R.text,
  },
  point: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 48,
    borderRadius: Radius.sm,
  },
  pointText: {
    flex: 1,
  },
  pointTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    lineHeight: 21,
    color: R.indigoText,
  },
  isNew: {
    color: R.amberText,
  },
});
