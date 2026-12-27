import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { DoneStep } from '@/components/guide/DoneStep';
import { RealStep } from '@/components/guide/RealStep';
import { SayStep } from '@/components/guide/SayStep';
import { holdSync } from '@/services/sync';

/** The guided session's own steps (docs/guided-session.md): `?step=say`, `real` or `done`. */
export default function GuideScreen() {
  const { step } = useLocalSearchParams<{ step?: string }>();
  // A sync from the other device waits until the step ends.
  useEffect(() => holdSync(), []);
  if (step === 'say') return <SayStep />;
  if (step === 'real') return <RealStep />;
  return <DoneStep />;
}
