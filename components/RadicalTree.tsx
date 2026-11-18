import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, MaxScale, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { ComponentNode, KanjiSummary } from '@/types/kanji';

interface RadicalTreeProps {
  components: ComponentNode[];
  /** Components that are dictionary kanji, used for meanings and navigation. */
  componentKanji: KanjiSummary[];
  radical: string;
  radicalName: string;
  onOpenKanji: (literal: string) => void;
}

/** KanjiVG component hierarchy, marking the radical and the phonetic component. */
export function RadicalTree({ components, componentKanji, radical, radicalName, onOpenKanji }: RadicalTreeProps) {
  const byLiteral = new Map(componentKanji.map((k) => [k.literal, k]));

  if (components.length === 0) {
    return <NoComponents radical={radical} radicalName={radicalName} />;
  }
  return (
    <View>
      {components.map((node, index) => (
        <TreeNode
          key={`${node.element}${index}`}
          node={node}
          depth={0}
          byLiteral={byLiteral}
          radicalName={radicalName}
          onOpenKanji={onOpenKanji}
        />
      ))}
    </View>
  );
}

function NoComponents({ radical, radicalName }: { radical: string; radicalName: string }) {
  const { colors } = useTheme();
  return (
    <Text style={[styles.note, { color: colors.textSecondary }]}>
      A single component — it is itself the radical {radical} ({radicalName}).
    </Text>
  );
}

interface TreeNodeProps {
  node: ComponentNode;
  depth: number;
  byLiteral: Map<string, KanjiSummary>;
  radicalName: string;
  onOpenKanji: (literal: string) => void;
}

function TreeNode({ node, depth, byLiteral, radicalName, onOpenKanji }: TreeNodeProps) {
  const { colors } = useTheme();
  const kanji = byLiteral.get(node.element);
  const meaning = node.radical ? radicalName : kanji?.meanings[0];
  const tags = [node.radical ? 'radical' : null, node.phonetic ? 'sound' : null, node.position].filter(
    (tag): tag is string => Boolean(tag),
  );

  const row = (
    <View style={[styles.row, { paddingLeft: depth * Spacing.lg }]}>
      {depth > 0 ? <View style={[styles.connector, { backgroundColor: colors.border }]} /> : null}
      <Text
        maxFontSizeMultiplier={MaxScale.display}
        // large text: 26 pt
        style={[styles.element, { color: node.radical ? colors.amber : colors.text }]}
      >
        {node.element}
      </Text>
      <View style={styles.info}>
        {meaning ? (
          <Text style={[styles.meaning, { color: colors.text }]} numberOfLines={1}>
            {meaning}
          </Text>
        ) : null}
        {tags.length > 0 ? (
          <Text style={[styles.tags, { color: colors.textSecondary }]}>{tags.join(' · ')}</Text>
        ) : null}
      </View>
    </View>
  );

  return (
    <View>
      {kanji ? (
        <Pressable
          onPress={() => onOpenKanji(node.element)}
          accessibilityRole="button"
          accessibilityLabel={`${node.element}, ${meaning ?? ''}, ${tags.join(', ')}`}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
        >
          {row}
        </Pressable>
      ) : (
        row
      )}
      {node.children.map((child, index) => (
        <TreeNode
          key={`${child.element}${index}`}
          node={child}
          depth={depth + 1}
          byLiteral={byLiteral}
          radicalName={radicalName}
          onOpenKanji={onOpenKanji}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  connector: {
    width: 10,
    height: 1,
    marginLeft: -14,
  },
  element: {
    fontFamily: Fonts.kanji,
    fontSize: 26, // kanji size
    width: 34,
    textAlign: 'center',
  },
  info: {
    flex: 1,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
  },
  tags: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
});
