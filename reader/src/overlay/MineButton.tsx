import { isMined, mineId, mineCue, undoMine } from './mine';
import { useOverlay } from './store';

/**
 * ＋ that mines a line (a saved line with no word), ✓ once it is saved, and "Undo" beside it for a moment after
 * saving: on the line over the video, in the transcript and in the lyrics (each places it with `where`). Undo sits
 * on the line itself, so it shows wherever the line was saved from (Apple Music has no line over the video). A saved
 * line's sound plays in Study only: the video is right here.
 */
export function MineButton({ cueIndex, where }: { cueIndex: number; where: 'line' | 'panel' | 'lyrics' }) {
  const mined = useOverlay((s) => isMined(s.mined, cueIndex));
  const justMined = useOverlay((s) => s.minedNote !== null && s.minedNote.id === mineId(cueIndex));
  const stop = (event: React.MouseEvent) => event.stopPropagation();
  return (
    <span className={`mine mine-${where}${mined ? ' done' : ''}${justMined ? ' just' : ''}`} lang="en" onClick={stop}>
      <button
        className="mine-toggle"
        title={mined ? 'This line is saved' : 'Save this line on its own (X)'}
        aria-label={mined ? 'This line is saved' : 'Save this line'}
        onClick={() => void mineCue(cueIndex)}
      >
        {mined ? '✓' : '＋'}
      </button>
      {justMined && (
        <button className="mine-undo" title="Take the line back" onClick={() => void undoMine()}>
          Undo
        </button>
      )}
    </span>
  );
}
