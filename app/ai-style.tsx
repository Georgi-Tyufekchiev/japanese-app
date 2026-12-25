import { useRouter, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { ActionBar } from '@/components/ActionBar';
import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { SectionTitle } from '@/components/SectionTitle';
import { ErrorView, LoadingView } from '@/components/StateView';
import { TextField } from '@/components/TextField';
import { ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getExplainStyle, setExplainStyle } from '@/services/db/explainStyle';
import { cleanStyle, DEFAULT_STYLE, MAX_STYLE } from '@/utils/explain';

/** From here the count shows. */
const NEARLY_FULL = 1300;

const failedToSave = () => Alert.alert('Could not save');

/** How it explains: the learner's part of what the AI is told. */
export default function AiStyleScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [stored, setStored] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    getExplainStyle()
      .then((style) => {
        setStored(style);
        setDraft(style);
      })
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const changed = stored !== null && cleanStyle(draft) !== stored;
  const leaveUnasked = usePreventRemove(changed, ({ repeat }) => {
    Alert.alert('Discard changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: repeat },
    ]);
  });

  const retry = () => {
    setFailed(false);
    load();
  };

  if (failed) return <ErrorView text="Could not load" onRetry={retry} />;
  if (stored === null) return <LoadingView />;

  const save = async () => {
    setSaving(true);
    try {
      await setExplainStyle(draft);
      leaveUnasked();
      router.back();
    } catch {
      failedToSave();
      setSaving(false);
    }
  };

  const restore = async () => {
    try {
      await setExplainStyle(null);
      setStored(DEFAULT_STYLE);
      setDraft(DEFAULT_STYLE);
    } catch {
      failedToSave();
    }
  };

  const askRestore = () =>
    Alert.alert('Use the default text?', 'Yours is replaced.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Use the default', style: 'destructive', onPress: () => void restore() },
    ]);

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <View style={styles.heading}>
          <SectionTitle>Instructions</SectionTitle>
          <InfoButton
            title="How it explains"
            text={['What the AI is told about how to explain. The rest is fixed: it answers about the line, and never invents.', 'It counts from the next answer on. Ask again on a line tries it.']}
          />
        </View>
        <TextField label="How it explains" value={draft} onChangeText={setDraft} multiline maxLength={MAX_STYLE} style={styles.field} />
        {draft.length > NEARLY_FULL ? <Text style={[styles.count, { color: colors.textSecondary }]}>{`${draft.length} / ${MAX_STYLE}`}</Text> : null}
        {stored !== DEFAULT_STYLE || draft !== DEFAULT_STYLE ? <FilledButton label="Use the default" variant="plain" onPress={askRestore} /> : null}
      </View>
      <ActionBar aboveKeyboard safeArea>
        <FilledButton label={saving ? 'Saving…' : 'Save'} disabled={saving || !changed || cleanStyle(draft) === ''} onPress={() => void save()} />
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
    flex: 1,
    padding: Spacing.md,
    paddingBottom: 0,
    gap: Spacing.sm,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  // Fills what the keyboard leaves and scrolls inside itself, so the caret stays in sight.
  field: {
    flex: 1,
  },
  count: {
    ...TextStyles.rowDetail,
    textAlign: 'right',
  },
});
