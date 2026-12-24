import { create } from 'zustand';

/** How long a message stays before it goes by itself. */
export const TOAST_MS = 4000;

interface ToastState {
  toast: { id: number; text: string } | null;
}

/** The phone's one short message (drawn by `PhoneToast`): a new one takes the old one's place. */
export const useToastStore = create<ToastState>(() => ({ toast: null }));

let lastId = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Says that something routine was done, without stopping the learner. Errors and questions stay alerts. */
export function showToast(text: string): void {
  if (timer) clearTimeout(timer);
  lastId += 1;
  useToastStore.setState({ toast: { id: lastId, text } });
  timer = setTimeout(() => useToastStore.setState({ toast: null }), TOAST_MS);
}
