import { useRouter } from 'expo-router';
import { SlidersHorizontal } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BilingualRow } from '@/components/BilingualRow';
import { FilledButton } from '@/components/FilledButton';
import { SquishPressable } from '@/components/Motion';
import { IconSize, Radius, Spacing, TextStyles } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getGrammarDrillReady } from '@/services/db/grammarDrill';
import type { GrammarPattern } from '@/utils/grammarPatterns';
import { grammarActionLabel } from '@/utils/lessonView';
import { patternHeading } from '@/utils/patternHeadings';
import { workbook } from '@/utils/workbook';

const WORKBOOK_LESSONS: ReadonlySet<number> = new Set(workbook.map((e) => e.lesson));

interface GrammarPartProps {
  lesson: number;
  patterns: readonly GrammarPattern[];
  onOpen: (patternId: string) => void;
}

/** A lesson's grammar as a numbered table of contents, then its practice: the right round at once, or the choices. */
export function GrammarPart({ lesson, patterns, onOpen }: GrammarPartProps) {
  const router = useRouter();
  const routes = useStackRoutes();
  const { colors } = useTheme();
  // Asked only of a lesson past the workbook: the others have their own exercises whatever the sentence drill holds.
  const [ready, setReady] = useState<{ lesson: number; ready: boolean } | null>(null);
  const asks = patterns.length > 0 && !WORKBOOK_LESSONS.has(lesson);
  useEffect(() => {
    if (!asks) return;
    let active = true;
    getGrammarDrillReady(lesson)
      .catch(() => false)
      .then((value) => {
        if (active) setReady({ lesson, ready: value });
      });
    return () => {
      active = false;
    };
  }, [asks, lesson]);

  const notebook = (
    <FilledButton label="Mistake notebook" variant="plain" size="small" onPress={() => router.push('/lessons/mistakes')} />
  );

  if (patterns.length === 0) {
    return (
      <View style={styles.none}>
        <Text style={[styles.note, { color: colors.textSecondary }]}>No grammar points in this lesson.</Text>
        <FilledButton label="Reference" variant="plain" onPress={() => router.push(routes.references())} style={styles.link} />
        {notebook}
      </View>
    );
  }

  const label = grammarActionLabel({
    lesson,
    hasPatterns: true,
    workbookLessons: WORKBOOK_LESSONS,
    drillReady: ready?.lesson === lesson ? ready.ready : null,
  });
  const drill = (mode?: 'start') =>
    router.push({ pathname: '/grammar-drill', params: mode ? { lesson: String(lesson), mode } : { lesson: String(lesson) } });

  return (
    <View style={styles.part}>
      <View>
        {patterns.map((pattern, i) => {
          const heading = patternHeading(pattern);
          return (
            <BilingualRow
              key={pattern.id}
              number={i + 1}
              japanese={heading.japanese}
              english={heading.english}
              onPress={() => onOpen(pattern.id)}
            />
          );
        })}
      </View>
      {label ? (
        <View style={styles.actions}>
          <FilledButton label={label} onPress={() => drill('start')} style={styles.primary} />
          <SquishPressable
            onPress={() => drill()}
            accessibilityRole="button"
            accessibilityLabel="Practice options"
            style={[styles.options, { backgroundColor: colors.indigoSoft }]}
          >
            <SlidersHorizontal color={colors.indigoText} size={IconSize.md} />
          </SquishPressable>
        </View>
      ) : null}
      {notebook}
    </View>
  );
}

const styles = StyleSheet.create({
  part: {
    gap: Spacing.ms,
  },
  none: {
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  // A text link's own padding, taken back so its word starts on the margin.
  link: {
    marginLeft: -Spacing.sm,
  },
  note: {
    ...TextStyles.rowDetail,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.ms,
  },
  primary: {
    flex: 1,
  },
  options: {
    width: 52,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
});
