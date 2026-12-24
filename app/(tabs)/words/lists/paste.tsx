import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { CountHeading, FlowError, FlowList, FlowResult, FlowTitle } from '@/components/ImportFlow';
import { PhotoTextButton } from '@/components/PhotoTextButton';
import { TextField } from '@/components/TextField';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { addKanjiFromText, getKanjiInList } from '@/services/db';
import { extractKanji } from '@/utils/drills';

/**
 * Paste any Japanese text (a textbook chapter, a vocabulary list) and add every kanji in it to a list. The preview
 * sets the new ones apart from those the list has; what the dictionary lacks is said once they are added.
 */
export default function PasteKanjiSheet() {
  const params = useLocalSearchParams<{ listId: string; name: string }>();
  const listId = Number(params.listId);
  const router = useRouter();
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [written, setWritten] = useState<{ headline: string; facts: string[] } | null>(null);
  const [inList, setInList] = useState<Set<string>>(new Set());
  const found = extractKanji(text);
  const fresh = found.filter((k) => !inList.has(k));
  const already = found.filter((k) => inList.has(k));

  useEffect(() => {
    let active = true;
    getKanjiInList(listId)
      .then((kanji) => {
        if (active) setInList(new Set(kanji.map((k) => k.literal)));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [listId]);

  const add = async () => {
    setSaving(true);
    setError(null);
    try {
      const result = await addKanjiFromText(listId, text);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setWritten({
        headline: `${result.added} kanji added`,
        facts: [
          `To “${params.name}”`,
          ...(result.alreadyInList > 0 ? [`${result.alreadyInList} already in the list`] : []),
          ...(result.unknown.length > 0 ? [`Not in the dictionary: ${result.unknown.join(' ')}`] : []),
        ],
      });
    } catch (e) {
      setError(`Couldn’t add the kanji: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  if (written) {
    return <FlowResult headline={written.headline} facts={written.facts} primary={{ label: 'Done', onPress: () => router.back() }} />;
  }

  const kanjiPart = (key: string, title: string, kanji: string[]) =>
    kanji.length === 0
      ? []
      : [
          <CountHeading key={key} title={title} count={kanji.length} />,
          <Text key={`${key}:kanji`} style={[styles.kanji, { color: key === 'new' ? colors.text : colors.textSecondary }]}>
            {kanji.join(' ')}
          </Text>,
        ];

  return (
    <FlowList
      blocks={[
        <FlowTitle
          key="title"
          title={`Add kanji to “${params.name}”`}
          info={{
            title: 'Add kanji',
            text: [
              'Every kanji in the text is added, in order. Kana, numbers and punctuation are ignored.',
              'From a book page: tap the cursor in the box again and choose Scan Text, or copy with Live Text in the Camera app and paste here.',
            ],
          }}
        />,
        <View key="input" style={styles.input}>
          <TextField
            value={text}
            onChangeText={setText}
            placeholder="日本語の勉強を始めました。"
            multiline
            autoFocus
            autoCorrect={false}
            label="Text containing kanji"
          />
          <PhotoTextButton onText={(lines) => setText((current) => [current, ...lines].filter(Boolean).join('\n'))} />
          {error ? <FlowError text={error} /> : null}
          <FilledButton
            label={
              saving
                ? 'Adding…'
                : found.length === 0
                  ? 'No kanji found yet'
                  : fresh.length === 0
                    ? 'Already in the list'
                    : `Add ${fresh.length} kanji`
            }
            onPress={() => void add()}
            disabled={saving || fresh.length === 0}
          />
        </View>,
        ...kanjiPart('new', 'New', fresh),
        ...kanjiPart('old', 'Already in the list', already),
      ]}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    gap: Spacing.ms,
  },
  kanji: {
    fontFamily: Fonts.kanji,
    fontSize: Type.title,
    lineHeight: 40,
  },
});
