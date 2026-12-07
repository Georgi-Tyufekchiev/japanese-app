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

/** Bumped by every speak, so parts still waiting their turn (speakJapaneseParts) are dropped. */
let turn = 0;

/** Pause between parts, ms: at the learner's speed, and on a slower replay. */
const PART_GAP = 300;
const SLOW_PART_GAP = 700;

/** Speaks Japanese with the chosen or most natural voice, interrupting anything playing. `slower` scales the rate down. */
export async function speakJapanese(text: string, { slower = 1 }: { slower?: number } = {}): Promise<void> {
  await speakJapaneseParts([text], { slower });
}

/**
 * Speaks parts one after another, each its own utterance, a short pause apart (longer when `slower` is under 1):
 * for number listening, where one long kana string runs together (utils/numberListening.ts `spokenChunks`).
 */
export async function speakJapaneseParts(parts: readonly string[], { slower = 1 }: { slower?: number } = {}): Promise<void> {
  const utterances = parts.map((part) => part.trim()).filter((part) => part !== '');
  const mine = (turn += 1);
  if (utterances.length === 0 || typeof speechSynthesis === 'undefined') return;
  const japanese = japaneseVoices(await loadVoices());
  if (mine !== turn) return;
  const gap = slower < 1 ? SLOW_PART_GAP : PART_GAP;
  const say = (i: number) => {
    if (mine !== turn) return;
    const speech = new SpeechSynthesisUtterance(utterances[i]);
    speech.lang = 'ja-JP';
    speech.voice = japanese.find((v) => v.voiceURI === options.voice) ?? japanese[0] ?? null;
    speech.rate = options.rate * slower;
    speech.pitch = options.pitch;
    if (i + 1 < utterances.length) speech.onend = () => setTimeout(() => say(i + 1), gap);
    speechSynthesis.speak(speech);
  };
  speechSynthesis.cancel();
  say(0);
}

/** Stops the voice and any parts still waiting. */
export function stopSpeaking(): void {
  turn += 1;
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

/** Speaks a reading unless auto-play is off; for card backs and prompts. */
export function speakAutomatically(text: string): void {
  if (options.autoPlay) void speakJapanese(speakableReading(text));
}
