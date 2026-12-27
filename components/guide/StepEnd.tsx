import { Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionBar } from '@/components/ActionBar';
import { ModalHeader } from '@/components/drills/drillPieces';
import { FilledButton } from '@/components/FilledButton';
import type { useGuideStep } from '@/components/guide/thread';
import { LoadingView } from '@/components/StateView';
import { ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { STEP_NAMES, type GuideDay, type GuideStep } from '@/utils/guide';

/** The slim end of a step: what was done, and straight on. */
export function StepEnd({
  step,
  after,
  detail,
  position,
  total,
  onNext,
  onClose,
}: {
  step: GuideStep;
  after: GuideStep | null;
  detail: string;
  position: number;
  total: number;
  onNext: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ModalHeader title={`Step ${position} of ${total}`} onClose={onClose} />
      <View style={styles.body}>
        <Text style={[TextStyles.title, { color: colors.text }]} accessibilityRole="header">
          {STEP_NAMES[step]}
        </Text>
        <Text style={[TextStyles.body, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
      <ActionBar>
        <FilledButton label={after ? `Next: ${STEP_NAMES[after]}` : 'Finish'} onPress={onNext} chevron />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  body: { ...ReadingColumn, flex: 1, justifyContent: 'center', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.md },
});

/**
 * A card or question screen's last page inside the session: marks the step done, then the slim end, or straight on
 * when nothing was done in it (nothing to ask).
 */
export function GuideStepDone({ guide, step, detail }: { guide: ReturnType<typeof useGuideStep>; step: GuideStep; detail: (day: GuideDay) => string | null }) {
  const { mark, go, position, total, after, close } = guide;
  const [done, setDone] = useState<GuideDay | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void mark().then((day) => {
      if (!day || detail(day) === null) go(day);
      else setDone(day);
    });
  }, [mark, go, detail]);
  if (!done) return <LoadingView />;
  return <StepEnd step={step} after={after} detail={detail(done) ?? ''} position={position} total={total} onNext={() => go(done)} onClose={close} />;
}
