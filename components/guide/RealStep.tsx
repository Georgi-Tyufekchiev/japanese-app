import * as Haptics from 'expo-haptics';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { TextLink } from '@/components/drills/drillPieces';
import { FilledButton } from '@/components/FilledButton';
import { GuideBar } from '@/components/guide/GuideBar';
import { GuidePage } from '@/components/guide/GuidePage';
import { useGuideStep } from '@/components/guide/thread';
import { RubyText } from '@/components/RubyText';
import { SentencePieces } from '@/components/SentencePieces';
import { LineClip } from '@/components/songs/LineClip';
import { LoadingView } from '@/components/StateView';
import { Spacing, TextStyles, Type } from '@/constants/theme';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { useTheme } from '@/hooks/useTheme';
import { getGuideLine, updateGuide, type GuideLine } from '@/services/db/guide';
import { remember } from '@/utils/guide';

/** For real: one line with today's pattern. Listen with the English hidden, guess, then reveal. */
export function RealStep() {
  const { colors } = useTheme();
  const router = useRouter();
  const routes = useStackRoutes();
  const guide = useGuideStep('real');
  const { day, next } = guide;
  const [line, setLine] = useState<GuideLine | null>(null);
  const [revealed, setRevealed] = useState(false);
  const loaded = day !== undefined;

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    (day ? getGuideLine(day) : Promise.resolve(null))
      // No line, or it can't be read: the step is passed over.
      .catch(() => null)
      .then((found) => {
        if (!active) return;
        if (!found) void next();
        else setLine(found);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the line is read once, as the day was on arrival
  }, [loaded]);

  if (!line) return <LoadingView />;

  const reveal = () => {
    void Haptics.selectionAsync();
    setRevealed(true);
    void updateGuide((s) => ({ ...s, shown: remember(s.shown, [line.key]) })).catch(() => undefined);
  };

  return (
    <GuidePage
      title="For real"
      onClose={() => router.back()}
      bar={<GuideBar step="real" position={guide.position} total={guide.total} titled onSkip={() => void next()} />}
      footer={revealed ? <FilledButton label="Finish" onPress={() => void next()} chevron /> : <FilledButton label="Show English" onPress={reveal} />}
    >
      <View style={styles.block}>
        {line.segments ? (
          <RubyText segments={line.segments} fontSize={Type.xl} highlightRange={line.marks} highlightColor={colors.amberText} />
        ) : (
          <SentencePieces pieces={line.pieces ?? []} highlight={line.highlight} fontSize={Type.xl} />
        )}
        <View style={styles.row}>
          <Text style={[TextStyles.meta, styles.grow, { color: colors.textSecondary }]}>{line.from}</Text>
          <AudioButton text={line.japanese} label="Listen to the line" box={44} />
        </View>
      </View>
      {line.clip ? <LineClip {...line.clip} /> : null}
      {revealed ? (
        <View style={styles.block}>
          <Text style={[styles.english, { color: colors.text }]}>{line.english}</Text>
          <TextLink label="Break it down" onPress={() => router.push(routes.breakdown(line.japanese))} />
          {line.reels ? <TextLink label="Open in Reels" onPress={() => router.push({ pathname: '/reels', params: line.reels! } as Href)} /> : null}
        </View>
      ) : null}
    </GuidePage>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  grow: { flex: 1 },
  block: { gap: Spacing.sm },
  english: { ...TextStyles.sectionTitle, fontSize: Type.lg, lineHeight: 26 },
});
