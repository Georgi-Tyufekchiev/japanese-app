import { Stack, useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ActionBar } from '@/components/ActionBar';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { HeaderAction } from '@/components/navigation/HeaderAction';
import { RubyText } from '@/components/RubyText';
import { LoadingView } from '@/components/StateView';
import { Fonts, Radius, ReadingColumn, SECTION_TITLE_STYLE, Spacing, TextStyles, Type } from '@/constants/theme';
import { useAnnounce } from '@/hooks/useAnnounce';
import { useTheme } from '@/hooks/useTheme';
import { getCustomSentence, saveCustomSentence } from '@/services/db';
import { parseRubyText, rubyPlainText } from '@/utils/ruby';

interface Draft {
  text: string;
  translation: string;
}

/**
 * Create or edit a custom sentence in ruby bracket syntax, with a live furigana preview under the field. Save rides
 * above the keyboard; a failed save keeps what was typed.
 */
export default function SentenceEditorScreen() {
  const params = useLocalSearchParams<{ kanjiId: string; literal: string; sentenceId?: string }>();
  const kanjiId = Number(params.kanjiId);
  const sentenceId = params.sentenceId ? Number(params.sentenceId) : undefined;
  const router = useRouter();
  const { colors } = useTheme();
  // Editing starts as null until the stored sentence has loaded.
  const [draft, setDraft] = useState<Draft | null>(sentenceId === undefined ? { text: '', translation: '' } : null);
  const [saving, setSaving] = useState(false);
  // Which field has the outline.
  const [focused, setFocused] = useState<keyof Draft | null>(null);
  // What is stored (nothing yet for a new sentence), to know whether leaving would throw typing away.
  const [stored, setStored] = useState<Draft>({ text: '', translation: '' });
  const dirty = draft !== null && (draft.text.trim() !== stored.text.trim() || draft.translation.trim() !== stored.translation.trim());
  // Cancel and the swipe down both ask first.
  const leaveUnasked = usePreventRemove(dirty, ({ repeat }) => {
    Alert.alert('Discard this sentence?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: repeat },
    ]);
  });

  useEffect(() => {
    if (sentenceId === undefined) return;
    let active = true;
    getCustomSentence(sentenceId)
      .then((sentence) => {
        if (!active) return;
        const loaded = { text: sentence?.text ?? '', translation: sentence?.translation ?? '' };
        setStored(loaded);
        setDraft(loaded);
      })
      .catch(() => {
        if (active) setDraft({ text: '', translation: '' });
      });
    return () => {
      active = false;
    };
  }, [sentenceId]);

  const segments = parseRubyText(draft?.text ?? '');
  const missingKanji = !!draft?.text.trim() && !rubyPlainText(segments).includes(params.literal);
  useAnnounce(missingKanji ? `This sentence does not contain ${params.literal}.` : null);

  if (!draft) return <LoadingView />;

  const save = async () => {
    setSaving(true);
    try {
      await saveCustomSentence({ id: sentenceId, kanjiId, text: draft.text, translation: draft.translation });
      leaveUnasked();
      router.back();
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  const field = (name: keyof Draft) => [
    styles.input,
    { color: colors.text, borderColor: colors.textSecondary, backgroundColor: colors.surface },
    focused === name && [styles.focused, { borderColor: colors.indigo }],
  ];

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: sentenceId === undefined ? `New sentence · ${params.literal}` : 'Edit sentence',
          headerLeft: () => <HeaderAction label="Cancel" accessibilityLabel="Cancel" onPress={() => router.back()} />,
        }}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: colors.text }]}>Japanese</Text>
          <InfoButton
            title="Readings"
            text={['Put readings in brackets after the kanji: 学生[がくせい].', 'Use | to start a reading before kana: |お茶[おちゃ].']}
          />
        </View>
        <TextInput
          value={draft.text}
          onChangeText={(text) => setDraft({ ...draft, text })}
          onFocus={() => setFocused('text')}
          onBlur={() => setFocused(null)}
          placeholder="私[わたし]は学生[がくせい]です"
          placeholderTextColor={colors.textSecondary}
          multiline
          autoFocus={sentenceId === undefined}
          autoCorrect={false}
          style={[field('text'), styles.japanese]}
          accessibilityLabel="Japanese sentence with readings in brackets"
        />
        {missingKanji ? (
          <Text style={[styles.warning, { color: colors.amberText }]} accessibilityLiveRegion="polite">
            This sentence does not contain {params.literal}.
          </Text>
        ) : null}
        {segments.length > 0 ? (
          <View style={styles.preview}>
            <RubyText segments={segments} fontSize={Type.xl} highlight={params.literal} />
            {draft.translation.trim() ? (
              <Text style={[styles.previewTranslation, { color: colors.textSecondary }]}>{draft.translation}</Text>
            ) : null}
          </View>
        ) : null}

        <Text style={[styles.label, styles.second, { color: colors.text }]}>Translation</Text>
        <TextInput
          value={draft.translation}
          onChangeText={(translation) => setDraft({ ...draft, translation })}
          onFocus={() => setFocused('translation')}
          onBlur={() => setFocused(null)}
          placeholder="I am a student."
          placeholderTextColor={colors.textSecondary}
          multiline
          style={field('translation')}
          accessibilityLabel="English translation"
        />
      </ScrollView>
      <ActionBar aboveKeyboard safeArea>
        <FilledButton
          label={saving ? 'Saving…' : 'Save'}
          onPress={() => void save()}
          disabled={saving || draft.text.trim().length === 0}
        />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  content: {
    ...ReadingColumn,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  label: {
    ...SECTION_TITLE_STYLE,
  },
  second: {
    marginTop: Spacing.md,
  },
  input: {
    minHeight: 64,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.md,
    fontFamily: Fonts.latin,
    fontSize: Type.body,
    textAlignVertical: 'top',
  },
  // The extra point of outline comes out of the padding, so nothing moves on focus.
  focused: {
    borderWidth: 2,
    padding: Spacing.md - 1,
  },
  japanese: {
    fontFamily: Fonts.ui,
    fontSize: Type.lg,
  },
  warning: {
    ...TextStyles.rowDetail,
  },
  preview: {
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
  },
  previewTranslation: {
    ...TextStyles.rowDetail,
  },
});
