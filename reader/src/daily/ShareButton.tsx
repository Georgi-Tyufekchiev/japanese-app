import { useState } from 'react';

/** Copies a result as text (docs/daily-games.md 2): by its button. */
export function ShareButton({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setState('copied'),
      () => setState('failed'),
    );

  return (
    <div className="share">
      <pre className="share-text" lang="ja">
        {text}
      </pre>
      <button className="button outline" onClick={() => void copy()}>
        {state === 'copied' ? 'Copied ✓' : state === 'failed' ? 'Could not copy' : 'Copy to share'}
      </button>
    </div>
  );
}
