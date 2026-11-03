import { useState } from 'react';

import { breakDownTexts } from '@/services/db/breakdown';
import type { GrammarPattern } from '@/utils/grammarPatterns';
import { isAiTranslation, savedLineSource, savedLineUrl, type SavedLine } from '@/utils/savedLines';

import { GrammarCard, GrammarRow, linePatterns } from '../overlay/GrammarCard';

import { SpeakButton } from './SpeakButton';

/**
 * A line saved from a video (docs/pc-reader.md 5.2), as in KanjiApp: the line, the video's English, where it is from
 * (a link to the video at that second), its sound, and delete. `word` shows the word it was saved for. "Grammar"
 * breaks the line down when asked and lists the patterns it uses, each opening its refresher.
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
  // null: not asked for yet; then the line's patterns, and the one whose refresher is open.
  const [patterns, setPatterns] = useState<GrammarPattern[] | null>(null);
  const [open, setOpen] = useState<GrammarPattern | null>(null);
  const toggleGrammar = () => {
    if (patterns) return setPatterns(null);
    void breakDownTexts([line.text]).then(([b]) => setPatterns(b ? linePatterns(b.pieces) : []));
  };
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
          {' · '}
          <button className="link-button" aria-expanded={patterns !== null} onClick={toggleGrammar}>
            Grammar
          </button>
        </p>
        {patterns && (patterns.length === 0 ? <p className="muted">No pattern from the grammar list in this line.</p> : <GrammarRow patterns={patterns} onOpen={(p) => setOpen((o) => (o?.id === p.id ? null : p))} />)}
        {open && patterns?.includes(open) && <GrammarCard pattern={open} onBack={() => setOpen(null)} />}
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
