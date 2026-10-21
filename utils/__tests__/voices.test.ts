import { japaneseVoices, resolveVoice, voiceLabel, voiceTier, type VoiceInfo } from '../voices';

const voice = (identifier: string, name: string, quality = 'Default', language = 'ja-JP'): VoiceInfo => ({
  identifier,
  name,
  quality,
  language,
});

const kyokoCompact = voice('com.apple.voice.compact.ja-JP.Kyoko', 'Kyoko');
const kyokoEnhanced = voice('com.apple.voice.enhanced.ja-JP.Kyoko', 'Kyoko', 'Enhanced');
const otoyaPremium = voice('com.apple.voice.premium.ja-JP.Otoya', 'Otoya');
const samantha = voice('com.apple.voice.compact.en-US.Samantha', 'Samantha', 'Default', 'en-US');

describe('voiceTier', () => {
  it('reads Premium from the identifier, which expo-speech reports as Default', () => {
    expect(voiceTier(otoyaPremium)).toBe('premium');
    expect(voiceTier(kyokoEnhanced)).toBe('enhanced');
    expect(voiceTier(kyokoCompact)).toBe('standard');
  });
});

describe('japaneseVoices', () => {
  it('keeps Japanese voices, most natural first', () => {
    expect(japaneseVoices([kyokoCompact, samantha, kyokoEnhanced, otoyaPremium])).toEqual([
      otoyaPremium,
      kyokoEnhanced,
      kyokoCompact,
    ]);
  });
});

describe('resolveVoice', () => {
  const installed = [kyokoCompact, kyokoEnhanced, samantha];
  it('uses the chosen voice while it is installed, else the best one', () => {
    expect(resolveVoice(installed, kyokoCompact.identifier)).toBe(kyokoCompact);
    expect(resolveVoice(installed, null)).toBe(kyokoEnhanced);
    expect(resolveVoice(installed, otoyaPremium.identifier)).toBe(kyokoEnhanced);
    expect(resolveVoice([samantha], null)).toBeNull();
  });
});

describe('voiceLabel', () => {
  it('names the voice and its quality', () => {
    expect(voiceLabel(otoyaPremium)).toBe('Otoya · Premium');
  });
});
