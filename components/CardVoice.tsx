import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';

import { VoiceButton, type VoiceButtonState } from '@/components/VoiceButton';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { matchHeardWord } from '@/services/db/voiceMatch';
import { canStopListening, recognizeSpeech, requestVoice, stopListening, type RecognitionEngine } from '@/services/voice';
import { CARD_LISTEN_SECONDS, heardAnything, heardLine } from '@/utils/cardVoice';
import type { VoiceTarget } from '@/utils/voiceMatch';

/**
 * The 44 pt microphone under a card's question (docs/speaking.md 2). The learner says the answer; what was heard
 * goes to `onHeard` as the back's first line ("Heard: 食べます · same word") and the card turns. Nothing is graded or
 * logged. Hidden when the microphone or recognition is refused; leaving the card (Show, a rating) stops listening and
 * drops a late answer.
 */
export function CardVoice({
  target,
  engine,
  onHeard,
}: {
  target: VoiceTarget;
  engine: RecognitionEngine;
  onHeard: (line: string) => void;
}) {
  const { colors } = useTheme();
  const [state, setState] = useState<VoiceButtonState>('ready');
  const [note, setNote] = useState<string | null>(null);
  const mounted = useRef(true);
  const listening = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (listening.current) void stopListening();
    };
  }, []);

  const listen = async () => {
    if (!(await requestVoice({ recognize: true }))) {
      if (mounted.current) setState('blocked');
      return;
    }
    if (!mounted.current) return;
    setNote(null);
    setState('listening');
    listening.current = true;
    const heard = await recognizeSpeech(CARD_LISTEN_SECONDS, engine);
    listening.current = false;
    if (!mounted.current) return;
    if (!heard.ok || !heardAnything(heard.transcript)) {
      setState('ready');
      setNote(heard.ok ? 'Nothing heard' : heard.message);
      return;
    }
    setState('working');
    const match = await matchHeardWord(target, heard).catch(() => ({ matched: false }) as const);
    if (!mounted.current) return;
    const line = heardLine(heard.transcript, match);
    AccessibilityInfo.announceForAccessibility(line);
    onHeard(line);
  };

  if (state === 'blocked') return null;
  return (
    <View style={styles.column}>
      <VoiceButton
        size="card"
        state={state}
        onStart={() => void listen()}
        onStop={
          canStopListening()
            ? () => {
                setState('working');
                void stopListening();
              }
            : undefined
        }
        result={note}
      />
      {/* One line kept for the note, so the card doesn't move when it appears. */}
      <Text style={[styles.note, { color: colors.textSecondary }]} importantForAccessibility="no" accessibilityElementsHidden>
        {note ?? ' '}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  column: {
    // The card reads from one left edge.
    alignItems: 'flex-start',
    gap: Spacing.xs,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
});
