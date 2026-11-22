import { useCallback, useEffect, useRef, useState } from 'react';

import type { VoiceButtonState } from '@/components/VoiceButton';
import {
  canStopListening,
  deleteRecordings,
  playRecording,
  readLoudness,
  recordSamples,
  renderSpeech,
  requestVoice,
  stopListening,
  stopPlayback,
  trimRecording,
} from '@/services/voice';
import { currentVoice, speakJapanese, stopSpeaking } from '@/utils/speech';
import { recordSecondsFor, type Loudness } from '@/utils/voiceLines';

/**
 * Say it's flow (docs/speaking.md 4.1), for one text: the model plays, the learner records (stopping on silence or
 * a tap), the take is trimmed and played back, and both loudness lines are ready to draw. The model is spoken through
 * utils/speech.ts; its line comes from the same voice rendered to a file (`renderSpeech`), which is never played.
 * Nothing is graded or logged, and every file is deleted when the hook's owner unmounts. Repeat after me (V4) can
 * drive it too: `playModel`, then `record`, then `playMine`.
 */

/** The model's rate for Slower, as the listening drill's slow replay. */
export const SAY_IT_SLOWER = 0.6;
/** At most this long waiting for the model's line before the model plays anyway (the line then stays empty). */
const RENDER_WAIT_MS = 1500;

export interface SayItLine {
  loudness: Loudness | null;
  /** Bumped each time the line should draw again (it draws as its audio plays). */
  drawn: number;
}

export interface SayItTake extends SayItLine {
  uri: string;
  durationMs: number;
}

export type SayItPhase = 'idle' | 'listening' | 'working' | 'mine';

export interface SayIt {
  phase: SayItPhase;
  /** The VoiceButton's state for this flow. */
  voice: VoiceButtonState;
  /** The model's line (the last speed played); null before the model first plays. */
  model: (SayItLine & { slower: boolean }) | null;
  /** The learner's latest take, trimmed; null before speaking or after Again. */
  mine: SayItTake | null;
  /** A short note when a take failed ("Nothing heard"); null otherwise. */
  note: string | null;
  playModel: (slower?: boolean) => Promise<void>;
  record: () => Promise<void>;
  /** Tap to stop, when the build can (else undefined: silence ends it). */
  stop: (() => void) | undefined;
  playMine: () => Promise<void>;
  /** Starts over: the take goes and the model plays again. */
  again: () => void;
  /** Stops everything for good (the sheet is closing); the files go when the owner unmounts. */
  end: () => void;
}

const wait = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

export function useSayIt(spoken: string, { autoPlay = true }: { autoPlay?: boolean } = {}): SayIt {
  const files = useRef<string[]>([]);
  const closed = useRef(false);
  // Bumped by every new action, so a model still rendering doesn't speak over a recording that started meanwhile.
  const turn = useRef(0);
  const renders = useRef(new Map<string, Promise<Loudness | null>>());
  const [phase, setPhase] = useState<SayItPhase>('idle');
  const [blocked, setBlocked] = useState(false);
  const [model, setModel] = useState<SayIt['model']>(null);
  const [mine, setMine] = useState<SayItTake | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const mineFiles = useRef<string[]>([]);

  const keep = (uri: string) => {
    if (closed.current) deleteRecordings([uri]);
    else files.current.push(uri);
  };

  const dropMine = useCallback(() => {
    deleteRecordings(mineFiles.current);
    mineFiles.current = [];
    setMine(null);
  }, []);

  /** The model's line at this speed, rendered once per text and speed. */
  const modelLine = useCallback(
    (slower: boolean): Promise<Loudness | null> => {
      const key = `${slower ? 'slower' : 'normal'}:${spoken}`;
      let line = renders.current.get(key);
      if (!line) {
        const voice = currentVoice();
        line = renderSpeech(spoken, voice.identifier, voice.rate * (slower ? SAY_IT_SLOWER : 1)).then(async (rendered) => {
          if (!rendered.ok) return null;
          keep(rendered.uri);
          return readLoudness(rendered.uri);
        });
        renders.current.set(key, line);
      }
      return line;
    },
    [spoken],
  );

  const playModel = useCallback(
    async (slower = false) => {
      const ticket = ++turn.current;
      stopPlayback();
      const loudness = await Promise.race([modelLine(slower), wait(RENDER_WAIT_MS)]);
      if (closed.current || turn.current !== ticket) return;
      setModel((last) => ({ loudness, slower, drawn: (last?.drawn ?? 0) + 1 }));
      void speakJapanese(spoken, { slower: slower ? SAY_IT_SLOWER : 1 });
    },
    [modelLine, spoken],
  );

  const playMine = useCallback(async () => {
    if (!mine) return;
    turn.current += 1;
    await stopSpeaking();
    setPhase('mine');
    setMine((take) => (take ? { ...take, drawn: take.drawn + 1 } : take));
    await playRecording(mine.uri, mine.durationMs + 2000);
    if (!closed.current) setPhase((p) => (p === 'mine' ? 'idle' : p));
  }, [mine]);

  const record = useCallback(async () => {
    turn.current += 1;
    stopPlayback();
    if (!(await requestVoice({ recognize: false }))) {
      setBlocked(true);
      return;
    }
    if (closed.current) return;
    setBlocked(false);
    setNote(null);
    setPhase('listening');
    const result = await recordSamples(recordSecondsFor(model?.loudness?.durationMs ?? null));
    if (result.ok) keep(result.uri);
    if (closed.current) return;
    if (!result.ok) {
      setNote(result.message);
      setPhase('idle');
      return;
    }
    setPhase('working');
    const trimmed = result.heardSpeech ? await trimRecording(result.uri) : null;
    if (trimmed) keep(trimmed.uri);
    if (closed.current) return;
    if (!trimmed) {
      setNote('Nothing heard');
      setPhase('idle');
      return;
    }
    const loudness = await readLoudness(trimmed.uri);
    if (closed.current) return;
    // Only the latest take is kept.
    deleteRecordings(mineFiles.current);
    mineFiles.current = [result.uri, trimmed.uri];
    const take: SayItTake = { uri: trimmed.uri, durationMs: trimmed.durationMs, loudness, drawn: 1 };
    setMine(take);
    setPhase('mine');
    // Played back at once, the line drawing as it plays.
    await playRecording(take.uri, take.durationMs + 2000);
    if (!closed.current) setPhase((p) => (p === 'mine' ? 'idle' : p));
  }, [model]);

  const again = useCallback(() => {
    setNote(null);
    dropMine();
    void playModel(false);
  }, [dropMine, playModel]);

  // A new text: a fresh start, and the model plays.
  useEffect(() => {
    setNote(null);
    setModel(null);
    dropMine();
    if (autoPlay) void playModel(false);
  }, [spoken, autoPlay, dropMine, playModel]);

  const end = useCallback(() => {
    closed.current = true;
    turn.current += 1;
    stopPlayback();
    void stopSpeaking();
    void stopListening();
  }, []);

  // Leaving: stop everything and delete every file made here.
  useEffect(() => {
    closed.current = false;
    const made = files.current;
    return () => {
      end();
      deleteRecordings(made);
    };
  }, [end]);

  const voice: VoiceButtonState = blocked ? 'blocked' : phase === 'listening' ? 'listening' : phase === 'working' ? 'working' : 'ready';
  return {
    phase,
    voice,
    model,
    mine,
    note,
    playModel,
    record,
    stop: canStopListening() ? () => void stopListening() : undefined,
    playMine,
    again,
    end,
  };
}
