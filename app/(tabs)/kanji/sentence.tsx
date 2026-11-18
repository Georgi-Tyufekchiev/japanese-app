import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { RubyText } from '@/components/RubyText';
import { Section } from '@/components/Section';
import { Fonts, Radius, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getCustomSentence, saveCustomSentence } from '@/services/db';
import { parseRubyText, rubyPlainText } from '@/utils/ruby';

interface Draft {
  text: string;
  translation: string;
}

/** Create or edit a custom sentence in ruby bracket syntax, with a live furigana preview. */
export default function SentenceEditorScreen() {
  const params = useLocalSearchParams<{ kanjiId: string; literal: string; sentenceId?: string }>();
  const kanjiId = Number(params.kanjiId);
  const sentenceId = params.sentenceId ? Number(params.sentenceId) : undefined;
  const router = useRouter();
  const { colors } = useTheme();
  // Editing starts as null until the stored sentence has loaded.
  const [draft, setDraft] = useState<Draft | null>(sentenceId === undefined ? { text: '', translation: '' } : null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (sentenceId === undefined) return;
    let active = true;
    getCustomSentence(sentenceId)
      .then((sentence) => {
        if (active) setDraft({ text: sentence?.text ?? '', translation: sentence?.translation ?? '' });
      })
      .catch(() => {
        if (active) setDraft({ text: '', translation: '' });
      });
    return () => {
      active = false;
    };
  }, [sentenceId]);

  if (!draft) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  const segments = parseRubyText(draft.text);
  const missingKanji = draft.text.trim().length > 0 && !rubyPlainText(segments).includes(params.literal);

  const save = async () => {
    setSaving(true);
    try {
      await saveCustomSentence({ id: sentenceId, kanjiId, text: draft.text, translation: draft.translation });
      router.back();
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior="padding">
      <Stack.Screen
        options={{ title: sentenceId === undefined ? `New sentence · ${params.literal}` : 'Edit sentence' }}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.label, { color: colors.textSecondary }]}>Japanese</Text>
        <TextInput
          value={draft.text}
          onChangeText={(text) => setDraft({ ...draft, text })}
          placeholder="私[わたし]は学生[がくせい]です"
          placeholderTextColor={colors.textSecondary}
          multiline
          autoFocus={sentenceId === undefined}
          autoCorrect={false}
          style={[
            styles.input,
            styles.japanese,
            { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface },
          ]}
          accessibilityLabel="Japanese sentence with readings in brackets"
        />
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Put readings in brackets after the kanji: 学生[がくせい]. Use | to start a reading before kana: |お茶[おちゃ].
        </Text>
        {missingKanji ? (
          <Text style={[styles.hint, { color: colors.vermilionText }]}>
            This sentence does not contain {params.literal}.
          </Text>
        ) : null}

        <Text style={[styles.label, { color: colors.textSecondary }]}>Translation</Text>
        <TextInput
          value={draft.translation}
          onChangeText={(translation) => setDraft({ ...draft, translation })}
          placeholder="I am a student."
          placeholderTextColor={colors.textSecondary}
          multiline
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel="English translation"
        />

        {segments.length > 0 ? (
          <Section title="Preview">
            <RubyText segments={segments} fontSize={Type.xl} highlight={params.literal} />
            {draft.translation.trim() ? (
              <Text style={[styles.previewTranslation, { color: colors.textSecondary }]}>{draft.translation}</Text>
            ) : null}
          </Section>
        ) : null}

        <FilledButton
          label={saving ? 'Saving…' : 'Save'}
          onPress={() => void save()}
          disabled={saving || draft.text.trim().length === 0}
          style={styles.save}
        />
      </ScrollView>
    </KeyboardAvoidingView>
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
    gap: Spacing.sm,
    paddingBottom: Spacing.xl,
  },
  label: {
    ...SECTION_TITLE_STYLE,
    marginTop: Spacing.sm,
  },
  input: {
    minHeight: 64,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.md,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    textAlignVertical: 'top',
  },
  japanese: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
  previewTranslation: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  save: {
    marginTop: Spacing.md,
  },
});
