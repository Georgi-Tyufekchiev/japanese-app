import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Card } from '@/components/Card';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { saveKanjiNote } from '@/services/db';

interface NoteCardProps {
  kanjiId: number;
  literal: string;
  note: string | null;
  onSaved: (note: string | null) => void;
}

/** The learner's own note or mnemonic for a kanji, edited in place. Shown again after Reveal in reviews. */
export function NoteCard({ kanjiId, literal, note, onSaved }: NoteCardProps) {
  const { colors } = useTheme();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (draft === null) return;
    setSaving(true);
    try {
      await saveKanjiNote(kanjiId, draft);
      onSaved(draft.trim() || null);
      setDraft(null);
    } catch (e) {
      Alert.alert('Could not save note', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  if (draft !== null) {
    return (
      <Card title="My note">
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={`A mnemonic or anything that helps you remember ${literal}`}
          placeholderTextColor={colors.textSecondary}
          multiline
          autoFocus
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          accessibilityLabel={`Note for ${literal}`}
        />
        <View style={styles.actions}>
          <Pressable onPress={() => setDraft(null)} hitSlop={8} accessibilityRole="button">
            <Text style={[styles.action, { color: colors.textSecondary }]}>Cancel</Text>
          </Pressable>
          <Pressable onPress={() => void save()} disabled={saving} hitSlop={8} accessibilityRole="button">
            <Text style={[styles.action, styles.primary, { color: colors.indigo }]}>{saving ? 'Saving…' : 'Save'}</Text>
          </Pressable>
        </View>
      </Card>
    );
  }

  return (
    <Pressable onPress={() => setDraft(note ?? '')} accessibilityRole="button" accessibilityHint="Edit your note">
      {({ pressed }) => (
        <Card title="My note" style={{ opacity: pressed ? 0.7 : 1 }}>
          <Text style={[note ? styles.note : styles.placeholder, { color: note ? colors.text : colors.textSecondary }]}>
            {note ?? 'Tap to add a mnemonic, e.g. "person leaning on a tree". It shows again after Reveal.'}
          </Text>
        </Card>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 72,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.sm + 2,
    fontFamily: Fonts.latin,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.lg,
  },
  action: {
    fontFamily: Fonts.latin,
    fontSize: 16,
  },
  primary: {
    fontWeight: '600',
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: 16,
    lineHeight: 22,
  },
  placeholder: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
});
