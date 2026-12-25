import * as Haptics from 'expo-haptics';
import { useRef } from 'react';

import { removeSongLine, saveSongLine } from '@/services/db/songs';

import type { LikeTarget } from './useLineLike';

/**
 * For after an explanation: keeps the line in Saved lines, with Undo, and is silent for one already there. It acts on the
 * line of the render it comes from, so an answer that arrives late still keeps the line it was asked about.
 */
export function useLineKeep(target: LikeTarget | null, showToast: (text: string, undo?: () => void) => void): () => void {
  const busy = useRef(new Set<string>());

  const takeBack = async (key: string) => {
    try {
      await removeSongLine(key);
    } catch {
      showToast('Could not remove');
      return;
    }
    showToast('Taken back');
  };

  const save = async (line: LikeTarget) => {
    try {
      const { key, created } = await saveSongLine({ songId: line.songId, lineText: line.text, ...line.span() });
      if (!created) return;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      showToast('Added to Saved lines', () => void takeBack(key));
    } catch {
      showToast('Could not save');
    }
  };

  return () => {
    if (!target) return;
    const id = `${target.songId}\n${target.text}`;
    if (busy.current.has(id)) return;
    busy.current.add(id);
    void save(target).finally(() => busy.current.delete(id));
  };
}
