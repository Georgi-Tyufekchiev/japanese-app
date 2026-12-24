import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RubyNote } from '@/components/RubyNote';
import { IconSize, PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { GrammarPattern } from '@/utils/grammarPatterns';
import { patternHeading } from '@/utils/patternHeadings';
import type { ReferenceLink } from '@/utils/referencePages';
import { stripRuby } from '@/utils/ruby';

/**
 * Where to read more about a piece: the grammar patterns it is part of (each opens its refresher) and, for a question
 * word or a sentence starter, the reference page that has it.
 */
export function PatternLinks({
  patterns,
  onOpenPattern,
  reference,
}: {
  patterns: GrammarPattern[];
  onOpenPattern: (pattern: GrammarPattern) => void;
  reference?: ReferenceLink;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  if (patterns.length === 0 && !reference) return null;
  return (
    <View>
      {patterns.map((pattern) => {
        const { japanese, english } = patternHeading(pattern);
        return (
          <Pressable
            key={pattern.id}
            onPress={() => onOpenPattern(pattern)}
            accessibilityRole="button"
            accessibilityLabel={`Grammar: ${stripRuby(pattern.title)}`}
            style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
          >
            <Text style={[styles.label, { color: colors.indigoText }]}>文法</Text>
            <RubyNote
              text={japanese ? `${japanese} · ${english}` : english}
              style={[styles.label, styles.title, { color: colors.indigoText }]}
            />
            <ChevronRight color={colors.indigoText} size={IconSize.sm} />
          </Pressable>
        );
      })}
      {reference ? (
        <Pressable
          // The reference pages are in the Lessons tab, on top of its hub (as GrammarSheet's "Also in" link).
          onPress={() => router.push(reference.page.route, { withAnchor: true })}
          accessibilityRole="button"
          accessibilityLabel={`${reference.page.title}: ${reference.head}`}
          style={({ pressed }) => [styles.link, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <Text style={[styles.label, { color: colors.indigoText }]}>{reference.page.title}</Text>
          <ChevronRight color={colors.indigoText} size={IconSize.sm} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: Spacing.sm,
    minHeight: 44,
  },
  label: {
    ...TextStyles.rowDetail,
  },
  title: {
    flexShrink: 1,
  },
});
