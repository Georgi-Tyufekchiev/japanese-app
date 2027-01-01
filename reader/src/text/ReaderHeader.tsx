import type { ReactNode } from 'react';

import { OnigiMark } from '../ui/OnigiMark';
import './header.css';

/**
 * The head of the reader's own tabs (Text reader, Local video): the name as the way back to Study, then the page's
 * title with its "?" and, opposite, what the page can do. `compact` puts it all on one line, over a playing video.
 */
export function ReaderHeader({ title, info, compact = false, children }: { title: string; info?: ReactNode; compact?: boolean; children?: ReactNode }) {
  return (
    <header className={`rd-header${compact ? ' compact' : ''}`} lang="en">
      <a className="rd-brand" href="/study.html" title="Study">
        <OnigiMark />
        Onigi Reader
      </a>
      <div className="rd-title">
        <h1>{title}</h1>
        {info}
      </div>
      {children && <div className="rd-aside">{children}</div>}
    </header>
  );
}
