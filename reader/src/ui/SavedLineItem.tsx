import { isAiTranslation, savedLineSource, savedLineUrl, type SavedLine } from '@/utils/savedLines';

import { SpeakButton } from './SpeakButton';

/**
 * A line saved from a video (docs/pc-reader.md 5.2), as in KanjiApp: the line, the video's English, where it is from
 * (a link to the video at that second), its sound, and delete. `word` shows the word it was saved for.
 */
export function SavedLineItem({
  line,
  word,
  onOpenWord,
  onDelete,
}: {
  line: SavedLine;
  word?: string | null;
  onOpenWord?: () => void;
  onDelete?: () => void;
}) {
  const url = savedLineUrl(line);
  return (
    <div className="card-sentence saved-line">
      <div>
        {word && (
          <button className="saved-line-word" lang="ja" onClick={onOpenWord}>
            {word}
          </button>
        )}
        <p lang="ja">{line.text}</p>
        {line.translation && (
          <p className="muted" title={isAiTranslation(line.translationBy) ? 'Translated by the AI on this PC; it may be wrong' : undefined}>
            {isAiTranslation(line.translationBy) && <span className="ai-mark">✦ </span>}
            {line.translation}
          </p>
        )}
        <p className="muted saved-line-source">
          {url ? (
            <a href={url} target="_blank" rel="noreferrer noopener">
              ▶ {savedLineSource(line)}
            </a>
          ) : (
            savedLineSource(line)
          )}
        </p>
      </div>
      <span className="saved-line-actions">
        <SpeakButton text={line.text} label="Read the line aloud" />
        {onDelete && (
          <button className="saved-line-delete" title="Delete this saved line" aria-label="Delete this saved line" onClick={onDelete}>
            ×
          </button>
        )}
      </span>
    </div>
  );
}
