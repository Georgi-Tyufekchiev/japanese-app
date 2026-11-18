import { useRef, useState } from 'react';

import { MAX_FILE_CHARS } from '../subtitles/types';
import { useLyricsActions } from './actions';

/** A dropped or chosen file, read as text; null when it isn't one a lyrics file can be. */
export async function readLyricsFile(file: File | undefined): Promise<string | null> {
  if (!file || file.size > MAX_FILE_CHARS) return null;
  try {
    return await file.text();
  } catch {
    return null;
  }
}

/**
 * Wrong lyrics, or none: search again with the artist and title spelled as the lyrics database has them (remembered
 * for this song), or give a `.lrc` file of your own (drop it on the lyrics, or choose it here).
 */
export function Finder({ compact = false }: { compact?: boolean }) {
  const search = useLyricsActions((a) => a.search);
  const file = useLyricsActions((a) => a.file);
  const guess = useLyricsActions((a) => a.guess);
  const [artist, setArtist] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const chooser = useRef<HTMLInputElement>(null);
  if (!search && !file) return null;
  const artistValue = artist ?? guess?.artist ?? '';
  const titleValue = title ?? guess?.title ?? '';

  const run = async (job: Promise<string | null>) => {
    setBusy(true);
    setMessage(null);
    const problem = await job.catch(() => 'Something went wrong. Try again.');
    setBusy(false);
    setMessage(problem);
  };

  return (
    <form
      className={`lyrics-finder${compact ? ' compact' : ''}`}
      lang="en"
      onSubmit={(e) => {
        e.preventDefault();
        if (search && titleValue.trim()) void run(search(artistValue.trim(), titleValue.trim()));
      }}
    >
      {search && (
        <>
          <input aria-label="Artist" placeholder="Artist" value={artistValue} onChange={(e) => setArtist(e.target.value)} lang="ja" />
          <input aria-label="Song title" placeholder="Song title" value={titleValue} onChange={(e) => setTitle(e.target.value)} lang="ja" />
          <button type="submit" className="button small quiet" disabled={busy || !titleValue.trim()}>
            {busy ? 'Searching…' : 'Search'}
          </button>
        </>
      )}
      {file && (
        <>
          <button type="button" className="button small quiet" disabled={busy} onClick={() => chooser.current?.click()}>
            Use a .lrc file…
          </button>
          <input
            ref={chooser}
            type="file"
            accept=".lrc,.txt,text/plain"
            hidden
            onChange={(e) => {
              const picked = e.target.files?.[0];
              e.target.value = '';
              void run(readLyricsFile(picked).then((text) => (text === null ? 'That file could not be read.' : file(text))));
            }}
          />
        </>
      )}
      {message && <span className="panel-hint">{message}</span>}
    </form>
  );
}

/** A `.lrc` file dropped on the lyrics: handlers for the element that takes it (only while the adapter accepts files). */
export const lyricsDrop = {
  onDragOver(e: React.DragEvent) {
    if (useLyricsActions.getState().file && e.dataTransfer.types.includes('Files')) e.preventDefault();
  },
  onDrop(e: React.DragEvent) {
    const file = useLyricsActions.getState().file;
    if (!file || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    void readLyricsFile(e.dataTransfer.files[0]).then((text) => (text === null ? undefined : file(text)));
  },
};
