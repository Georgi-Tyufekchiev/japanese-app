import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { Spacing, TextStyles } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getGrammarRetention, type GrammarRetention } from '@/services/db';
import { localDateString } from '@/services/srs/dates';
import type { DailyLyric } from '@/utils/dailyLines';
import { getPattern, GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';
import { patternHeading } from '@/utils/patternHeadings';
import { stripRuby } from '@/utils/ruby';

function suggestion(lesson: number, history: Map<string, GrammarRetention>, today: string) {
  const eligible = [...history].filter(([id]) => (getPattern(id)?.mnn ?? Infinity) <= lesson);
  // Rotate overdue work so a pattern without a workbook question cannot block the others.
  const day = Math.floor(Date.parse(today) / 86_400_000);
  const recent = eligible.filter(([, entry]) => !entry.lastCorrect && entry.lastDay === today);
  const overdue = eligible.filter(([, entry]) => entry.revisitDay <= today)
    .sort((a, b) => a[1].revisitDay.localeCompare(b[1].revisitDay));
  const candidates = recent.length ? recent : overdue;
  const selected = candidates.length ? candidates[day % candidates.length] : undefined;
  const current = GRAMMAR_PATTERNS.filter((p) => p.mnn === lesson && !history.has(p.id));
  const pattern = selected ? getPattern(selected[0]) : current.length ? current[day % current.length] : undefined;
  const entry = selected?.[1];
  if (!pattern) return null;
  const { japanese, english } = patternHeading(pattern);
  return {
    id: pattern.id,
    title: japanese ? `${stripRuby(japanese)} · ${english}` : english,
    prompt: !entry ? 'Say an example aloud' : entry.lastCorrect ? 'Recall an earlier pattern' : 'Revisit a recent mistake',
    evidence: entry?.lastCorrect ? entry.label : undefined,
  };
}

/** A carousel of suggestions, never a completion record. The next suggestion is ready on return. */
export function LessonStep({ lesson, lyric }: { lesson: number; lyric: DailyLyric | null }) {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  const [day, setDay] = useState(() => localDateString(new Date()));
  const [index, setIndex] = useState(0);
  const [focus, setFocus] = useState<ReturnType<typeof suggestion>>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    const today = localDateString(new Date());
    if (day !== today) {
      setDay(today);
      setIndex(0);
    }
    void getGrammarRetention()
      .then((history) => {
        if (active) setFocus(suggestion(lesson, history, today));
      })
      .catch(() => { if (active) setFocus(null); });
    return () => { active = false; };
  }, [day, lesson]));

  const steps: { evidence?: string; prompt: string; title: string; action: string; link: Href }[] = [{
    prompt: 'Practise your lesson',
    title: 'A short grammar round',
    action: 'Practise',
    link: { pathname: '/grammar-drill', params: { lesson: String(lesson), mode: 'start' } },
  }];
  if (focus) steps.push({ ...focus, action: 'Explore', link: routes.pattern(focus.id) });
  if (lyric) steps.push({ prompt: 'Listen and repeat', title: lyric.songTitle, action: 'Listen', link: lyric.link as Href });
  const position = index % steps.length;
  const step = steps[position];
  // The round can create the first mistake. Reserve the next position even
  // when there is no second suggestion until the history refreshes on return.
  const next = () => setIndex(steps.length === 1 ? 1 : (position + 1) % steps.length);
  return (
    <View style={[styles.step, { borderTopColor: colors.border }]}>
      <View style={styles.copy}>
        <Text style={[TextStyles.meta, { color: colors.textSecondary }]}>{step.prompt}</Text>
        <Text style={[TextStyles.rowTitle, { color: colors.text }]}>{step.title}</Text>
        {step.evidence ? <Text style={[TextStyles.meta, { color: colors.textSecondary }]}>{step.evidence}</Text> : null}
      </View>
      <View style={styles.actions}>
        <FilledButton label={step.action} size="small" variant="outline" onPress={() => { next(); router.push(step.link); }} />
        {steps.length > 1 ? <FilledButton label="Next" accessibilityLabel="Next suggestion" size="small" variant="plain" onPress={next} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  step: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.md, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  copy: { flexGrow: 1, flexBasis: 152, gap: Spacing.xs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
});
