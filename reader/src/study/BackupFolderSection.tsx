import { useEffect } from 'react';

import { allowBackupFolder, chooseBackupFolder, loadBackupFolder, stopBackupFolder, useBackupFolder } from '../data/backupFolder';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'none yet');

/**
 * Data's backup folder (docs/pc-reader.md 6.2): a folder the learner chooses, where Study writes a KanjiApp backup and the
 * PC file once a day and keeps the newest week. It is the copy that survives removing the extension.
 */
export function BackupFolderSection() {
  const { state, busy } = useBackupFolder();
  useEffect(() => {
    // Start reads it too; this covers a Data page opened before the database was ready.
    if (useBackupFolder.getState().state.kind === 'loading') void loadBackupFolder();
  }, []);

  return (
    <section className="card data-action" aria-label="Backup folder">
      <h2 className="section-title">Backup folder</h2>
      <p>
        Choose a folder (on another drive, or in a synced folder) and Onigi Reader saves a KanjiApp backup and the PC file there once a day,
        keeping the newest week. That copy is still there if the extension is removed.
      </p>
      {state.kind === 'none' && (
        <div className="data-buttons">
          <button className="button outline" disabled={busy} onClick={() => void chooseBackupFolder()}>
            Choose a backup folder…
          </button>
        </div>
      )}
      {(state.kind === 'ready' || state.kind === 'allow' || state.kind === 'problem') && (
        <>
          <p>
            Folder: <strong>{state.name}</strong>. Last copy: {when(state.lastCopyAt)}.
          </p>
          {state.kind === 'allow' && (
            <p className="muted">Chrome asks again after it restarts. One click lets Onigi Reader write to the folder, and today’s copy is made.</p>
          )}
          {state.kind === 'problem' && <p className="error">{state.message}</p>}
          <div className="data-buttons">
            {state.kind === 'allow' && (
              <button className="button" disabled={busy} onClick={() => void allowBackupFolder()}>
                Allow the backup folder
              </button>
            )}
            <button className="button outline" disabled={busy} onClick={() => void chooseBackupFolder()}>
              Change…
            </button>
            <button className="button quiet" disabled={busy} onClick={() => void stopBackupFolder()}>
              Stop
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/** Today's quiet row when Chrome wants a click before the day's copy can be made. Nothing otherwise. */
export function BackupFolderNotice() {
  const { state, busy } = useBackupFolder();
  if (state.kind !== 'allow') return null;
  return (
    <p className="muted backup-notice">
      The backup folder {state.name} needs a click before today’s copy.{' '}
      <button className="button small outline" disabled={busy} onClick={() => void allowBackupFolder()}>
        Allow the backup folder
      </button>
    </p>
  );
}
