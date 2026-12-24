import { useState } from 'react';
import { Switch, View } from 'react-native';

import { AudioButton } from '@/components/AudioButton';
import { BilingualRow } from '@/components/BilingualRow';
import { ListRow } from '@/components/ListRow';
import { OptionSheet } from '@/components/OptionSheet';
import { Section } from '@/components/Section';
import { SettingRow } from '@/components/SettingRow';
import { Stepper } from '@/components/Stepper';
import { useTheme } from '@/hooks/useTheme';
import { voiceAvailability } from '@/services/voice';
import { SPEECH_PITCH_RANGE, SPEECH_RATE_RANGE, type SpeechOptions } from '@/types/speech';
import { resolveVoice, voiceLabel, type VoiceInfo } from '@/utils/voices';

// The sentence's last word is one piece (an empty reading), so a narrow screen breaks before it, never inside it.
const TEST_SENTENCE = [
  { text: '日本語', reading: 'にほんご' },
  { text: 'を' },
  { text: '勉強', reading: 'べんきょう' },
  { text: 'しています', reading: '' },
];

interface SpeechSectionProps {
  /** null while loading. */
  speech: SpeechOptions | null;
  /** The installed Japanese voices, the most natural first. */
  voices: VoiceInfo[];
  onChange: (changes: Partial<SpeechOptions>) => void;
}

/** Settings → Speech: auto-play, speed, pitch and the voice, with a sentence to hear it by right under the voice. */
export function SpeechSection({ speech, voices, onChange }: SpeechSectionProps) {
  const { colors } = useTheme();
  const [pickingVoice, setPickingVoice] = useState(false);
  const voice =
    voices.length === 0
      ? 'System default'
      : `${speech?.voice ? '' : 'Auto: '}${voiceLabel(resolveVoice(voices, speech?.voice ?? null) ?? voices[0])}`;

  return (
    <Section title="Speech">
      <View>
        <SettingRow divider name="Auto-play in reviews" note="Readings in writing, answers in flashcards">
          <Switch
            value={speech?.autoPlay ?? true}
            onValueChange={(autoPlay) => onChange({ autoPlay })}
            disabled={!speech}
            accessibilityLabel="Auto-play in reviews"
            trackColor={{ true: colors.indigo }}
          />
        </SettingRow>
        {/* Only where this build recognises speech (docs/speaking.md). */}
        {voiceAvailability().recognize ? (
          <SettingRow divider name="Answer cards aloud" note="A mic on reading and English → Japanese cards">
            <Switch
              value={speech?.answerAloud ?? true}
              onValueChange={(answerAloud) => onChange({ answerAloud })}
              disabled={!speech}
              accessibilityLabel="Answer cards aloud"
              trackColor={{ true: colors.indigo }}
            />
          </SettingRow>
        ) : null}
        <SettingRow divider name="Speed">
          <Stepper
            value={speech?.rate ?? null}
            min={SPEECH_RATE_RANGE[0]}
            max={SPEECH_RATE_RANGE[1]}
            step={0.1}
            format={(v) => `${v.toFixed(1)}×`}
            onChange={(rate) => onChange({ rate })}
            label="speech speed"
          />
        </SettingRow>
        <SettingRow divider name="Pitch">
          <Stepper
            value={speech?.pitch ?? null}
            min={SPEECH_PITCH_RANGE[0]}
            max={SPEECH_PITCH_RANGE[1]}
            step={0.1}
            format={(v) => `${v.toFixed(1)}×`}
            onChange={(pitch) => onChange({ pitch })}
            label="speech pitch"
          />
        </SettingRow>
        <ListRow
          title="Voice"
          detail={voice}
          onPress={speech && voices.length > 0 ? () => setPickingVoice(true) : undefined}
        />
        <BilingualRow
          japanese={TEST_SENTENCE}
          english="Voice test"
          accessory={<AudioButton text="日本語を勉強しています" label="Test voice" box={44} />}
        />
        {voices.every((v) => !/premium|enhanced/i.test(v.identifier) && v.quality !== 'Enhanced') ? (
          <SettingRow
            divider
            name="Basic voice only"
            info="For a natural voice, download Kyoko or Otoya (Enhanced or Premium, free) in iOS Settings → Accessibility → Spoken Content → Voices → Japanese. Then restart the app."
          />
        ) : null}
      </View>

      <OptionSheet
        visible={pickingVoice}
        title="Japanese voice"
        options={[
          { value: 'auto', label: `Automatic (most natural: ${voices[0] ? voiceLabel(voices[0]) : 'none'})` },
          ...voices.map((v) => ({ value: v.identifier, label: voiceLabel(v) })),
        ]}
        selected={speech?.voice ?? 'auto'}
        onSelect={(value) => {
          onChange({ voice: value === 'auto' ? null : value });
        }}
        onClose={() => setPickingVoice(false)}
      />
    </Section>
  );
}
