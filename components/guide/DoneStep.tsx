import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { GuidePage } from '@/components/guide/GuidePage';
import { guideOffer } from '@/components/guide/offers';
import { RubyText } from '@/components/RubyText';
import { SectionTitle } from '@/components/SectionTitle';
import { LoadingView } from '@/components/StateView';
import { startStudy } from '@/components/TodayCard';
import { Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getTodayPlan } from '@/services/db';
import { getGrammarRetention } from '@/services/db/grammarRetention';
import { getGuide } from '@/services/db/guide';
import type { TodayPlan } from '@/services/db/today';
import { localDateString } from '@/services/srs/dates';
import { dueAgain, type GuideDay } from '@/utils/guide';
import { getPattern } from '@/utils/grammarPatterns';
import { patternHeading } from '@/utils/patternHeadings';
import { patternName } from '@/utils/songPatternLines';

interface End {
  day: GuideDay;
  back: string | null;
  plan: TodayPlan | null;
}

async function load(): Promise<End | null> {
  const now = new Date();
  const [{ day, notYet }, retention, plan] = await Promise.all([getGuide(), getGrammarRetention(now), getTodayPlan(now).catch(() => null)]);
  if (!day) return null;
  const today = localDateString(now);
  const revisit = retention.get(day.pattern)?.revisitDay;
  const back = notYet[day.pattern] ? 'is due again tomorrow' : revisit ? dueAgain(revisit, today) : null;
  return { day, back, plan };
}

/** The end of the session: the pattern, what was said, when it comes back, the minutes, and what is still offered. */
export function DoneStep() {
  const { colors } = useTheme();
  const router = useRouter();
  const [end, setEnd] = useState<End | null>(null);

  useEffect(() => {
    let active = true;
    load()
      .catch(() => null)
      .then((found) => {
        if (!active) return;
        if (!found) router.back();
        else setEnd(found);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once
  }, []);

  if (!end) return <LoadingView />;

  const pattern = getPattern(end.day.pattern);
  const heading = pattern ? patternHeading(pattern) : null;
  const minutes = Math.max(1, Math.round(end.day.ms / 60_000));
  const { plan } = end;
  const offer = plan ? guideOffer(plan) : null;

  return (
    <GuidePage title="Session done" onClose={() => router.back()} footer={<FilledButton label="Done" onPress={() => router.back()} />}>
      {heading ? (
        <View>
          {heading.japanese ? <RubyText text={heading.japanese} fontSize={Type.xl} /> : null}
          <Text style={[TextStyles.body, { color: colors.textSecondary }]}>{heading.english}</Text>
        </View>
      ) : null}
      {end.day.said.length > 0 ? (
        <View style={styles.block}>
          <SectionTitle>You said</SectionTitle>
          {end.day.said.map((sentence) => (
            <RubyText key={sentence} text={sentence} fontSize={Type.xl} />
          ))}
        </View>
      ) : null}
      <View>
        {end.back ? <Text style={[TextStyles.body, { color: colors.text }]}>{`${patternName(end.day.pattern)} ${end.back}`}</Text> : null}
        <Text style={[TextStyles.meta, { color: colors.textSecondary }]}>{`${minutes} min`}</Text>
      </View>
      {plan && offer ? <FilledButton label={offer} variant="outline" onPress={() => startStudy(router, plan, 'replace')} /> : null}
    </GuidePage>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.sm },
});
