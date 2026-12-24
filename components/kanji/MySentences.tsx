import { Plus, SquarePen, Trash } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { FilledButton } from '@/components/FilledButton';
import { RubyText } from '@/components/RubyText';
import { Section } from '@/components/Section';
import { IconSize, PRESSED_OPACITY, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { CustomSentence } from '@/types/kanji';
import { parseRubyText, rubySpokenText } from '@/utils/ruby';

interface MySentencesProps {
  sentences: CustomSentence[];
  literal: string;
  onAdd: () => void;
  onEdit: (sentence: CustomSentence) => void;
  onDelete: (sentence: CustomSentence) => void;
}

/** The learner's own sentences with this kanji: listen, edit, delete, add. */
export function MySentences({ sentences, literal, onAdd, onEdit, onDelete }: MySentencesProps) {
  const { colors } = useTheme();
  return (
    <Section title="My sentences">
      {sentences.length === 0 ? <Text style={[styles.empty, { color: colors.textSecondary }]}>No sentences yet</Text> : null}
      {sentences.map((sentence) => {
        const segments = parseRubyText(sentence.text);
        return (
          <View key={sentence.id} style={[styles.sentence, { borderBottomColor: colors.border }]}>
            <RubyText segments={segments} fontSize={Type.xl} highlight={literal} />
            {sentence.translation ? (
              <Text style={[styles.translation, { color: colors.textSecondary }]} lineBreakStrategyIOS="push-out">
                {sentence.translation}
              </Text>
            ) : null}
            <View style={styles.actions}>
              <AudioButton text={rubySpokenText(segments)} size={IconSize.md} label="Read sentence aloud" box={44} />
              <Pressable
                onPress={() => onEdit(sentence)}
                style={({ pressed }) => [styles.action, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                accessibilityRole="button"
                accessibilityLabel="Edit sentence"
              >
                <SquarePen color={colors.textSecondary} size={IconSize.md} />
              </Pressable>
              <Pressable
                onPress={() => onDelete(sentence)}
                style={({ pressed }) => [styles.action, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
                accessibilityRole="button"
                accessibilityLabel="Delete sentence"
              >
                <Trash color={colors.textSecondary} size={IconSize.md} />
              </Pressable>
            </View>
          </View>
        );
      })}
      <FilledButton label="Add sentence" icon={Plus} variant="plain" onPress={onAdd} style={styles.add} />
    </Section>
  );
}

const styles = StyleSheet.create({
  empty: {
    ...TextStyles.rowDetail,
  },
  sentence: {
    gap: Spacing.xs,
    paddingBottom: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  translation: {
    ...TextStyles.rowDetail,
    fontSize: Type.md,
  },
  // Apart from each other: Delete is destructive.
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  action: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A plain button's padding would set it in from the page's margin.
  add: {
    alignSelf: 'flex-start',
    paddingHorizontal: 0,
  },
});
