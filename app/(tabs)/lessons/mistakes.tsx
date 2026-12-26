import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { ListRow } from '@/components/ListRow';
import { RubyNote } from '@/components/RubyNote';
import { Section } from '@/components/Section';
import { EmptyView, ErrorView, LoadingView } from '@/components/StateView';
import { ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useMyLesson } from '@/hooks/useMyLesson';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getGrammarRetention, type GrammarRetention } from '@/services/db';
import { patternPracticeLesson } from '@/utils/grammarDrillView';
import { getPattern } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';
import { workbook } from '@/utils/workbook';

function notebook(history: Map<string, GrammarRetention>) {
  const entries = [...history].flatMap(([id, record]) => {
    const pattern = getPattern(id);
    return pattern && record.lastMissDay ? [{ pattern, ...record, lastMissDay: record.lastMissDay }] : [];
  });
  return entries.sort((a, b) => b.misses - a.misses || b.lastMissDay.localeCompare(a.lastMissDay));
}

export default function MistakesScreen() {
  const router = useRouter();
  const routes = useStackRoutes();
  const mine = useMyLesson();
  const { colors } = useTheme();
  const [entries, setEntries] = useState<ReturnType<typeof notebook> | null>();
  const request = useRef(0);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => {
    const current = ++request.current;
    void getGrammarRetention().then(notebook)
      .then((rows) => { if (current === request.current) setEntries(rows); })
      .catch(() => { if (current === request.current) setEntries(null); });
  }, []);
  useFocusEffect(useCallback(() => {
    load();
    return () => { request.current++; };
  }, [load]));

  if (entries === undefined) return <LoadingView />;
  if (entries === null) return <ErrorView text="Couldn’t load your grammar history." onRetry={() => {
    setEntries(undefined);
    load();
  }} />;
  if (!entries.length) return <EmptyView text="Missed grammar patterns will appear here after a graded round."
    action={{ label: 'Practise grammar', onPress: () => router.push({ pathname: '/grammar-drill', params: { lesson: String(mine ?? 1), mode: 'start' } }) }} />;

  const groups = [
    { title: 'Try again', rows: entries.filter((e) => !e.lastCorrect) },
    { title: 'Corrected', rows: entries.filter((e) => e.days === 1) },
    { title: 'Recalled on multiple days', rows: entries.filter((e) => e.days >= 2) },
  ];
  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Text style={[TextStyles.body, { color: colors.textSecondary }]}>
        Your graded grammar practice across all lessons. Open a pattern to review the rule and try it again.
      </Text>
      {groups.map(({ title, rows }) => rows.length > 0 && (
        <Section key={title} title={title}>
          <View>
            {rows.map(({ pattern, misses, lastMissDay, lastCorrect, label }, i) => {
              const { id, mnn, example } = pattern;
              const expanded = open === id;
              const lesson = expanded ? patternPracticeLesson(id, mnn, mine, workbook) : null;
              return (
                <View key={id}>
                  <ListRow title={stripRuby(pattern.title)} expanded={expanded}
                    detail={`${misses} ${misses === 1 ? 'miss' : 'misses'} · Last missed ${lastMissDay}`}
                    value={mnn ? `L${mnn}` : undefined} last={expanded || i === rows.length - 1}
                    onPress={() => setOpen(expanded ? null : id)} />
                  {expanded && (
                    <View style={styles.detail}>
                      {lastCorrect && <Text style={[TextStyles.meta, { color: colors.sageText }]}>{label} since your last miss</Text>}
                      <RubyNote text={pattern.formation} style={[TextStyles.body, { color: colors.indigoText }]} />
                      <RubyNote text={pattern.note} style={TextStyles.body} />
                      <RubyNote text={example.ja} style={TextStyles.jpLead} />
                      <Text style={[TextStyles.body, { color: colors.textSecondary }]}>{example.en}</Text>
                      <View style={styles.actions}>
                        {lesson !== null && <FilledButton label="Practise this pattern" size="small" onPress={() => router.push({
                          pathname: '/grammar-drill', params: { lesson: String(lesson), mode: 'pattern', pattern: id },
                        })} />}
                        <FilledButton label="Open pattern" variant="outline" size="small" onPress={() => router.push(routes.pattern(id))} />
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </Section>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { ...ReadingColumn, padding: Spacing.md, gap: Spacing.xl, paddingBottom: Spacing.xl * 2 },
  detail: { gap: Spacing.sm, paddingBottom: Spacing.lg },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
});
