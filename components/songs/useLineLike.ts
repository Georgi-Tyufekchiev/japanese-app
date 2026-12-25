import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';

import { isLiked, likeLine, unlikeLine } from '@/services/db/likedLines';

/** The line a heart is about; `span` is asked only when the line is kept. */
export interface LikeTarget {
  songId: number;
  text: string;
  span: () => { startMs: number; endMs: number };
}

/** The heart: the line is among the liked lines. `liked` is null while that is read, and without a line. */
export function useLineLike(target: LikeTarget | null, showToast: (text: string) => void): { liked: boolean | null; toggle: () => void } {
  const songId = target?.songId ?? null;
  const text = target?.text ?? null;
  const id = target ? `${target.songId}\n${target.text}` : '';
  const [known, setKnown] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  /** How often each line was written here: a read that began before a write is out of date. */
  const writes = useRef(new Map<string, number>());
  const busy = useRef(new Set<string>());

  useEffect(() => {
    if (songId === null || text === null) return;
    const before = writes.current.get(id) ?? 0;
    let active = true;
    void (async () => isLiked(songId, text))()
      .catch(() => false)
      .then((liked) => {
        if (active && (writes.current.get(id) ?? 0) === before) setKnown((all) => new Map(all).set(id, liked));
      });
    return () => {
      active = false;
    };
  }, [id, songId, text]);

  const liked = target ? known.get(id) : undefined;
  const write = async (line: LikeTarget, like: boolean) => {
    void (like ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.selectionAsync()).catch(() => undefined);
    try {
      if (like) await likeLine({ songId: line.songId, lineText: line.text, ...line.span() });
      else await unlikeLine(line.songId, line.text);
    } catch {
      showToast(like ? 'Could not save' : 'Could not remove');
      return;
    }
    writes.current.set(id, (writes.current.get(id) ?? 0) + 1);
    setKnown((all) => new Map(all).set(id, like));
    showToast(like ? 'Liked' : 'Taken back');
  };

  return {
    liked: liked ?? null,
    toggle: () => {
      // One write at a time for a line.
      if (!target || liked === undefined || busy.current.has(id)) return;
      busy.current.add(id);
      void write(target, !liked).finally(() => busy.current.delete(id));
    },
  };
}
