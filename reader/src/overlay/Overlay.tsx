import { useOverlay, type OverlayStatus } from './store';

/**
 * The line over the video and a small badge saying what Onigi Reader found. For now the line is plain text; the
 * breakdown, furigana and the word popup come next (docs/pc-reader.md Phase 2).
 */
export function Overlay() {
  const status = useOverlay((s) => s.status);
  const line = useOverlay((s) => (s.index >= 0 ? s.cues[s.index]?.text : undefined));
  if (status.kind === 'idle') return null;
  return (
    <>
      <div className="onigi-badge" title="Onigi Reader">
        <span className="onigi-mark">鬼</span> {badgeText(status)}
      </div>
      {line && (
        <div className="onigi-line-wrap">
          <div className="onigi-line" lang="ja">
            {line}
          </div>
        </div>
      )}
    </>
  );
}

function badgeText(status: OverlayStatus): string {
  switch (status.kind) {
    case 'waiting':
      return 'Looking for Japanese subtitles…';
    case 'no-japanese':
      return status.tracks ? 'No Japanese subtitles in this video' : 'This video has no subtitles';
    case 'loaded':
      return `日本語${status.asr ? ' · auto-generated' : ''} · ${status.lines} lines`;
    case 'error':
      return status.message;
    default:
      return '';
  }
}
