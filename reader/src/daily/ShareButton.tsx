import { useEffect, useRef, useState } from 'react';

/** Copies a result as text (docs/daily-games.md 2): by the button or Ctrl+Enter, while it is on screen. */
export function ShareButton({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const latest = useRef(text);
  latest.current = text;

  const copy = () =>
    navigator.clipboard.writeText(latest.current).then(
      () => setState('copied'),
      () => setState('failed'),
    );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        void copy();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="share">
      <pre className="share-text" lang="ja">
        {text}
      </pre>
      <button className="button outline" onClick={() => void copy()}>
        {state === 'copied' ? 'Copied ✓' : state === 'failed' ? 'Could not copy' : 'Copy to share'} <kbd>Ctrl</kbd> <kbd>Enter</kbd>
      </button>
    </div>
  );
}
