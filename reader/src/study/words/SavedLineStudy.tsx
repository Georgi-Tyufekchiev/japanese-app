import { useEffect, useState } from 'react';

import { breakDownText, type SentenceBreakdown } from '@/services/db/breakdown';
import { getWordKnowledge, setWordKnown } from '@/services/db/wordStates';
import type { WordKnowledge } from '@/types/kanji';
import { isAiTranslation, savedLineSource, savedLineUrl, type SavedLine } from '@/utils/savedLines';

import { ClipButton } from '../../ui/ClipButton';
import { SpeakButton } from '../../ui/SpeakButton';
import { navigate } from '../nav';
import { PieceDetail } from '../PieceDetail';
import { SentenceStudy } from '../SentenceStudy';

/**
 * The saved line chosen in Mined, studied beside the list: its words with furigana and a few words of
 * English, the English, how it is built, and the grammar it uses as refreshers (meaning, formation, what to keep in
 * mind; the line itself is the example), each one click from Study's Grammar page. A click on a word shows it here,
 * under the line, as in Breakdown (again closes it); Open in Words is in its details.
 */
export function SavedLineStudy({ line, onOpenWord }: { line: SavedLine; onOpenWord: (id: number) => void }) {
  const [loaded, setLoaded] = useState<{ key: string; breakdown: SentenceBreakdown; knowledge: Map<number, WordKnowledge> } | null>(null);
  useEffect(() => {
    let active = true;
    void breakDownText(line.text).then(async (breakdown) => {
      const ids = breakdown.pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : []));
      const knowledge = await getWordKnowledge(ids);
      if (active) setLoaded({ key: line.key, breakdown, knowledge });
    });
    return () => {
      active = false;
    };
  }, [line.key, line.text]);
  // The piece whose details show under the line; none for a line just chosen.
  const [chosen, setChosen] = useState<{ key: string; index: number } | null>(null);

  const shown = loaded?.key === line.key ? loaded : null;
  const chosenIndex = chosen?.key === line.key ? chosen.index : null;
  const piece = shown && chosenIndex !== null ? shown.breakdown.pieces[chosenIndex] : undefined;
  const toggleKnown = async (wordId: number) => {
    if (!shown) return;
    const next = await setWordKnown(wordId, shown.knowledge.get(wordId) !== 'known');
    setLoaded((l) => (l && l.key === shown.key ? { ...l, knowledge: new Map(l.knowledge).set(wordId, next) } : l));
  };
  const url = savedLineUrl(line);

  return (
    <aside className="card saved-line-study" aria-label="The chosen line">
      {!shown ? (
        <p className="muted">Breaking the line down…</p>
      ) : (
        <SentenceStudy
          breakdown={shown.breakdown}
          knowledge={shown.knowledge}
          song={line.sourceKind === 'song'}
          onOpenWord={onOpenWord}
          chosenPiece={chosenIndex}
          onChoose={(index) => setChosen(chosenIndex === index ? null : { key: line.key, index })}
          detail={
            piece &&
            piece.kind !== 'punctuation' && (
              <div className="saved-line-piece piece-pane">
                <PieceDetail
                  piece={piece}
                  breakdown={shown.breakdown}
                  knowledge={piece.kind === 'word' ? (shown.knowledge.get(piece.match.word.id) ?? 'new') : null}
                  onToggleKnown={(id) => void toggleKnown(id)}
                />
              </div>
            )
          }
          english={
            line.translation && (
              <p className="saved-line-study-english">
                {isAiTranslation(line.translationBy) && <span className="ai-mark" title="Translated by the AI on this PC; it may be wrong">✦ </span>}
                {line.translation}
              </p>
            )
          }
          afterEnglish={
            <p className="muted saved-line-source">
              <ClipButton lineKey={line.key} withSpeed />
              <SpeakButton text={line.text} label="Read the line aloud" />{' '}
              {url ? (
                <a href={url} target="_blank" rel="noreferrer noopener">
                  ▶ {savedLineSource(line)}
                </a>
              ) : (
                savedLineSource(line)
              )}
              {' · '}
              <button className="link" onClick={() => navigate({ section: 'breakdown', text: line.text })}>
                Open in Breakdown
              </button>
            </p>
          }
        />
      )}
    </aside>
  );
}
