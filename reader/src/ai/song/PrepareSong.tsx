import { useEffect, useRef, useState } from 'react';

import { downloadText } from '../../data/download';
import { useLyricsActions } from '../../lyrics/actions';
import type { SongInfo } from '../../lyrics/store';
import { useOverlay } from '../../overlay/store';
import { AI_MODELS } from '../translate';
import { exportPrepared, freeSongSpace, leavePreparation, refreshPreparation, removePrepared, startPreparation, stopPreparation, usePrepared } from './client';
import { songFileName } from './fileName';
import type { SongPrepStatus } from './messages';
import type { SongPreparation } from './usePrepared';

/**
 * "✦ Prepare song" in the lyrics panel (docs/batch-c-song-translation.md C4): the lines without English, translated on
 * this PC and kept. Only the buttons that apply are there, and only a click on one starts anything.
 */

const REASONS: Record<string, string> = {
  unreachable: 'Ollama isn’t running on this PC.',
  timeout: 'Ollama took too long',
  refused: 'The AI isn’t set up yet (Settings).',
  'no-model': 'The AI’s model isn’t installed yet (Settings).',
  'no-profile': 'Ollama can’t say which model this is',
  'storage-full': 'This PC’s storage is full',
  storage: 'Couldn’t keep the result',
  source: 'The lyrics changed',
  profile: 'The model changed',
  'no-english': 'The AI gave no usable English',
  failed: 'Ollama couldn’t answer',
  busy: 'Another song is being prepared',
};

const lineCount = (n: number) => `${n} ${n === 1 ? 'line' : 'lines'}`;
const modelName = (id: string) => AI_MODELS.find((m) => m.id === id)?.label.replace(/ \(.*\)$/, '') ?? id;

function stateText(s: SongPrepStatus): string {
  switch (s.state) {
    case 'running':
      return `${s.done + s.failed + s.unresolved} / ${s.missing}`;
    case 'ready':
      return 'Ready';
    case 'partial':
      return `${s.done} of ${s.missing}`;
    case 'interrupted':
    case 'cancelled':
      return 'Stopped';
    case 'failed':
      return 'Not finished';
    case 'stale':
      return 'Changed';
    case 'off':
      return 'AI off';
    default:
      return '';
  }
}

/** Whether something of this song is kept, to be removed. */
const isStored = (s: SongPrepStatus) =>
  s.rows.length + s.done + s.failed + s.unresolved > 0 || ['ready', 'partial', 'interrupted', 'cancelled', 'stale'].includes(s.state);

/** Why this song can't be prepared: only an LRCLIB record says which song it is. */
function Unsupported({ source }: { source: SongInfo['source'] }) {
  const identify = useLyricsActions((a) => a.identify);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (source !== 'lrclib') return <p className="panel-hint">Only LRCLIB lyrics can be prepared</p>;
  const look = async () => {
    setBusy(true);
    setMessage(null);
    setMessage(await identify!());
    setBusy(false);
  };
  return (
    <>
      <p className="panel-hint">Found before song numbers were kept</p>
      {identify && (
        <button className="button small outline" disabled={busy} onClick={() => void look()}>
          Look it up again
        </button>
      )}
      <p className="panel-hint" aria-live="polite">
        {message}
      </p>
    </>
  );
}

/** "Save for phone": one file per click. */
function useSaveForPhone(title: string) {
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // A second click can come before the button is drawn disabled.
  const busy = useRef(false);
  const save = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setNote(null);
    const text = await exportPrepared();
    if (text !== null) downloadText(songFileName(title), text);
    setNote(text === null ? 'Couldn’t make the file' : 'Saved. Open it on the phone: Songs › Translation');
    setSaving(false);
    busy.current = false;
  };
  return { note, saving, save };
}

function Body({ status: s, me, title }: { status: SongPrepStatus; me: symbol; title: string }) {
  const phone = useSaveForPhone(title);
  const running = usePrepared((p) => p.running);
  const model = usePrepared((p) => p.model);
  const englishShown = useOverlay((o) => o.englishShown);
  if (s.state === 'covered') return <p className="panel-hint">{s.covered > 0 ? 'Every line has English' : 'No lines to translate'}</p>;

  const active = s.state === 'running';
  const off = s.state === 'off';
  const canSave = !active && !off && s.rows.length > 0;
  const otherModel = s.model !== null && s.model !== model && s.rows.length > 0;
  // A run that failed after the model may only have the publishing left; with no usable English there is nothing to resume.
  const resume = s.state === 'interrupted' || s.state === 'cancelled' || (s.state === 'failed' && s.reason !== 'no-english');
  const start =
    s.state === 'none' || s.state === 'stale' || s.state === 'busy' || (s.state === 'partial' && s.done + s.failed + s.unresolved < s.missing);
  const reason = s.state === 'busy' ? REASONS.busy : s.reason ? REASONS[s.reason] : null;
  return (
    <>
      <p className="panel-hint">
        {lineCount(s.missing)} without English · {s.covered} with
      </p>
      <p className="panel-hint">{otherModel ? `Prepared with ${modelName(s.model!)}` : `${modelName(model)} · runs on this PC only`}</p>
      <div aria-live="polite">
        {active && !running && <p className="panel-hint">Being prepared in another tab</p>}
        {reason && !active && !off && <p className="panel-hint">{reason}</p>}
        {!active && !off && s.unresolved > 0 && <p className="panel-hint">{lineCount(s.unresolved)} withheld: the English looked wrong</p>}
        {!active && !off && s.failed > 0 && <p className="panel-hint">{lineCount(s.failed)} failed</p>}
        {canSave && phone.note && <p className="panel-hint">{phone.note}</p>}
      </div>
      <p className="lyrics-prepare-buttons">
        {active && running && (
          <button className="button small outline" onClick={stopPreparation}>
            Stop
          </button>
        )}
        {start && (
          <button className="button small" onClick={() => startPreparation('start', me)}>
            Start
          </button>
        )}
        {resume && (
          <button className="button small" onClick={() => startPreparation('resume', me)}>
            Resume
          </button>
        )}
        {!active && !off && s.failed > 0 && (
          <button className="button small outline" onClick={() => startPreparation('retry', me)}>
            Retry failed
          </button>
        )}
        {s.state === 'ready' && !englishShown && (
          <button className="button small outline" onClick={() => useOverlay.setState({ englishShown: true })}>
            Show English
          </button>
        )}
        {(s.state === 'ready' || s.state === 'partial') && otherModel && (
          <button className="button small quiet" onClick={() => startPreparation('start', me)}>
            Prepare again
          </button>
        )}
        {s.reason === 'storage-full' && !active && (
          <button className="button small outline" onClick={() => void freeSongSpace()}>
            Free space
          </button>
        )}
        {canSave && (
          <button className="button small outline" disabled={phone.saving} onClick={() => void phone.save()}>
            Save for phone
          </button>
        )}
        {isStored(s) && (
          <button className="button small quiet" onClick={() => void removePrepared()}>
            Remove prepared English
          </button>
        )}
      </p>
    </>
  );
}

interface Props {
  preparation: SongPreparation;
  from: SongInfo['source'];
  /** Names the saved file. */
  title: string;
}

export function PrepareSong({ preparation: { source, status }, from, title }: Props) {
  // Closing the panel that started a run stops it.
  const me = useRef(Symbol('panel'));
  // Kept here, as the entry is taken away for a moment while a looked-up song's stored state is read.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = me.current;
    return () => leavePreparation(id);
  }, []);
  // Nothing to say until the stored state is known.
  if (source && !status) return null;
  // Another tab's run doesn't report here: opening the entry asks how far it is (storage only).
  const look = (shown: boolean) => {
    setOpen(shown);
    if (status?.state === 'running' && !usePrepared.getState().running) void refreshPreparation();
  };
  return (
    <details className="panel-new lyrics-prepare" lang="en" open={open} onToggle={(e) => look(e.currentTarget.open)}>
      <summary>
        <span className="line-card-ai-mark" aria-hidden="true">
          ✦
        </span>{' '}
        Prepare song
        <span className="lyrics-prepare-state" aria-live="polite">
          {status ? stateText(status) : ''}
        </span>
      </summary>
      {status && source ? <Body key={source} status={status} me={me.current} title={title} /> : <Unsupported source={from} />}
    </details>
  );
}
