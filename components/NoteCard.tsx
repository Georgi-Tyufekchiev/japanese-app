import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Card } from '@/components/Card';
import { InfoButton } from '@/components/InfoButton';
import { Fonts, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { saveKanjiNote, saveWordNote } from '@/services/db';

interface NoteCardProps {
  /** Whose note: a kanji (by id and literal) or a word (by id and how it is written). */
  subject: { kind: 'kanji'; id: number; literal: string } | { kind: 'word'; id: number; text: string };
  note: string | null;
  onSaved: (note: string | null) => void;
}

/**
 * The learner's own note, edited in place: a mnemonic for a kanji (shown again after Reveal in reviews),
 * or anything worth remembering about a word.
 */
export function NoteCard({ subject, note, onSaved }: NoteCardProps) {
  const { colors } = useTheme();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (draft === null) return;
    setSaving(true);
    try {
      if (subject.kind === 'kanji') await saveKanjiNote(subject.id, draft);
      else await saveWordNote(subject.id, draft);
      onSaved(draft.trim() || null);
      setDraft(null);
    } catch (e) {
      Alert.alert('Could not save note', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const info =
    subject.kind === 'kanji' ? (
      <InfoButton title="My note" text="Your mnemonic shows again after Reveal in reviews." />
    ) : undefined;

  if (draft !== null) {
    return (
      <Card title="My note" action={info}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={
            subject.kind === 'kanji'
              ? `A mnemonic for ${subject.literal}`
              : `A note about ${subject.text}`
          }
          placeholderTextColor={colors.textSecondary}
          multiline
          autoFocus
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          accessibilityLabel={`Note for ${subject.kind === 'kanji' ? subject.literal : subject.text}`}
        />
        <View style={styles.actions}>
          <Pressable onPress={() => setDraft(null)} hitSlop={8} accessibilityRole="button">
            <Text style={[styles.action, { color: colors.textSecondary }]}>Cancel</Text>
          </Pressable>
          <Pressable onPress={() => void save()} disabled={saving} hitSlop={8} accessibilityRole="button">
            <Text style={[styles.action, styles.primary, { color: colors.indigoText }]}>{saving ? 'Saving…' : 'Save'}</Text>
          </Pressable>
        </View>
      </Card>
    );
  }

  return (
    <Pressable onPress={() => setDraft(note ?? '')} accessibilityRole="button" accessibilityHint="Edit">
      {({ pressed }) => (
        <Card title="My note" action={info} style={{ opacity: pressed ? PRESSED_OPACITY : 1 }}>
          <Text style={[note ? styles.note : styles.placeholder, { color: note ? colors.text : colors.textSecondary }]}>
            {note ??
              (subject.kind === 'kanji'
                ? 'Add a mnemonic'
                : 'Add a note')}
          </Text>
        </Card>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 72,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.sm + 2,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.lg,
  },
  action: {
    fontFamily: Fonts.latin,
    fontSize: Type.button,
  },
  primary: {
    fontWeight: '600',
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 22,
  },
  placeholder: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
  },
});
