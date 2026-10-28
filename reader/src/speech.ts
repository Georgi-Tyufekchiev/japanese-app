import { getSpeechSettings } from '@/services/db/settings';
import { DEFAULT_SPEECH_OPTIONS, type SpeechOptions } from '@/types/speech';
import { speakableReading } from '@/utils/speechText';

/**
 * Speech on the PC (docs/pc-reader.md 6.10): the browser's Japanese voices through the Web Speech API, with
 * KanjiApp's cleaning of dictionary notation. Like utils/speech.ts on the phone: the most natural voice unless one
 * is chosen, and auto-play from the same (per-device) `speech` settings.
 */

let options: SpeechOptions = DEFAULT_SPEECH_OPTIONS;
let voices: Promise<SpeechSynthesisVoice[]> | null = null;

/** How natural a voice sounds: Edge's "Natural" voices, then online voices (Chrome's Google 日本語), then local ones. */
function naturalness(voice: SpeechSynthesisVoice): number {
  if (/natural/i.test(voice.name)) return 3;
  return voice.localService ? 1 : 2;
}

/** The browser's Japanese voices, most natural first. */
export function japaneseVoices(all: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return all
    .filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('ja'))
    .sort((a, b) => naturalness(b) - naturalness(a) || a.name.localeCompare(b.name));
}

/** The voice list arrives asynchronously in Chrome: wait for it once, briefly. */
function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  voices ??= new Promise((resolve) => {
    const now = speechSynthesis.getVoices();
    if (now.length > 0) return resolve(now);
    const done = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
  });
  return voices;
}

/** This browser's Japanese voices, most natural first, for the voice picker. */
export async function listJapaneseVoices(): Promise<SpeechSynthesisVoice[]> {
  return typeof speechSynthesis === 'undefined' ? [] : japaneseVoices(await loadVoices());
}

/** Reads the speech settings (rate, pitch, chosen voice, auto-play); call again after they change. */
export async function loadSpeechSettings(): Promise<void> {
  options = await getSpeechSettings();
}

/** Speaks Japanese with the chosen or most natural voice, interrupting anything playing. `slower` scales the rate down. */
export async function speakJapanese(text: string, { slower = 1 }: { slower?: number } = {}): Promise<void> {
  const utterance = text.trim();
  if (!utterance || typeof speechSynthesis === 'undefined') return;
  const japanese = japaneseVoices(await loadVoices());
  const speech = new SpeechSynthesisUtterance(utterance);
  speech.lang = 'ja-JP';
  speech.voice = japanese.find((v) => v.voiceURI === options.voice) ?? japanese[0] ?? null;
  speech.rate = options.rate * slower;
  speech.pitch = options.pitch;
  speechSynthesis.cancel();
  speechSynthesis.speak(speech);
}

/** Speaks a reading unless auto-play is off; for card backs and prompts. */
export function speakAutomatically(text: string): void {
  if (options.autoPlay) void speakJapanese(speakableReading(text));
}
