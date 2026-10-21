/** A system voice as reported by expo-speech. */
export interface VoiceInfo {
  identifier: string;
  name: string;
  quality: string;
  language: string;
}

/**
 * How natural a voice sounds. iOS ships a robotic "compact" Japanese voice; Enhanced and Premium
 * voices (Kyoko, Otoya) are free downloads. expo-speech only reports Enhanced, so Premium is read
 * from the identifier (com.apple.voice.premium.ja-JP.…).
 */
export type VoiceTier = 'premium' | 'enhanced' | 'standard';

const TIER_RANK: Record<VoiceTier, number> = { premium: 3, enhanced: 2, standard: 1 };
const TIER_LABEL: Record<VoiceTier, string> = { premium: 'Premium', enhanced: 'Enhanced', standard: 'Standard' };

export function voiceTier(voice: VoiceInfo): VoiceTier {
  const id = voice.identifier.toLowerCase();
  if (id.includes('premium')) return 'premium';
  if (voice.quality === 'Enhanced' || id.includes('enhanced')) return 'enhanced';
  return 'standard';
}

/** Installed Japanese voices, most natural first (then by name). */
export function japaneseVoices(voices: readonly VoiceInfo[]): VoiceInfo[] {
  return voices
    .filter((v) => v.language.toLowerCase().startsWith('ja'))
    .sort((a, b) => TIER_RANK[voiceTier(b)] - TIER_RANK[voiceTier(a)] || a.name.localeCompare(b.name));
}

/**
 * The voice to speak with: the chosen one if it is still installed, else the most natural Japanese
 * voice, else null (let iOS pick by language).
 */
export function resolveVoice(voices: readonly VoiceInfo[], chosen: string | null): VoiceInfo | null {
  const japanese = japaneseVoices(voices);
  return japanese.find((v) => v.identifier === chosen) ?? japanese[0] ?? null;
}

/** "Kyoko · Enhanced". */
export function voiceLabel(voice: VoiceInfo): string {
  return `${voice.name} · ${TIER_LABEL[voiceTier(voice)]}`;
}
