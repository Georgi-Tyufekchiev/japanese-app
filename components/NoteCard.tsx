import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { InfoButton } from '@/components/InfoButton';
import { Section } from '@/components/Section';
import { Fonts, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { saveKanjiNote, saveWordNote } from '@/services/db';

interface NoteCardProps {
  /** Whose note: a kanji (by id and literal) or a word (by id and how it is written). */
  subject: { kind: 'kanji'; id: number; literal: string } | { kind: 'word'; id: number; text: string };
  note: string | null;
  onSaved: (note: string | null) => void;
}

/**
 * The learner's own note, edited in place: a mnemonic for a kanji (shown again after Reveal in reviews), or anything
 * worth remembering about a word. On the page under a hairline, no box: the note, then a text action; the field keeps
 * its outline while editing.
 */
export function NoteCard({ subject, note, onSaved }: NoteCardProps) {
  const { colors } = useTheme();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [focused, setFocused] = useState(false);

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
  const add = subject.kind === 'kanji' ? 'Add a mnemonic' : 'Add a note';

  return (
    <Section title="My note" action={info} style={[styles.section, { borderTopColor: colors.border }]}>
      {draft !== null ? (
        <>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={subject.kind === 'kanji' ? `A mnemonic for ${subject.literal}` : `A note about ${subject.text}`}
            placeholderTextColor={colors.textSecondary}
            multiline
            autoFocus
            style={[
              styles.input,
              { color: colors.text, borderColor: colors.textSecondary, backgroundColor: colors.surface },
              focused && [styles.focused, { borderColor: colors.indigo }],
            ]}
            accessibilityLabel={`Note for ${subject.kind === 'kanji' ? subject.literal : subject.text}`}
          />
          <View style={styles.actions}>
            <Pressable
              onPress={() => setDraft(null)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
            >
              <Text style={[styles.actionLabel, { color: colors.textSecondary }]}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => void save()}
              disabled={saving}
              accessibilityRole="button"
              accessibilityState={{ disabled: saving }}
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
            >
              <Text style={[styles.actionLabel, styles.primary, { color: colors.indigoText }]}>
                {saving ? 'Saving…' : 'Save'}
              </Text>
            </Pressable>
          </View>
        </>
      ) : (
        <Pressable
          onPress={() => setDraft(note ?? '')}
          accessibilityRole="button"
          accessibilityLabel={note ? `${note}. Edit` : add}
          style={({ pressed }) => pressed && styles.pressed}
        >
          {note ? <Text style={[styles.note, { color: colors.text }]}>{note}</Text> : null}
          <View style={styles.action}>
            <Text style={[styles.actionLabel, { color: colors.indigoText }]}>{note ? 'Edit' : add}</Text>
          </View>
        </Pressable>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  section: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.md,
  },
  input: {
    minHeight: 72,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.ms,
    fontFamily: Fonts.latin,
    fontSize: Type.body,
    textAlignVertical: 'top',
  },
  // The extra point of outline comes out of the padding, so nothing moves on focus.
  focused: {
    borderWidth: 2,
    padding: Spacing.ms - 1,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.md,
  },
  action: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  actionLabel: {
    ...TextStyles.rowTitle,
  },
  primary: {
    fontWeight: '600',
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  note: {
    ...TextStyles.body,
  },
});
