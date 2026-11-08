import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

/**
 * Draws a component of the overlay (the line, the transcript, the 鬼 button) into a shadow root on `host`, with its own
 * CSS as text: the same CSS the content scripts give it on the sites, so it looks the same here. Returns what takes it
 * down again.
 */
export function mountShadow(host: HTMLElement, css: string, render: () => ReactNode, className?: string): () => void {
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css;
  const container = document.createElement('div');
  if (className) container.className = className;
  shadow.append(style, container);
  const root = createRoot(container);
  root.render(render());
  return () => {
    root.unmount();
    shadow.replaceChildren();
  };
}
