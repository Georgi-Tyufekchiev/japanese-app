import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { BottomSheet } from '@/components/BottomSheet';
import { TextLink } from '@/components/drills/drillPieces';
import { FilledButton } from '@/components/FilledButton';
import { GrammarDiagram } from '@/components/GrammarDiagram';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { IconSize, Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getGrammarSettings } from '@/services/db/grammarSettings';
import { diagramFor } from '@/utils/grammarDiagrams';
import { patternPracticeLesson } from '@/utils/grammarDrillView';
import { getPattern, patternPlace } from '@/utils/grammarPatterns';
import { patternHeading } from '@/utils/patternHeadings';
import { referencePageFor, type ReferencePage } from '@/utils/referencePages';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';
import { workbook } from '@/utils/workbook';

/**
 * A grammar point as a refresher (the learner has had it in class): its heading, one example, how it is built and the
 * points to keep in mind. "All notes and examples" opens the pattern's page once the sheet has gone (docs/rules.md 8);
 * "Practise this pattern" starts its workbook exercises when there are any (`patternPracticeLesson`).
 */
export function GrammarSheet({
  patternId,
  onClose,
  stack,
  links = true,
  onFullPage,
}: {
  patternId: string | null;
  onClose: () => void;
  /** Where "All notes and examples" opens the pattern when the sheet is not inside the Words or Lessons stack (Today). */
  stack?: 'lessons';
  /** false leaves out the links to the pattern's and the reference page, and the practice button: in a review session. */
  links?: boolean;
  /**
   * Opens the pattern's page in place of the sheet's own push, once the sheet has gone: a full-screen session closes
   * itself first (the grammar drill). The reference page's link is left out, since it would open over the session.
   */
  onFullPage?: (patternId: string) => void;
}) {
  const router = useRouter();
  const routes = useStackRoutes(stack);
  const { colors } = useTheme();
  const current = patternId ? getPattern(patternId) : undefined;
  // The last pattern stays while the sheet slides away.
  const [shown, setShown] = useState(current);
  if (current && current !== shown) setShown(current);
  const pattern = current ?? shown;
  const openPage = useRef<string | null>(null);
  // The reference page (Making questions) that covers the pattern opens the same way, once the sheet has gone.
  const openReference = useRef<string | null>(null);
  const openPractice = useRef<{ lesson: number; pattern: string } | null>(null);
  const reference = pattern ? referencePageFor(pattern.id) : undefined;
  const diagram = pattern ? diagramFor(pattern.id) : undefined;
  const example = pattern ? rubyPlainText(parseRubyText(pattern.example.ja)) : '';
  const heading = pattern ? patternHeading(pattern) : null;
  const meaning = pattern && heading && stripRuby(pattern.meaning).toLowerCase() !== heading.english.toLowerCase() ? pattern.meaning : null;
  // Not from a session (`onFullPage`, `links`): it would open a drill over one.
  const offersPractice = links && !onFullPage;
  // The learner's lesson, read as the sheet opens; until then (or with none set) the pattern's own stands.
  const [mine, setMine] = useState<number | null>(null);
  useEffect(() => {
    if (!patternId || !offersPractice) return;
    let active = true;
    getGrammarSettings()
      .then((settings) => {
        if (active) setMine(settings.lesson);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [patternId, offersPractice]);
  const practise = offersPractice && pattern ? patternPracticeLesson(pattern.id, pattern.mnn, mine, workbook) : null;

  return (
    <BottomSheet
      visible={current !== undefined}
      title={pattern ? patternPlace(pattern) : ''}
      onClose={onClose}
      onDismiss={() => {
        const id = openPage.current;
        openPage.current = null;
        const route = openReference.current;
        openReference.current = null;
        const drill = openPractice.current;
        openPractice.current = null;
        // The pattern opens in the stack the sheet is in; a reference page is in the Lessons tab, on top of its hub.
        if (id && onFullPage) onFullPage(id);
        else if (id) router.push(routes.pattern(id), { withAnchor: true });
        else if (route) router.push(route as ReferencePage['route'], { withAnchor: true });
        else if (drill) router.push({ pathname: '/grammar-drill', params: { mode: 'pattern', ...drill } });
      }}
    >
      {pattern && heading ? (
        <>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.heading} accessible accessibilityRole="header" accessibilityLabel={stripRuby(pattern.title)}>
              {heading.japanese ? (
                <RubyText text={heading.japanese} fontSize={TextStyles.jpLead.fontSize} />
              ) : (
                <Text style={[styles.title, { color: colors.text }]}>{heading.english}</Text>
              )}
              {heading.japanese ? <RubyNote text={heading.english} style={[styles.english, { color: colors.text }]} /> : null}
              {meaning ? <RubyNote text={meaning} style={[styles.meaning, { color: colors.textSecondary }]} /> : null}
            </View>
            <View style={[styles.rule, { backgroundColor: colors.border }]} />
            <View style={styles.example}>
              <View style={styles.exampleRow}>
                <RubyText text={pattern.example.ja} fontSize={Type.xl} style={styles.exampleText} />
                <AudioButton text={example} size={IconSize.md} label="Read the example aloud" box={44} />
              </View>
              <Text style={[styles.meaning, { color: colors.textSecondary }]}>{pattern.example.en}</Text>
            </View>
            <View style={[styles.rule, { backgroundColor: colors.border }]} />
            <Text style={[styles.section, { color: colors.text }]} accessibilityRole="header">How it works</Text>
            <RubyNote text={pattern.formation} style={[styles.formation, { color: colors.text }]} />
            {pattern.points.length > 0 ? (
              <View style={[styles.points, { borderLeftColor: colors.indigo }]}>
                {pattern.points.map((point) => (
                  <RubyNote key={point} text={point} style={[styles.meaning, { color: colors.textSecondary }]} />
                ))}
              </View>
            ) : null}
            {diagram ? <GrammarDiagram diagram={diagram} highlight={pattern.id} compact /> : null}
            <View>
              {links ? (
                <TextLink
                  label="All notes and examples"
                  onPress={() => {
                    openPage.current = pattern.id;
                    onClose();
                  }}
                />
              ) : null}
              {links && reference && !onFullPage ? (
                <TextLink
                  label={`Also in ${reference.title}`}
                  onPress={() => {
                    openReference.current = reference.route;
                    onClose();
                  }}
                />
              ) : null}
            </View>
          </ScrollView>
          {practise !== null ? (
            <View style={styles.footer}>
              <FilledButton
                label="Practise this pattern"
                onPress={() => {
                  openPractice.current = { lesson: practise, pattern: pattern.id };
                  onClose();
                }}
              />
            </View>
          ) : null}
        </>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    gap: Spacing.ms,
  },
  heading: {
    gap: Spacing.xs,
    alignItems: 'flex-start',
  },
  title: {
    ...TextStyles.title,
  },
  english: {
    ...TextStyles.sectionTitle,
  },
  meaning: {
    ...TextStyles.body,
  },
  rule: {
    height: StyleSheet.hairlineWidth,
  },
  example: {
    gap: Spacing.xs,
  },
  exampleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  exampleText: {
    flex: 1,
  },
  section: {
    ...TextStyles.sectionTitle,
  },
  formation: {
    ...TextStyles.body,
  },
  points: {
    gap: Spacing.sm,
    borderLeftWidth: 2,
    paddingLeft: Spacing.md,
  },
  footer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.ms,
  },
});
