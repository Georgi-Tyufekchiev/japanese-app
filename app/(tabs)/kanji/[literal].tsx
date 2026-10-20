import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { Card } from '@/components/Card';
import { KanjiGlyph } from '@/components/KanjiGlyph';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getKanjiDetails } from '@/services/db';
import type { KanjiDetails, KanjiWord } from '@/types/kanji';

const WORDS_PER_READING = 4;

interface LoadResult {
  literal: string;
  status: 'ready' | 'missing' | 'error';
  details: KanjiDetails | null;
}

export default function KanjiDetailScreen() {
  const { literal } = useLocalSearchParams<{ literal: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const [result, setResult] = useState<LoadResult | null>(null);

  useEffect(() => {
    let active = true;
    getKanjiDetails(literal)
      .then((details) => {
        if (active) setResult({ literal, status: details ? 'ready' : 'missing', details });
      })
      .catch(() => {
        if (active) setResult({ literal, status: 'error', details: null });
      });
    return () => {
      active = false;
    };
  }, [literal]);

  // A result for a previous literal means the new one is still loading.
  const status = result?.literal === literal ? result.status : 'loading';
  const details = result?.literal === literal ? result.details : null;

  if (status !== 'ready' || !details) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {status === 'loading' ? (
          <ActivityIndicator color={colors.indigo} />
        ) : (
          <Text style={{ color: colors.vermilion, fontFamily: Fonts.latin }}>
            {status === 'missing' ? `${literal} is not in the dictionary.` : 'Could not load this kanji.'}
          </Text>
        )}
      </View>
    );
  }

  // Group words under the reading they exemplify (most common first); jukujikun/irregular words go last.
  const groups = new Map<string, KanjiWord[]>();
  for (const word of details.words) {
    const key = word.readingType ? (word.kanjiReading ?? '') : 'Special readings';
    const group = groups.get(key) ?? [];
    if (group.length < WORDS_PER_READING) groups.set(key, [...group, word]);
  }
  const special = groups.get('Special readings');
  if (special) {
    groups.delete('Special readings');
    groups.set('Special readings', special);
  }

  const meta = [
    details.jlpt ? `JLPT N${details.jlpt}` : null,
    details.grade === 9 ? 'Jinmeiyō' : details.grade ? `Grade ${details.grade === 8 ? 'S' : details.grade}` : null,
    `${details.strokeCount} strokes`,
    `Radical ${details.radical}`,
  ].filter(Boolean);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: details.literal }} />

      <View style={styles.header}>
        <View style={[styles.glyphBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <KanjiGlyph strokePaths={details.strokePaths} size={140} />
        </View>
        <View style={styles.headerText}>
          <Text style={[styles.meanings, { color: colors.text }]}>{details.meanings.join(', ')}</Text>
          <Text style={[styles.meta, { color: colors.textSecondary }]}>{meta.join(' · ')}</Text>
        </View>
      </View>

      <Card title="Readings">
        <ReadingLine label="On" readings={details.onyomi} />
        <ReadingLine label="Kun" readings={details.kunyomi} />
      </Card>

      {groups.size > 0 ? (
        <Card title="Words">
          {[...groups.entries()].map(([reading, words]) => (
            <View key={reading} style={styles.group}>
              <Text style={[styles.groupLabel, { color: colors.indigo }]}>{reading}</Text>
              {words.map((c) => (
                <View key={c.id} style={styles.compound}>
                  <View style={styles.compoundWord}>
                    <Text style={[styles.compoundReading, { color: colors.textSecondary }]}>{c.reading}</Text>
                    <Text style={[styles.compoundText, { color: colors.text }]}>{c.word}</Text>
                  </View>
                  <Text style={[styles.compoundMeaning, { color: colors.textSecondary }]} numberOfLines={2}>
                    {c.meaning}
                  </Text>
                  <AudioButton text={c.reading} size={18} />
                </View>
              ))}
            </View>
          ))}
        </Card>
      ) : null}

      {details.lookalikes.length > 0 ? (
        <Card title="Lookalikes">
          <View style={styles.lookalikes}>
            {details.lookalikes.map((k) => (
              <Pressable
                key={k.id}
                onPress={() => router.push({ pathname: '/kanji/[literal]', params: { literal: k.literal } })}
                accessibilityRole="button"
                accessibilityLabel={`${k.literal}, ${k.meanings[0] ?? ''}`}
                style={[styles.lookalike, { borderColor: colors.border }]}
              >
                <Text style={[styles.lookalikeLiteral, { color: colors.text }]}>{k.literal}</Text>
                <Text style={[styles.lookalikeMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
                  {k.meanings[0] ?? ''}
                </Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}
    </ScrollView>
  );
}

function ReadingLine({ label, readings }: { label: string; readings: string[] }) {
  const { colors } = useTheme();
  if (readings.length === 0) return null;
  return (
    <View style={styles.readingLine}>
      <Text style={[styles.readingLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.readingText, { color: colors.text }]}>{readings.join('、')}</Text>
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
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  header: {
    flexDirection: 'row',
    gap: Spacing.md,
    alignItems: 'center',
  },
  glyphBox: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: Spacing.sm,
  },
  meanings: {
    fontFamily: Fonts.latin,
    fontSize: 20,
    fontWeight: '500',
  },
  meta: {
    fontFamily: Fonts.latin,
    fontSize: 13,
  },
  readingLine: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  readingLabel: {
    width: 32,
    fontFamily: Fonts.latin,
    fontSize: 13,
    paddingTop: 3,
  },
  readingText: {
    flex: 1,
    fontFamily: Fonts.ui,
    fontSize: 17,
    lineHeight: 26,
  },
  group: {
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  groupLabel: {
    fontFamily: Fonts.uiBold,
    fontSize: 14,
  },
  compound: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  compoundWord: {
    minWidth: 88,
  },
  compoundReading: {
    fontFamily: Fonts.ui,
    fontSize: 11,
  },
  compoundText: {
    fontFamily: Fonts.kanji,
    fontSize: 22,
  },
  compoundMeaning: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
  lookalikes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  lookalike: {
    width: 72,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  lookalikeLiteral: {
    fontFamily: Fonts.kanji,
    fontSize: 30,
  },
  lookalikeMeaning: {
    fontFamily: Fonts.latin,
    fontSize: 11,
    paddingHorizontal: 4,
  },
});
