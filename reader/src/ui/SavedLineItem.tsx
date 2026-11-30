import { useState } from 'react';

import { breakDownTexts } from '@/services/db/breakdown';
import { patternsInLine, type GrammarPattern } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';
import { isAiTranslation, savedLineSource, savedLineUrl, type SavedLine } from '@/utils/savedLines';

import { patternName } from '../overlay/GrammarCard';

import { ClipButton } from './ClipButton';
import { SpeakButton } from './SpeakButton';

/**
 * A line saved from a video (docs/pc-reader.md 5.2), as in KanjiApp: the line, the video's English, where it is from
 * (a link to the video at that second), its sound, and delete. `word` shows the word it was saved for. "Grammar"
 * breaks the line down when asked and lists the patterns it uses as chips (level and Minna no Nihongo lesson);
 * `onOpenPattern` opens one on Study's Grammar page. With `onSelect` (Mined, where the chosen line is
 * studied beside the list) the row picks the line instead and has no Grammar toggle.
 */
export function SavedLineItem({
  line,
  word,
  onOpenWord,
  onDelete,
  onOpenPattern,
  selected = false,
  onSelect,
}: {
  line: SavedLine;
  word?: string | null;
  onOpenWord?: () => void;
  onDelete?: () => void;
  onOpenPattern?: (patternId: string) => void;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const url = savedLineUrl(line);
  // null: not asked for yet; then the line's patterns.
  const [patterns, setPatterns] = useState<GrammarPattern[] | null>(null);
  const toggleGrammar = () => {
    if (patterns) return setPatterns(null);
    void breakDownTexts([line.text]).then(([b]) => setPatterns(b ? patternsInLine(b.pieces) : []));
  };
  return (
    <div
      className={`card-sentence saved-line${onSelect ? ' choosable' : ''}${selected ? ' chosen' : ''}`}
      aria-current={selected || undefined}
      onClick={onSelect}
    >
      <div>
        {word && (
          <button className="saved-line-word" lang="ja" onClick={(e) => (e.stopPropagation(), onOpenWord?.())}>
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
            <a href={url} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()}>
              ▶ {savedLineSource(line)}
            </a>
          ) : (
            savedLineSource(line)
          )}
          {!onSelect && ' · '}
          {!onSelect && (
          <button className="saved-line-grammar" aria-expanded={patterns !== null} onClick={toggleGrammar}>
            Grammar {patterns ? '▴' : '▾'}
          </button>
          )}
        </p>
        {patterns &&
          (patterns.length === 0 ? (
            <p className="muted">No pattern from the grammar list in this line.</p>
          ) : (
            <div className="saved-line-patterns">
              {patterns.map((p) => (
                <button key={p.id} className="pattern-chip" title={stripRuby(p.meaning)} onClick={() => onOpenPattern?.(p.id)} disabled={!onOpenPattern}>
                  <span lang="ja">{patternName(p)}</span>
                  <span className="pattern-chip-tag" style={{ color: `var(--jlpt-${p.level})` }}>
                    N{p.level}
                  </span>
                  {p.mnn !== null && <span className="pattern-chip-tag">MNN {p.mnn}</span>}
                </button>
              ))}
            </div>
          ))}
      </div>
      <span className="saved-line-actions" onClick={(e) => e.stopPropagation()}>
        <ClipButton lineKey={line.key} />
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
