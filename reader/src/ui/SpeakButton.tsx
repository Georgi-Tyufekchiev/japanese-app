import { speakableReading } from '@/utils/speechText';

import { speakJapanese } from '../speech';

/**
 * Says Japanese text (a reading in dictionary notation is cleaned first: は.れる). Indigo, as audio is in KanjiApp.
 * With `shown` it is a small outline button with those words beside the speaker; `label` stays its name.
 */
export function SpeakButton({ text, label = 'Hear it', large = false, shown }: { text: string; label?: string; large?: boolean; shown?: string }) {
  return (
    <button
      type="button"
      className={shown ? 'button small outline speak-shown' : `speak${large ? ' large' : ''}`}
      aria-label={label}
      title={label}
      onClick={() => void speakJapanese(speakableReading(text))}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
      {shown}
    </button>
  );
}
