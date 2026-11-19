import { useEffect, useState } from 'react';

import { hasClipFor } from '../clips/clipIndex';
import { loadClipHere, playClipBytes } from '../clips/clipPlayer';

/**
 * ▶ that plays the sound of a saved line, as it was in the video (docs/pc-reader.md 4.7). Shown only for a line that has
 * a clip on this PC; beside the speaker, which says the line in a computer voice. Same indigo as audio everywhere.
 */
export function ClipButton({ lineKey }: { lineKey: string }) {
  const [has, setHas] = useState(false);
  useEffect(() => {
    let active = true;
    setHas(false);
    void hasClipFor(lineKey).then((found) => active && setHas(found));
    return () => {
      active = false;
    };
  }, [lineKey]);
  if (!has) return null;
  const play = async () => {
    const bytes = await loadClipHere(lineKey);
    if (bytes) await playClipBytes(bytes).catch(() => undefined);
  };
  return (
    <button type="button" className="speak" aria-label="Play the line as it sounded in the video" title="Play the line as it sounded in the video" onClick={() => void play()}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 5v14l11-7z" fill="currentColor" />
      </svg>
    </button>
  );
}
