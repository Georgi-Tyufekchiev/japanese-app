import { useCallback, useEffect, useState } from 'react';

import { downloadText } from '../data/backupFiles';
import { clearUnread, readUnread, unreadCount, unreadFile } from '../overlay/unreadLines';

/**
 * Data's list of lines the breakdown could not read (docs/breakdown.md 7.6): what the learner watched or marked, as a
 * text file to drop into `.etl-cache/` for the next round of fixes. It stays on this PC (a cache, never in the PC file).
 */
export function UnreadLinesSection() {
  const [count, setCount] = useState<number | null>(null);

  const load = useCallback(async () => setCount(unreadCount(await readUnread())), []);
  useEffect(() => {
    void load();
  }, [load]);

  const download = async () => downloadText('watched-lines.txt', unreadFile(await readUnread()), 'text/plain');
  const clear = async () => {
    await clearUnread();
    await load();
  };

  return (
    <section className="data-action" aria-label="Lines the breakdown couldn't read">
      <h2 className="section-title">Lines the breakdown couldn’t read</h2>
      <p className="muted">
        Kept as you watch: lines with a piece no dictionary word covers or a split the second opinion disagrees with, and the
        lines you mark “Looks wrong”. {count === null ? '' : count === 0 ? 'None yet.' : `${count} so far.`} They stay on this PC.
      </p>
      <div className="data-buttons">
        <button className="button outline" disabled={!count} onClick={() => void download()}>
          Download
        </button>
        <button className="button quiet" disabled={!count} onClick={() => void clear()}>
          Clear
        </button>
      </div>
    </section>
  );
}
