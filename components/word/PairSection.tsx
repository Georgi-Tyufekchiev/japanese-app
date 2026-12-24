import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RubyWord } from '@/components/RubyWord';
import { Section } from '@/components/Section';
import { IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { RelatedWord, WordDetails } from '@/types/kanji';

/** 開く (opens) and 開ける (opens something), one under the other; the word being viewed is plain, its partner opens. */
export function PairSection({ word, onOpenWord }: { word: WordDetails; onOpenWord: (word: RelatedWord) => void }) {
  const { colors } = useTheme();
  const partners = [
    ...word.transitive.map((partner) => ({ partner, partnerIs: 'transitive' as const })),
    ...word.intransitive.map((partner) => ({ partner, partnerIs: 'intransitive' as const })),
  ];
  if (partners.length === 0) return null;
  return (
    <Section title="Pair: intransitive ↔ transitive">
      {partners.map(({ partner, partnerIs }) => {
        const sides = [
          { side: partnerIs === 'transitive' ? word : partner, label: 'Intransitive · が' },
          { side: partnerIs === 'transitive' ? partner : word, label: 'Transitive · を' },
        ];
        return (
          <View key={partner.id}>
            {sides.map(({ side, label }) => (
              <Side key={label} word={side} label={label} current={side.id === word.id} onOpenWord={onOpenWord} />
            ))}
          </View>
        );
      })}
      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        Intransitive: something happens (ドアが開く). Transitive: someone does it to something (ドアを開ける).
      </Text>
    </Section>
  );
}

function Side({
  word,
  label,
  current,
  onOpenWord,
}: {
  word: RelatedWord | WordDetails;
  label: string;
  current: boolean;
  onOpenWord: (word: RelatedWord) => void;
}) {
  const { colors } = useTheme();
  const annotated = word.reading !== word.word && /\p{Script=Han}/u.test(word.word);
  const said = `${label}: ${word.word}, ${word.reading}, ${word.meaning}`;
  const content = (
    <>
      <View style={styles.text}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {label}
          {current ? ' · this word' : ''}
        </Text>
        <RubyWord
          segments={[annotated ? { text: word.word, reading: word.reading } : { text: word.word }]}
          conjugation={word.conjugation}
          fontSize={Type.xl}
        />
        <Text style={[styles.meaning, { color: colors.textSecondary }]}>{word.meaning}</Text>
      </View>
      {current ? null : <ChevronRight color={colors.textSecondary} size={IconSize.sm} />}
    </>
  );
  const line = [styles.side, { borderBottomColor: colors.border }];
  // The word being shown opens nothing, so it is plain text rather than a dimmed button.
  return current ? (
    <View accessible accessibilityRole="text" accessibilityLabel={said} style={line}>
      {content}
    </View>
  ) : (
    <Pressable
      onPress={() =>
        onOpenWord({
          id: word.id,
          word: word.word,
          reading: word.reading,
          meaning: word.meaning,
          conjugation: word.conjugation,
        })
      }
      accessibilityRole="button"
      accessibilityLabel={said}
      style={({ pressed }) => [...line, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  side: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.ms,
    minHeight: 72,
    paddingVertical: Spacing.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  label: {
    ...TextStyles.meta,
  },
  meaning: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  hint: {
    ...TextStyles.rowDetail,
  },
});
