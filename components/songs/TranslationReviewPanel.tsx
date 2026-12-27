import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { Colors, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { changeTranslation, getSongReviewEntries, refreshReviews, type TranslationEntry } from '@/services/songReviews';
import { estimateReviews, getReviewConsent, requestReviews } from '@/services/translationReview';
import { usdUp } from '@/utils/explainCost';

const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** English is already visible above this control. Only expand the comparison when requested. */
export function TranslationReviewPanel({ entry, dark = false }: { entry: TranslationEntry; dark?: boolean }) {
  const theme = useTheme();
  const colors = dark ? Colors.dark : theme.colors;
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const { target, decision, review } = entry;
  const changed = decision && decision.kind !== 'reset';
  const dismissed = !!target && decision?.dismissed === target.basis;
  const earlier = entry.earlier ?? [];
  const status = !decision && earlier.length ? 'Earlier wording' : decision?.conflict ? 'Compare saved edits' : changed ? decision.kind === 'manual' ? 'Your wording' : 'Corrected'
    : dismissed ? 'Teacher’s reading' : review?.verdict === 'incorrect' ? 'Compare wording' : review?.verdict === 'awkward'
      ? 'More natural wording' : review?.verdict === 'ambiguous' ? 'Another reading' : entry.english ? 'Translation options' : 'Add English';

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try { await task(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save this change.'); }
    finally { setBusy(false); }
  };
  const save = (action: Parameters<typeof changeTranslation>[1], text?: string) => {
    const apply = (rows: TranslationEntry[]) => void run(async () => {
      await changeTranslation(rows, action, text);
      setDraft(null);
      setExpanded(false);
    });
    if (action === 'reset' && !entry.original) {
      Alert.alert('Remove this wording?', 'No source translation is available. The line will have no English.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Remove', onPress: () => apply([entry]) },
      ]);
    } else if (target && !decision && (action === 'accepted' || action === 'manual')) {
      void run(async () => {
        const repeats = (await getSongReviewEntries(entry.songId)).filter((row) =>
          !row.decision && row.key !== entry.key && row.target?.fingerprint === target.fingerprint);
        if (!repeats.length) { await changeTranslation([entry], action, text); setDraft(null); setExpanded(false); return; }
        const all = [entry, ...repeats];
        Alert.alert('Apply to matching repeats?', all.map((row) => clock(row.startMs)).join(' · '), [
          { text: 'Cancel', style: 'cancel' }, { text: 'Only this line', onPress: () => apply([entry]) },
          { text: `All ${all.length} occurrences`, onPress: () => apply(all) },
        ]);
      });
    } else apply([entry]);
  };

  const ask = () => void run(async () => {
    if (!target) return;
    if (target.source !== 'human' && !(await getReviewConsent())) {
      setMessage('To review edits or machine English, turn on “Include private wording” in Settings → AI help.');
      return;
    }
    const estimate = await estimateReviews([target]);
    if (!estimate.requests) { refreshReviews(); return; }
    Alert.alert(estimate.retryUnknown ? 'Previous request may have been billed. Retry?' : 'Check this translation?', `Send the lyric, nearby lines, English and available explanation to your AI service for up to ${usdUp(estimate.usd)}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: estimate.retryUnknown ? 'Approve retry' : 'Review', onPress: () => void run(async () => {
        const done = await requestReviews([target], estimate.usd, { retryUnknown: estimate.retryUnknown });
        if (done?.noAnswer) setMessage('The teacher had no verdict.');
        refreshReviews();
      }) },
    ]);
  });

  const link = (label: string, press: () => void) => (
    <Pressable disabled={busy} onPress={press} accessibilityRole="button" style={styles.link}>
      <Text style={[TextStyles.rowDetail, { color: colors.indigoText }]}>{label}</Text>
    </Pressable>
  );
  const note = [TextStyles.rowDetail, { color: colors.textSecondary }];
  const body = [TextStyles.body, { color: colors.text }];
  const edit = (value: string) => { setMessage(''); setDraft(value); };
  return (
    <View style={styles.wrap}>
      {draft !== null ? (
        <>
          <TextInput value={draft} onChangeText={setDraft} maxLength={500} multiline autoFocus
            accessibilityLabel="Edit English translation" style={[body, styles.input, { borderColor: colors.border }]} />
          <View style={styles.actions}>
            <FilledButton label="Save wording" size="small" disabled={!draft.trim() || busy} onPress={() => save('manual', draft)} />
            {link('Cancel', () => setDraft(null))}
          </View>
        </>
      ) : (
        <>
          {!dismissed && review?.verdict === 'incorrect' && !expanded ? (
            <Text style={[TextStyles.rowDetail, { color: colors.amberText }]}>{review.reason}</Text>
          ) : null}
          <View style={styles.actions}>
            {link(expanded ? 'Hide details' : status, () => {
              if (!entry.english && !decision && !earlier.length) edit('');
              else setExpanded(!expanded);
            })}
            {entry.english ? link('Edit', () => edit(entry.english ?? '')) : null}
            {decision ? link('Undo', () => save('undo')) : null}
          </View>
          {expanded ? (
            <View style={[styles.details, { borderColor: colors.border }]}>
              {changed ? (
                <>
                  <Text style={note}>{decision.basis !== entry.basis ? 'Source updated' : 'Original English'}</Text>
                  <Text style={body} selectable>{entry.original ?? 'No source on this device'}</Text>
                  {decision.original && decision.original !== entry.original ? <Text style={note}>Earlier source · {decision.original}</Text> : null}
                  {entry.sourceCredit ? (
                    entry.sourceUrl ? (
                      <Pressable accessibilityRole="link" accessibilityLabel={`Translation credit: ${entry.sourceCredit}`} onPress={() => void Linking.openURL(entry.sourceUrl!).catch(() => undefined)}>
                        <Text style={note}>Credit · {entry.sourceCredit}</Text>
                      </Pressable>
                    ) : <Text style={note}>Credit · {entry.sourceCredit}</Text>
                  ) : null}
                  {link('Use current source', () => save('reset'))}
                </>
              ) : null}
              {earlier.map((old) => (
                <View key={`${old.i} ${old.text}`}>
                  <Text style={note}>Yours for {old.text}</Text>
                  <Text selectable style={body}>{old.wording}</Text>
                  {link('Edit this wording', () => edit(old.wording))}
                </View>
              ))}
              {decision?.alternatives?.map((wording, i) => (
                <View key={i}>
                  <Text selectable style={body}>{wording}</Text>
                  {link('Edit this saved version', () => edit(wording))}
                </View>
              ))}
              {review ? (
                <>
                  {review.suggestion ? (
                    <>
                      <Text style={note}>{review.uncertain || review.verdict === 'ambiguous' ? 'One possible reading' : 'Suggested English'}</Text>
                      <Text selectable style={body}>{review.suggestion}</Text>
                    </>
                  ) : null}
                  <Text selectable style={note}>{review.reason}</Text>
                  <View style={styles.actions}>
                    {review.suggestion && review.verdict !== 'ambiguous' ? link('Accept', () => save('accepted')) : null}
                    {review.suggestion ? link('Edit suggestion', () => edit(review.suggestion ?? '')) : null}
                    {!dismissed && review.verdict !== 'accurate' ? link('Keep current', () => save('dismiss')) : null}
                  </View>
                </>
              ) : entry.noAnswer ? (
                <Text style={note}>No verdict for this wording</Text>
              ) : target ? link('Check this translation', ask) : null}
            </View>
          ) : null}
        </>
      )}
      {busy || message ? <Text accessibilityLiveRegion="polite" style={note}>{busy ? 'Working…' : message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.md, alignItems: 'center' },
  link: { minHeight: 40, justifyContent: 'center' },
  details: { borderLeftWidth: 2, paddingLeft: Spacing.md, gap: Spacing.xs, marginBottom: Spacing.sm },
  input: { minHeight: 80, borderWidth: 1, borderRadius: 10, padding: Spacing.sm, textAlignVertical: 'top' },
});
