import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { PhotoTextButton } from '@/components/PhotoTextButton';
import { SheetTitle } from '@/components/SheetTitle';
import { Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { addKanjiFromText } from '@/services/db';
import { extractKanji } from '@/utils/drills';

/** Paste any Japanese text (a textbook chapter, a vocabulary list) and add every kanji in it to a list. */
export default function PasteKanjiSheet() {
  const params = useLocalSearchParams<{ listId: string; name: string }>();
  const listId = Number(params.listId);
  const router = useRouter();
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const found = extractKanji(text);

  const add = async () => {
    setSaving(true);
    try {
      const result = await addKanjiFromText(listId, text);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const details = [
        result.alreadyInList > 0 ? `${result.alreadyInList} already in the list.` : null,
        result.unknown.length > 0 ? `Not in the dictionary: ${result.unknown.join(' ')}` : null,
      ].filter(Boolean);
      Alert.alert(`${result.added} kanji added`, details.join('\n') || undefined, [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (e) {
      Alert.alert('Could not add kanji', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <SheetTitle>{`Add kanji to “${params.name}”`}</SheetTitle>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        Paste or type any Japanese text. Every kanji in it is added, in order; kana, numbers and punctuation are
        ignored.
      </Text>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        From a book page: tap the cursor in the box again and choose Scan Text (the page-with-brackets icon), or
        in the Camera app tap the Live Text icon, Copy All, and paste here.
      </Text>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="日本語の勉強を始めました。"
        placeholderTextColor={colors.textSecondary}
        multiline
        autoFocus
        autoCorrect={false}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
        accessibilityLabel="Text containing kanji"
      />
      <PhotoTextButton onText={(lines) => setText((current) => [current, ...lines].filter(Boolean).join('\n'))} />
      {found.length > 0 ? (
        <Text style={[styles.preview, { color: colors.text }]}>{found.join(' ')}</Text>
      ) : null}
      <FilledButton
        label={found.length === 0 ? 'No kanji found yet' : `Add ${found.length} kanji`}
        onPress={() => void add()}
        disabled={saving || found.length === 0}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.md,
    paddingTop: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 19,
  },
  input: {
    minHeight: 120,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.md,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    textAlignVertical: 'top',
  },
  preview: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
    lineHeight: 32,
    letterSpacing: 2,
  },
});
