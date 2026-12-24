import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { Section } from '@/components/Section';
import { ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { DrillMode } from '@/utils/grammarDrillView';
import { GRAMMAR_DRILL_LENGTH } from '@/utils/grammarDrillSession';
import { skills, type Skill } from '@/utils/grammarWorkbook';
import { workbook } from '@/utils/workbook';

import { ModalHeader } from './drillPieces';

interface Row {
  mode: DrillMode;
  title: string;
  detail?: string;
  value?: string;
}

/**
 * The drill's options page: the workbook rounds, the sentence drill when it has sentences (first past the workbook's
 * last lesson), and one round per skill, each with how many questions it asks. The sentence drill's length is only
 * known once it is built, so its row has no count.
 */
export function WorkbookMenu({ lesson, classic, start, close }: {
  lesson: number;
  classic: boolean;
  start: (mode: DrillMode) => void;
  close: () => void;
}) {
  const { colors } = useTheme();
  const available = workbook.filter((e) => e.lesson <= lesson);
  const current = available.filter((e) => e.lesson === lesson);
  // Lesson 1 has nothing earlier to mix in, and its skills are all in the lesson's own round.
  const single = available.length === current.length;
  const last = Math.max(1, ...available.map((e) => e.lesson));
  const beyond = lesson > last;
  const count = (n: number) => `${Math.min(n, GRAMMAR_DRILL_LENGTH)} ${n === 1 ? 'question' : 'questions'}`;

  const rounds: Row[] = [];
  if (current.length) rounds.push({ mode: 'lesson', title: `Lesson ${lesson}`, value: count(current.length) });
  if (!single) {
    rounds.push({ mode: 'mixed', title: 'Mixed review', detail: beyond ? `Lessons 1–${last}` : undefined, value: count(available.length) });
  }
  const sentences: Row[] = classic ? [{ mode: 'classic', title: 'Sentence drill', detail: 'Particles and forms' }] : [];
  const bySkill: Row[] = single ? [] : (Object.keys(skills) as Skill[]).flatMap((skill) => {
    const n = available.filter((e) => e.skill === skill).length;
    return n > 0 ? [{ mode: skill, title: skills[skill], value: count(n) }] : [];
  });

  const rows = (list: Row[]) => (
    <View>
      {list.map(({ mode, ...row }, i) => (
        <ListRow key={mode} {...row} onPress={() => start(mode)} last={i === list.length - 1} />
      ))}
    </View>
  );
  const workbookRows = rounds.length > 0 && <Section key="workbook" title="Workbook">{rows(rounds)}</Section>;
  const sentenceRows = sentences.length > 0 && <Section key="sentences" title="Sentences">{rows(sentences)}</Section>;

  return (
    <>
      <ModalHeader title="Practice options" onClose={close} />
      <ScrollView contentContainerStyle={styles.content} alwaysBounceVertical={false}>
        {beyond ? [sentenceRows, workbookRows] : [workbookRows, sentenceRows]}
        {bySkill.length > 0 && (
          <Section
            title="By skill"
            action={
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                {beyond ? `Lessons 1–${last}` : `Through lesson ${lesson}`}
              </Text>
            }
          >
            {rows(bySkill)}
          </Section>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { ...ReadingColumn, paddingHorizontal: Spacing.md, paddingTop: Spacing.md, paddingBottom: Spacing.xl, gap: Spacing.lg },
  meta: { ...TextStyles.meta },
});
