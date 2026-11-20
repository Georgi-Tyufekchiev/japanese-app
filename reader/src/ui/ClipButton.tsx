import { useEffect, useState } from 'react';

import { hasClipFor } from '../clips/clipIndex';
import { loadClipHere, playClipBytes } from '../clips/clipPlayer';
import { clipSpeedLabel, nextClipSpeed } from '../clips/speed';
import { saveClipSpeed, useClipSpeed } from '../clips/speedStore';

/**
 * ▶ that plays the sound of a saved line, as it was in the video (docs/pc-reader.md 4.7), at the speed chosen for this
 * PC (the voice keeps its pitch). Shown only for a line that has a clip on this PC; beside the speaker, which says the
 * line in a computer voice. Same indigo as audio everywhere. `withSpeed` adds the speed beside it (1× → 0.75× → 0.5×).
 */
export function ClipButton({ lineKey, withSpeed = false }: { lineKey: string; withSpeed?: boolean }) {
  const [has, setHas] = useState(false);
  const speed = useClipSpeed();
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
    if (bytes) await playClipBytes(bytes, speed).catch(() => undefined);
  };
  const title = `Play the line as it sounded in the video${speed === 1 ? '' : `, at ${clipSpeedLabel(speed)}`}`;
  return (
    <>
      <button type="button" className="speak" aria-label={title} title={title} onClick={() => void play()}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 5v14l11-7z" fill="currentColor" />
        </svg>
      </button>
      {withSpeed && (
        <button
          type="button"
          className="button small quiet clip-speed"
          title="Speed of the video's sound (the voice keeps its pitch)"
          aria-label={`Clip speed ${clipSpeedLabel(speed)}; change`}
          onClick={() => saveClipSpeed(nextClipSpeed(speed))}
        >
          {clipSpeedLabel(speed)}
        </button>
      )}
    </>
  );
}
