import { useEffect } from 'react';

import { InfoButton } from '../ui/InfoButton';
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
    <section className="data-action" aria-label="Backup folder">
      <div className="settings-heading">
        <h2 className="section-title">Backup folder</h2>
        <InfoButton label="Backup folder">
          Pick a folder on another drive or a synced folder. The copies are still there if the extension is removed.
        </InfoButton>
      </div>
      <p className="muted">Saves a KanjiApp backup and the PC file here once a day, keeping the newest week.</p>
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
            <p className="muted">Chrome asks again after a restart.</p>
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
      Backup folder {state.name} needs a click before today’s copy.{' '}
      <button className="button small outline" disabled={busy} onClick={() => void allowBackupFolder()}>
        Allow the backup folder
      </button>
    </p>
  );
}
