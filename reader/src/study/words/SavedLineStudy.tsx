import { useEffect, useRef, useState } from 'react';

import { breakDownText, type SentenceBreakdown } from '@/services/db/breakdown';
import { getWordKnowledge, setWordKnown } from '@/services/db/wordStates';
import type { WordKnowledge } from '@/types/kanji';
import { isAiTranslation, savedLineSource, savedLineUrl, type SavedLine } from '@/utils/savedLines';

import { ClipButton } from '../../ui/ClipButton';
import { SpeakButton } from '../../ui/SpeakButton';
import { navigate } from '../nav';
import { PieceDetail } from '../PieceDetail';
import { setMined, useKeptScroll, useReading } from '../readingState';
import { SentenceStudy } from '../SentenceStudy';

/**
 * The saved line chosen in Mined, studied beside the list: where it comes from, its words with furigana and a few words
 * of English, the English, and the grammar it uses as refreshers (the line itself is the example), each one click from
 * Study's Grammar page. A click on a word shows it here, as in Breakdown (again closes it); Open in Words is in its
 * details. Mount it with the line's key: the chosen word and the scroll are kept per line (readingState.ts).
 */
export function SavedLineStudy({ line, onOpenWord }: { line: SavedLine; onOpenWord: (id: number) => void }) {
  const [shown, setShown] = useState<{ breakdown: SentenceBreakdown; knowledge: Map<number, WordKnowledge> } | null>(null);
  useEffect(() => {
    let active = true;
    void breakDownText(line.text).then(async (breakdown) => {
      const ids = breakdown.pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : []));
      const knowledge = await getWordKnowledge(ids);
      if (active) setShown({ breakdown, knowledge });
    });
    return () => {
      active = false;
    };
  }, [line.text]);
  const { word: chosen, open } = useReading((s) => s.mined);
  const pane = useRef<HTMLElement>(null);
  useKeptScroll(
    pane,
    shown !== null,
    () => useReading.getState().mined.detailScroll,
    (detailScroll) => setMined({ detailScroll }),
  );

  const piece = shown && chosen !== null ? shown.breakdown.pieces[chosen] : undefined;
  const toggleKnown = async (wordId: number) => {
    if (!shown) return;
    const next = await setWordKnown(wordId, shown.knowledge.get(wordId) !== 'known');
    setShown((s) => (s ? { ...s, knowledge: new Map(s.knowledge).set(wordId, next) } : s));
  };
  const url = savedLineUrl(line);

  return (
    <aside className="mined-detail" aria-label="The chosen line" ref={pane}>
      {!shown ? (
        <p className="muted">Breaking the line down…</p>
      ) : (
        <SentenceStudy
          breakdown={shown.breakdown}
          knowledge={shown.knowledge}
          song={line.sourceKind === 'song'}
          onOpenWord={onOpenWord}
          chosenPiece={chosen}
          onChoose={(index) => setMined({ word: chosen === index ? null : index })}
          openPatterns={open}
          onTogglePattern={(id, on) => {
            const now = useReading.getState().mined.open;
            setMined({ open: on ? [...new Set([...now, id])] : now.filter((other) => other !== id) });
          }}
          before={
            <div className="mined-detail-source">
              <p className="muted">
                {url ? (
                  <a href={url} target="_blank" rel="noreferrer noopener">
                    ▶ {savedLineSource(line)}
                  </a>
                ) : (
                  savedLineSource(line)
                )}
              </p>
              <div className="mined-detail-sound">
                <ClipButton lineKey={line.key} withSpeed />
                <SpeakButton text={line.text} label="Read the line aloud" />
                <button className="button small quiet" onClick={() => navigate({ section: 'breakdown', text: line.text })}>
                  Open in Breakdown
                </button>
              </div>
            </div>
          }
          english={
            line.translation && (
              <p className="saved-line-study-english">
                {isAiTranslation(line.translationBy) && (
                  <span className="ai-mark" title="Translated by the AI on this PC; it may be wrong">
                    ✦{' '}
                  </span>
                )}
                {line.translation}
              </p>
            )
          }
          detail={
            piece &&
            piece.kind !== 'punctuation' && (
              <div className="mined-detail-piece piece-pane">
                <PieceDetail
                  key={chosen}
                  piece={piece}
                  breakdown={shown.breakdown}
                  knowledge={piece.kind === 'word' ? (shown.knowledge.get(piece.match.word.id) ?? 'new') : null}
                  onToggleKnown={(id) => void toggleKnown(id)}
                />
              </div>
            )
          }
        />
      )}
    </aside>
  );
}
