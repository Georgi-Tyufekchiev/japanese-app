import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Card } from '@/components/Card';
import { RubyText } from '@/components/RubyText';
import { WordRelations } from '@/components/WordRelations';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getWordDetails } from '@/services/db';
import type { ExampleSentence, WordDetails } from '@/types/kanji';
import { posLabels, wordType } from '@/utils/partOfSpeech';

interface LoadResult {
  id: number;
  word: WordDetails | null;
}

/** Word sheet: furigana, all senses, the kanji it is written with, and example sentences. */
export default function WordScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Number(params.id);
  const router = useRouter();
  const { colors } = useTheme();
  const [result, setResult] = useState<LoadResult | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const relationsY = useRef(0);

  useEffect(() => {
    let active = true;
    getWordDetails(id)
      .then((word) => {
        if (active) setResult({ id, word });
      })
      .catch(() => {
        if (active) setResult({ id, word: null });
      });
    return () => {
      active = false;
    };
  }, [id]);

  const word = result?.id === id ? result.word : null;

  if (!word) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {result?.id === id ? (
          <Text style={{ color: colors.vermilion, fontFamily: Fonts.latin }}>This word could not be loaded.</Text>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </View>
    );
  }

  const openKanji = (literal: string) => {
    router.dismiss();
    router.push({ pathname: '/kanji/[literal]', params: { literal } });
  };

  const type = wordType(word.senses);
  const firstPos = word.senses[0]?.pos.join(' ') ?? '';
  const relationCount = word.meanings.reduce((n, m) => n + m.synonyms.length + m.antonyms.length, 0);

  return (
    <ScrollView ref={scrollRef} style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <RubyText segments={word.furigana} fontSize={40} />
        <AudioButton text={word.reading} size={26} />
      </View>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        {[word.reading, word.jlpt ? `≈ JLPT N${word.jlpt}` : null].filter(Boolean).join(' · ')}
      </Text>
      {type ? <Text style={[styles.type, { color: colors.text }]}>{type}</Text> : null}
      {relationCount > 0 ? (
        <Pressable
          onPress={() => scrollRef.current?.scrollTo({ y: relationsY.current, animated: true })}
          hitSlop={8}
          accessibilityRole="button"
        >
          <Text style={[styles.jump, { color: colors.indigo }]}>≈ ↔ {relationCount} similar & opposite words</Text>
        </Pressable>
      ) : null}

      <Card title="Meanings">
        {word.senses.map((sense, index) => {
          // The first sense's part of speech is the type line above; repeat it only where it changes.
          const tags = [...(index > 0 && sense.pos.join(' ') !== firstPos ? posLabels(sense.pos) : []), ...sense.misc];
          return (
            <View key={index} style={styles.sense}>
              <Text style={[styles.senseNumber, { color: colors.textSecondary }]}>{index + 1}</Text>
              <View style={styles.senseBody}>
                <Text style={[styles.gloss, { color: colors.text }]}>{sense.glosses.join('; ')}</Text>
                {tags.length > 0 ? (
                  <Text style={[styles.pos, { color: colors.textSecondary }]}>{tags.join(' · ')}</Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </Card>

      {word.meanings.length > 0 ? (
        <View onLayout={(e) => (relationsY.current = e.nativeEvent.layout.y)}>
          <Card title="Similar & opposite">
            <WordRelations
              meanings={word.meanings}
              onOpenWord={(related) =>
                router.push({ pathname: '/kanji/word/[id]', params: { id: String(related.id) } })
              }
            />
          </Card>
        </View>
      ) : null}

      <Card title="Written with">
        <View style={styles.kanjiRow}>
          {word.kanji.map((k) => (
            <Pressable
              key={k.id}
              onPress={() => openKanji(k.literal)}
              accessibilityRole="button"
              accessibilityLabel={`Open ${k.literal}, ${k.meanings[0] ?? ''}`}
              style={({ pressed }) => [styles.kanji, { borderColor: colors.border, opacity: pressed ? 0.5 : 1 }]}
            >
              <Text style={[styles.kanjiLiteral, { color: colors.text }]}>{k.literal}</Text>
              <Text style={[styles.kanjiMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
                {k.meanings[0] ?? ''}
              </Text>
            </Pressable>
          ))}
        </View>
      </Card>

      {word.sentences.length > 0 ? (
        <Card title="Examples">
          {word.sentences.map((sentence) => (
            <ExampleRow key={sentence.id} sentence={sentence} />
          ))}
          <Text style={[styles.attribution, { color: colors.textSecondary }]}>Tanaka Corpus / Tatoeba (CC BY)</Text>
        </Card>
      ) : null}
    </ScrollView>
  );
}

/** Example sentence with the word's surface form emphasised. */
function ExampleRow({ sentence }: { sentence: ExampleSentence }) {
  const { colors } = useTheme();
  const at = sentence.japanese.indexOf(sentence.surface);
  const before = at >= 0 ? sentence.japanese.slice(0, at) : sentence.japanese;
  const after = at >= 0 ? sentence.japanese.slice(at + sentence.surface.length) : '';
  return (
    <View style={[styles.example, { borderBottomColor: colors.border }]}>
      <View style={styles.exampleText}>
        <Text style={[styles.japanese, { color: colors.text }]}>
          {before}
          {at >= 0 ? <Text style={{ color: colors.indigo }}>{sentence.surface}</Text> : null}
          {after}
        </Text>
        <Text style={[styles.english, { color: colors.textSecondary }]}>{sentence.english}</Text>
      </View>
      <AudioButton text={sentence.japanese} size={18} label="Read sentence aloud" />
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: Spacing.md,
    paddingTop: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.md,
  },
  meta: {
    fontFamily: Fonts.ui,
    fontSize: 14,
  },
  sense: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  senseNumber: {
    width: 16,
    fontFamily: Fonts.latin,
    fontSize: 14,
    paddingTop: 1,
  },
  senseBody: {
    flex: 1,
  },
  gloss: {
    fontFamily: Fonts.latin,
    fontSize: 16,
  },
  pos: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
  type: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
  },
  jump: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  kanjiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  kanji: {
    width: 76,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kanjiLiteral: {
    fontFamily: Fonts.kanji,
    fontSize: 30,
  },
  kanjiMeaning: {
    fontFamily: Fonts.latin,
    fontSize: 11,
    paddingHorizontal: 4,
  },
  example: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  exampleText: {
    flex: 1,
    gap: 2,
  },
  japanese: {
    fontFamily: Fonts.ui,
    fontSize: 17,
    lineHeight: 26,
  },
  english: {
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
  attribution: {
    fontFamily: Fonts.latin,
    fontSize: 11,
    marginTop: Spacing.xs,
  },
});
