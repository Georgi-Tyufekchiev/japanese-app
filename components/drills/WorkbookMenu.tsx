import { ArrowRight, BookOpen, ChevronRight, X } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { Fonts, IconSize, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { GRAMMAR_DRILL_LENGTH } from '@/utils/grammarDrillSession';
import { skills, type Focus, type Skill } from '@/utils/grammarWorkbook';
import { workbook } from '@/utils/workbook';

export type DrillMode = Focus | 'classic';

export function WorkbookMenu({ lesson, classic, start, close }: {
  lesson: number;
  classic: boolean;
  start: (mode: DrillMode) => void;
  close: () => void;
}) {
  const { colors } = useTheme();
  const available = workbook.filter((e) => e.lesson <= lesson);
  const current = available.filter((e) => e.lesson === lesson);
  const single = available.length === current.length;
  const primary = current.length ? 'lesson' : classic ? 'classic' : 'mixed';
  const scope = lesson === 1 ? 'Lesson 1' : `Lessons 1–${Math.min(lesson, 12)}`;
  const count = (n: number) => `${Math.min(n, GRAMMAR_DRILL_LENGTH)} ${n === 1 ? 'question' : 'questions'}`;
  const row = (mode: DrillMode, label: string, detail: string) => (
    <Pressable key={mode} accessibilityRole="button" onPress={() => start(mode)}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed ? PRESSED_OPACITY : 1 }]}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <Text style={[styles.note, { color: colors.textSecondary }]}>{detail}</Text>
      <ChevronRight size={IconSize.sm} color={colors.textSecondary} />
    </Pressable>
  );
  return (
    <>
      <View style={styles.bar}>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={close} style={({ pressed }) => [styles.close, { opacity: pressed ? PRESSED_OPACITY : 1 }]}>
          <X color={colors.textSecondary} size={IconSize.lg} />
        </Pressable>
        <Text style={[styles.heading, { color: colors.text }]}>Grammar practice</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content} alwaysBounceVertical={false}>
        <View style={[styles.hero, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.bar}>
            <BookOpen color={colors.amberText} size={IconSize.md} />
            <Text style={[styles.label, { color: colors.amberText }]}>
              {primary === 'classic' ? 'Sentence drill' : 'Workbook'} · {primary === 'mixed' ? scope : 'Lesson ' + lesson}
            </Text>
          </View>
          <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">
            {current.length ? count(current.length) : 'Cumulative review'}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {current.length ? [...new Set(current.map((q) => skills[q.skill]))].join(' · ')
              : primary === 'classic' ? 'Particles and forms from your notes and the sentence collection.' : 'Review earlier workbook exercises.'}
          </Text>
          <FilledButton label={primary === 'lesson' ? 'Practise this lesson' : 'Start review'} icon={ArrowRight} color={colors.amber} onPress={() => start(primary)} />
        </View>
        {!single && primary !== 'mixed' && row('mixed', 'Mixed workbook', scope)}
        {classic && primary !== 'classic' && row('classic', 'Sentence drill', 'Particles & forms')}
        {!single && (
          <>
            <Text style={[styles.section, { color: colors.textSecondary }]} accessibilityRole="header">By skill · {scope}</Text>
            {(Object.keys(skills) as Skill[]).map((skill) => {
              const n = available.filter((e) => e.skill === skill).length;
              return n > 0 && row(skill, skills[skill], count(n));
            })}
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  close: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center', marginLeft: -Spacing.sm },
  content: { paddingVertical: Spacing.md },
  hero: { borderWidth: StyleSheet.hairlineWidth, padding: Spacing.md, borderRadius: Radius.lg, gap: Spacing.sm, marginBottom: Spacing.sm },
  section: { fontFamily: Fonts.latin, fontSize: Type.sm, fontWeight: '600', marginTop: Spacing.lg },
  heading: { fontFamily: Fonts.uiBold, fontSize: Type.xl, flexShrink: 1 },
  body: { fontFamily: Fonts.latin, fontSize: Type.md, lineHeight: 22, marginBottom: Spacing.sm },
  label: { flex: 1, fontFamily: Fonts.latin, fontSize: Type.md, fontWeight: '600' },
  note: { fontFamily: Fonts.latin, fontSize: Type.sm, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: Spacing.sm, gap: Spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
});
