import { useRef, useState } from 'react';

import { downloadText } from '../data/backupFiles';
import { pcFileName } from '../data/pcFile';
import { collectPcFile, loadPcFile } from '../data/pcFileStore';

/** Where a load leaves its line for the page that opens after it (Study reloads so every store reads what was written). */
const LOADED_KEY = 'onigi-reader:pc-file-loaded';

type Status = { kind: 'idle' } | { kind: 'loaded'; summary: string } | { kind: 'error'; message: string };

function loadedBeforeReload(): Status {
  try {
    const summary = sessionStorage.getItem(LOADED_KEY);
    sessionStorage.removeItem(LOADED_KEY);
    return summary ? { kind: 'loaded', summary } : { kind: 'idle' };
  } catch {
    return { kind: 'idle' };
  }
}

/**
 * Data's PC file (docs/pc-reader.md 6.2): what Onigi Reader keeps on this PC outside the KanjiApp data lives in the
 * extension's storage, which removing the extension deletes. This is how it is kept safe or moved to another PC. Loading
 * merges (the same file twice changes nothing). Backups and sync never carry it.
 */
export function PcFileSection() {
  const picker = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>(loadedBeforeReload);

  const download = async () => {
    try {
      downloadText(pcFileName(new Date()), await collectPcFile());
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  const load = async (file: File | undefined) => {
    if (!file) return;
    try {
      const result = await loadPcFile(await file.text());
      const summary = result.summary;
      if (!result.changed) return setStatus({ kind: 'loaded', summary });
      try {
        sessionStorage.setItem(LOADED_KEY, summary);
      } catch {
        // The line is lost with the reload; what was loaded is not.
      }
      location.reload();
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    } finally {
      if (picker.current) picker.current.value = '';
    }
  };

  return (
    <section className="card data-action" aria-label="PC file">
      <h2 className="section-title">PC file</h2>
      <p>
        Besides your KanjiApp data, Onigi Reader keeps on this PC your Stats history, the watch log, looked-up words, subtitle
        timings, recent texts and settings. It is not in a backup or on the phone, and removing the extension
        deletes it. Download the PC file to keep it safe or move it to another PC; loading one adds what it holds and never takes anything
        away.
      </p>
      <input ref={picker} type="file" accept="application/json,.json" hidden onChange={(e) => void load(e.target.files?.[0])} />
      <div className="data-buttons">
        <button className="button outline" onClick={() => void download()}>
          Download the PC file
        </button>
        <button className="button outline" onClick={() => picker.current?.click()}>
          Load a PC file…
        </button>
      </div>
      {status.kind === 'loaded' && <p>Loaded. {status.summary}</p>}
      {status.kind === 'error' && <p className="error">{status.message}</p>}
    </section>
  );
}
