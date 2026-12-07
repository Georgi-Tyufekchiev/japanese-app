import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { BottomSheet } from '@/components/BottomSheet';
import { GrammarDiagram } from '@/components/GrammarDiagram';
import { RubyNote } from '@/components/RubyNote';
import { RubyText } from '@/components/RubyText';
import { Fonts, IconSize, jlptTextColor, Spacing, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { diagramFor } from '@/utils/grammarDiagrams';
import { getPattern, patternPlace } from '@/utils/grammarPatterns';
import { referencePageFor, type ReferencePage } from '@/utils/referencePages';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';

/**
 * A grammar point as a refresher (the learner has had it in class): the meaning, how it is built, the points to keep
 * in mind and one example; "Full page" opens the pattern's page once the sheet has gone (docs/rules.md 8).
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
  /** Where "Full page" opens the pattern when the sheet is not inside the Words or Lessons stack (Today). */
  stack?: 'lessons';
  /** false leaves out "Full page" and the reference page: in a review session, which they would leave. */
  links?: boolean;
  /**
   * Opens the pattern's page in place of the sheet's own push, once the sheet has gone: a full-screen session closes
   * itself first (the grammar drill). The reference page's link is left out, since it would open over the session.
   */
  onFullPage?: (patternId: string) => void;
}) {
  const router = useRouter();
  const routes = useStackRoutes(stack);
  const { colors, isDark } = useTheme();
  const current = patternId ? getPattern(patternId) : undefined;
  // The last pattern stays while the sheet slides away.
  const [shown, setShown] = useState(current);
  if (current && current !== shown) setShown(current);
  const pattern = current ?? shown;
  const openPage = useRef<string | null>(null);
  // The reference page (Making questions) that covers the pattern opens the same way, once the sheet has gone.
  const openReference = useRef<string | null>(null);
  const reference = pattern ? referencePageFor(pattern.id) : undefined;
  const diagram = pattern ? diagramFor(pattern.id) : undefined;
  const example = pattern ? rubyPlainText(parseRubyText(pattern.example.ja)) : '';

  return (
    <BottomSheet
      visible={current !== undefined}
      title={stripRuby(pattern?.title ?? '')}
      onClose={onClose}
      onDismiss={() => {
        const id = openPage.current;
        openPage.current = null;
        const route = openReference.current;
        openReference.current = null;
        // The pattern opens in the stack the sheet is in; a reference page is in the Lessons tab, on top of its hub.
        if (id && onFullPage) onFullPage(id);
        else if (id) router.push(routes.pattern(id), { withAnchor: true });
        else if (route) router.push(route as ReferencePage['route'], { withAnchor: true });
      }}
    >
      {pattern ? (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={[styles.place, { color: jlptTextColor(pattern.level, isDark) }]}>{patternPlace(pattern)}</Text>
          {/* Reading first, as on the full page: the example, then what the pattern means and how it is built. */}
          <View style={styles.example}>
            <View style={styles.exampleRow}>
              <RubyText text={pattern.example.ja} fontSize={Type.xl} style={styles.exampleText} />
              <AudioButton text={example} size={IconSize.md} label="Read the example aloud" />
            </View>
            <Text style={[styles.english, { color: colors.textSecondary }]}>{pattern.example.en}</Text>
          </View>
          <View style={[styles.rule, { backgroundColor: colors.border }]} />
          <RubyNote text={pattern.meaning} style={[styles.meaning, { color: colors.text }]} />
          <RubyNote text={pattern.formation} style={[styles.formation, { color: colors.text }]} />
          {diagram ? (
            <View style={styles.diagram}>
              <GrammarDiagram diagram={diagram} highlight={pattern.id} compact />
            </View>
          ) : null}
          {pattern.points.length > 0 ? (
            <View style={styles.points}>
              {pattern.points.map((point) => (
                <RubyNote key={point} text={`• ${point}`} style={[styles.point, { color: colors.textSecondary }]} />
              ))}
            </View>
          ) : null}
          {links ? (
          <Pressable
            onPress={() => {
              openPage.current = pattern.id;
              onClose();
            }}
            accessibilityRole="button"
            hitSlop={8}
            style={styles.linkRow}
          >
            <Text style={[styles.link, { color: colors.indigoText }]}>Full page, with real sentences</Text>
            <ChevronRight color={colors.indigoText} size={IconSize.sm} />
          </Pressable>
          ) : null}
          {links && reference && !onFullPage ? (
            <Pressable
              onPress={() => {
                openReference.current = reference.route;
                onClose();
              }}
              accessibilityRole="button"
              hitSlop={8}
              style={styles.linkRow}
            >
              <Text style={[styles.link, { color: colors.indigoText }]}>Also in {reference.title}</Text>
              <ChevronRight color={colors.indigoText} size={IconSize.sm} />
            </Pressable>
          ) : null}
        </ScrollView>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    gap: Spacing.sm,
  },
  place: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
  },
  formation: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    lineHeight: 22,
  },
  points: {
    gap: Spacing.xs,
  },
  diagram: {
    paddingVertical: Spacing.xs,
  },
  point: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 20,
  },
  example: {
    gap: Spacing.xs,
    paddingTop: Spacing.xs,
  },
  rule: {
    height: StyleSheet.hairlineWidth,
    marginVertical: Spacing.xs,
  },
  exampleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  exampleText: {
    flex: 1,
  },
  english: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingTop: Spacing.xs,
  },
  link: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
});
