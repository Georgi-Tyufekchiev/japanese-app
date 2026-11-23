import { useCallback, useEffect, useRef, useState } from 'react';

import type { VoiceButtonState } from '@/components/VoiceButton';
import { getRepeatLine } from '@/services/db/speak';
import {
  canStopListening,
  deleteRecordings,
  playRecording,
  recordSamples,
  requestVoice,
  stopListening,
  stopPlayback,
  trimRecording,
} from '@/services/voice';
import {
  afterTake,
  firstPart,
  keepTake,
  nextCursor,
  skipCursor,
  takeKey,
  wordText,
  type RepeatCursor,
  type RepeatItem,
  type RepeatLine,
  type RepeatTake,
} from '@/utils/repeatAfterMe';
import { speakJapaneseUntilDone, stopSpeaking } from '@/utils/speech';
import { recordSecondsFor } from '@/utils/voiceLines';

/**
 * Repeat after me's flow (docs/speaking.md 4.1), hands-free: for each prompt the model speaks (utils/speech.ts, waited
 * for), the microphone listens until a pause (or a tap), the take is trimmed and played back, and the next prompt
 * follows. A word's prompt is the word, then its example line; a saved line is one prompt. Pause stops at the prompt
 * showing (Resume plays it again), Skip goes to the next item, two prompts in a row with nothing heard pause it. The
 * latest take of each prompt is kept for the end; every file is deleted when the screen goes. Nothing is graded or logged.
 */

export type RepeatPhase = 'model' | 'listening' | 'working' | 'mine' | 'paused' | 'done';

/** Short gaps, so a take doesn't start on the model's tail and the next prompt doesn't crowd the playback. */
const AFTER_MODEL_MS = 250;
const AFTER_TAKE_MS = 600;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface RepeatAfterMe {
  phase: RepeatPhase;
  cursor: RepeatCursor;
  /** The line of the item showing (its example, or the saved line itself); undefined while loading, null when none. */
  line: RepeatLine | null | undefined;
  takes: RepeatTake[];
  /** A short note when a take failed ("Nothing heard"); null otherwise. */
  note: string | null;
  voice: VoiceButtonState;
  /** The mic: record this prompt now (the model is cut short), then carry on hands-free. */
  record: () => void;
  /** Tap to stop while listening, when the build can (else silence ends it). */
  stop: (() => void) | undefined;
  pause: () => void;
  resume: () => void;
  skip: () => void;
  /** To the end: the takes to replay. */
  finish: () => void;
  playTake: (take: RepeatTake) => void;
  /** Which take is playing at the end; null when none. */
  playing: string | null;
}

export function useRepeatAfterMe(items: readonly RepeatItem[] | null): RepeatAfterMe {
  const [cursor, setCursor] = useState<RepeatCursor>({ index: 0, part: 'word' });
  const [phase, setPhase] = useState<RepeatPhase>('model');
  const [takes, setTakes] = useState<RepeatTake[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const [lines, setLines] = useState<Map<number, RepeatLine | null>>(new Map());
  // Every action bumps the turn; a run that finds a newer turn stops where it is.
  const turn = useRef(0);
  const closed = useRef(false);
  const files = useRef<string[]>([]);
  const quiet = useRef(0);
  const loading = useRef(new Map<number, Promise<RepeatLine | null>>());
  const cursorRef = useRef(cursor);
  const moveTo = (to: RepeatCursor) => {
    cursorRef.current = to;
    setCursor(to);
  };

  const keepFile = (uri: string) => {
    if (closed.current) deleteRecordings([uri]);
    else files.current.push(uri);
  };

  /** An item's line, loaded once (and the next item's ahead of time). */
  const lineOf = useCallback(
    (index: number): Promise<RepeatLine | null> => {
      const item = items?.[index];
      if (!item) return Promise.resolve(null);
      let found = loading.current.get(index);
      if (!found) {
        found = getRepeatLine(item).catch(() => null);
        loading.current.set(index, found);
        void found.then((line) => {
          if (!closed.current) setLines((map) => new Map(map).set(index, line));
        });
      }
      return found;
    },
    [items],
  );

  const silence = useCallback(() => {
    stopPlayback();
    void stopSpeaking();
    void stopListening();
  }, []);

  /** Goes through the set from `start`, hands-free, until the end, a pause or a newer action. */
  const run = useCallback(
    async (start: RepeatCursor, { skipModel = false }: { skipModel?: boolean } = {}) => {
      if (!items || items.length === 0) return;
      const ticket = ++turn.current;
      const live = () => !closed.current && turn.current === ticket;
      let at: RepeatCursor | null = start;
      let cutModel = skipModel;
      while (at) {
        const here: RepeatCursor = at;
        moveTo(here);
        setNote(null);
        const item = items[here.index];
        void lineOf(here.index + 1);
        const line = await lineOf(here.index);
        if (!live()) return;
        const spoken = here.part === 'word' && item.kind === 'word' ? item.spoken : line?.text;
        if (!spoken) {
          // A saved line that can't be read, or a word whose line went: on to the next.
          at = nextCursor(items, here, false);
          continue;
        }
        let modelMs: number | null = null;
        if (!cutModel) {
          setPhase('model');
          modelMs = await speakJapaneseUntilDone(spoken);
          if (!live()) return;
          await wait(AFTER_MODEL_MS);
          if (!live()) return;
        }
        cutModel = false;
        await stopSpeaking();
        if (!(await requestVoice({ recognize: false }))) {
          setBlocked(true);
          setPhase('paused');
          return;
        }
        if (!live()) return;
        setBlocked(false);
        setPhase('listening');
        const result = await recordSamples(recordSecondsFor(modelMs));
        if (result.ok) keepFile(result.uri);
        if (!live()) return;
        if (!result.ok) {
          setNote(result.message);
          setPhase('paused');
          return;
        }
        setPhase('working');
        const trimmed = result.heardSpeech ? await trimRecording(result.uri) : null;
        if (trimmed) keepFile(trimmed.uri);
        if (!live()) return;
        const after = afterTake(quiet.current, trimmed !== null);
        quiet.current = after.quiet;
        if (trimmed) {
          const take: RepeatTake = {
            key: takeKey(items, here),
            index: here.index,
            part: here.part,
            text: here.part === 'word' && item.kind === 'word' ? wordText(item) : spoken,
            uri: trimmed.uri,
            durationMs: trimmed.durationMs,
          };
          setTakes((all) => keepTake(all, take).takes);
          setPhase('mine');
          await playRecording(take.uri, take.durationMs + 2000);
          if (!live()) return;
        } else {
          setNote('Nothing heard');
        }
        if (after.pause) {
          setPhase('paused');
          return;
        }
        await wait(AFTER_TAKE_MS);
        if (!live()) return;
        at = nextCursor(items, here, here.part === 'word' && line !== null);
      }
      setPhase('done');
    },
    [items, lineOf],
  );

  // Leaving: silence, and every file made here goes.
  useEffect(() => {
    closed.current = false;
    const made = files.current;
    return () => {
      closed.current = true;
      turn.current += 1;
      stopPlayback();
      void stopSpeaking();
      void stopListening();
      deleteRecordings(made);
    };
  }, []);

  // A set arrives: start at its first item.
  useEffect(() => {
    if (!items) return;
    if (items.length === 0) {
      setPhase('done');
      return;
    }
    void run({ index: 0, part: firstPart(items[0]) });
  }, [items, run]);

  const pause = useCallback(() => {
    turn.current += 1;
    silence();
    setPhase('paused');
  }, [silence]);

  const resume = useCallback(() => {
    quiet.current = 0;
    void run(cursorRef.current);
  }, [run]);

  const record = useCallback(() => {
    quiet.current = 0;
    turn.current += 1;
    stopPlayback();
    void run(cursorRef.current, { skipModel: true });
  }, [run]);

  const skip = useCallback(() => {
    if (!items) return;
    turn.current += 1;
    silence();
    const next = skipCursor(items, cursorRef.current);
    if (next) void run(next);
    else setPhase('done');
  }, [items, run, silence]);

  const finish = useCallback(() => {
    turn.current += 1;
    silence();
    setPhase('done');
  }, [silence]);

  const playTake = useCallback((take: RepeatTake) => {
    void stopSpeaking();
    setPlaying(take.key);
    void playRecording(take.uri, take.durationMs + 2000).then(() => {
      if (!closed.current) setPlaying((key) => (key === take.key ? null : key));
    });
  }, []);

  const voice: VoiceButtonState = blocked ? 'blocked' : phase === 'listening' ? 'listening' : phase === 'working' ? 'working' : 'ready';
  return {
    phase,
    cursor,
    line: lines.has(cursor.index) ? lines.get(cursor.index) : undefined,
    takes,
    note,
    voice,
    record,
    stop: canStopListening() ? () => void stopListening() : undefined,
    pause,
    resume,
    skip,
    finish,
    playTake,
    playing,
  };
}
