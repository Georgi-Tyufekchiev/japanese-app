import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { UNDO_MS } from '@/utils/reelsPlay';

import type { ToastData } from './Toast';

const NOTE_MS = 3000;

export type ShowToast = (text: string, undo?: () => void, tone?: ToastData['tone']) => void;

/**
 * The one toast of a song screen: a new one takes the old one's place; Undo closes it first. It is said here for
 * VoiceOver (Android has the toast's live region), so callers don't announce it too.
 */
export function useToast(): { toast: ToastData | null; showToast: ShowToast } {
  const [toast, setToast] = useState<ToastData | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastId = useRef(0);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const showToast: ShowToast = (text, undo, tone) => {
    if (timer.current) clearTimeout(timer.current);
    lastId.current += 1;
    if (Platform.OS === 'ios') void AccessibilityInfo.announceForAccessibility(text);
    const id = lastId.current;
    const close = () => setToast((t) => (t && t.id === id ? null : t));
    setToast({
      id,
      text,
      undo: undo
        ? () => {
            close();
            undo();
          }
        : undefined,
      tone,
    });
    timer.current = setTimeout(close, undo ? UNDO_MS : NOTE_MS);
  };
  return { toast, showToast };
}
