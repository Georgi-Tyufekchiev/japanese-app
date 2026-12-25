import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';

import { getSongLineKey, removeSongLine, saveSongLine } from '@/services/db/songs';

/** The line a heart is about; `span` is asked only when the line is saved. */
export interface LikeTarget {
  songId: number;
  text: string;
  span: () => { startMs: number; endMs: number };
}

/**
 * Like = the line is in Saved lines (there is no second store). `liked` is null while that is read, and without a line.
 * `keep` is for after an explanation: it saves a line not saved yet, with Undo, and is silent otherwise. Both act on the
 * line of the render they come from, so an answer that arrives late still keeps the line it was asked about.
 */
export function useLineLike(target: LikeTarget | null, showToast: (text: string, undo?: () => void) => void): { liked: boolean | null; toggle: () => void; keep: () => void } {
  const songId = target?.songId ?? null;
  const text = target?.text ?? null;
  const id = target ? `${target.songId}\n${target.text}` : '';
  /** By line: the saved line's key, or null when it is not saved. */
  const [known, setKnown] = useState<ReadonlyMap<string, string | null>>(() => new Map());
  /** How often each line was written here: a read that began before a write is out of date. */
  const writes = useRef(new Map<string, number>());
  const busy = useRef(new Set<string>());

  const put = (of: string, key: string | null) => {
    writes.current.set(of, (writes.current.get(of) ?? 0) + 1);
    setKnown((all) => new Map(all).set(of, key));
  };

  useEffect(() => {
    if (songId === null || text === null) return;
    const before = writes.current.get(id) ?? 0;
    let active = true;
    void (async () => getSongLineKey(songId, text))()
      .catch(() => null)
      .then((key) => {
        if (active && (writes.current.get(id) ?? 0) === before) setKnown((all) => new Map(all).set(id, key));
      });
    return () => {
      active = false;
    };
  }, [id, songId, text]);

  const takeBack = async (of: string, key: string) => {
    try {
      await removeSongLine(key);
    } catch {
      showToast('Could not remove');
      return;
    }
    put(of, null);
    showToast('Taken back');
  };

  const save = async (line: LikeTarget) => {
    try {
      const { startMs, endMs } = line.span();
      const { key, created } = await saveSongLine({ songId: line.songId, lineText: line.text, startMs, endMs });
      put(id, key);
      if (!created) return;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      showToast('Added to Saved lines', () => void takeBack(id, key));
    } catch {
      showToast('Could not save');
    }
  };

  /** One write at a time for a line. */
  const once = async (work: () => Promise<void>) => {
    if (busy.current.has(id)) return;
    busy.current.add(id);
    try {
      await work();
    } finally {
      busy.current.delete(id);
    }
  };

  const saved = target ? known.get(id) : undefined;
  return {
    liked: saved === undefined ? null : saved !== null,
    toggle: () => {
      if (!target || saved === undefined) return;
      void once(async () => {
        if (saved === null) return save(target);
        void Haptics.selectionAsync().catch(() => undefined);
        await takeBack(id, saved);
      });
    },
    keep: () => {
      if (target) void once(() => save(target));
    },
  };
}
