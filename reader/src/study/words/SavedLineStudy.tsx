import { useEffect, useMemo, useState } from 'react';

import { breakDownText, type SentenceBreakdown } from '@/services/db/breakdown';
import { getWordKnowledge, setWordKnown } from '@/services/db/wordStates';
import type { Word, WordKnowledge } from '@/types/kanji';
import { getPattern, type GrammarPattern } from '@/utils/grammarPatterns';
import { savedLineSource, savedLineUrl, type SavedLine } from '@/utils/savedLines';

import { ClipButton } from '../../ui/ClipButton';
import { SpeakButton } from '../../ui/SpeakButton';
import { LinePractice } from '../grammar/PatternPractice';
import { navigate } from '../nav';
import { PieceDetail } from '../PieceDetail';
import { useSentenceRecords } from '../sentenceEnglish';
import { ownBreakdown, sentenceParts } from '../sentenceLayout';
import { English, SentenceStudy, type RowExtra } from '../SentenceStudy';
import { keepPlace, placeOf, type Origin } from '../trail';

/**
 * The saved line chosen in Mined, studied beside the list: its words with furigana and a few words of
 * English, the English, how it is built, and the grammar it uses as refreshers (meaning, formation, what to keep in
 * mind; the line itself is the example), each one click from Study's Grammar page. A click on a word shows it here,
 * under the line, as in Breakdown (again closes it); Open in Words is in its details.
 */
export function SavedLineStudy({
  line,
  word = null,
  source,
  onOpenWord,
  practising = null,
  onPractising,
}: {
  line: SavedLine;
  /** The word the line was saved with, if any. */
  word?: Word | null;
  /** The Mined source filter the line was chosen in, for the way back. */
  source: string;
  onOpenWord: (id: number, from: Origin) => void;
  /** The pattern whose round has the pane: the line, its English and its glosses say the answer. */
  practising?: string | null;
  onPractising: (patternId: string | null) => void;
}) {
  const origin: Origin = { kind: 'line', lineKey: line.key, source };
  const [loaded, setLoaded] = useState<{ key: string; breakdown: SentenceBreakdown; knowledge: Map<number, WordKnowledge> } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    breakDownText(line.text)
      .then(async (breakdown) => {
        const ids = breakdown.pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : []));
        const knowledge = await getWordKnowledge(ids);
        if (active) setLoaded({ key: line.key, breakdown, knowledge });
      })
      .catch(() => active && setFailed(line.key));
    return () => {
      active = false;
    };
  }, [line.key, line.text]);
  // The piece whose details show under the line; none for a line just chosen. Kept for coming Back to it.
  const [chosen, setChosen] = useState(() => placeOf('mined').word ?? null);
  useEffect(() => {
    keepPlace('mined', { word: chosen });
  }, [chosen]);

  // The pattern rows opened on this line, and the one whose practice was just opened or closed.
  const [rows, setRows] = useState(() => ({ line: line.key, open: new Set(practising ? [practising] : []), focus: null as string | null }));
  const here = rows.line === line.key ? rows : { line: line.key, open: new Set<string>(), focus: null };
  const practice = (pattern: GrammarPattern) => (
    <LinePractice
      pattern={pattern}
      origin={origin}
      takeFocus={here.focus === pattern.id}
      onOpenChange={(open) => {
        setRows({ line: line.key, open: new Set(here.open).add(pattern.id), focus: pattern.id });
        onPractising(open ? pattern.id : null);
      }}
    />
  );
  const rowExtra: RowExtra = {
    open: here.open,
    onToggle: (patternId, open) => {
      if (open === here.open.has(patternId)) return;
      const next = new Set(here.open);
      if (open) next.add(patternId);
      else next.delete(patternId);
      setRows({ line: line.key, open: next, focus: null });
    },
    render: practice,
  };

  const shown = loaded?.key === line.key ? loaded : null;
  const chosenIndex = chosen?.key === line.key ? chosen.index : null;
  const piece = shown && chosenIndex !== null ? shown.breakdown.pieces[chosenIndex] : undefined;
  // Esc closes the word's details.
  useEffect(() => {
    if (chosenIndex === null || practising) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing) setChosen(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chosenIndex, practising]);
  // A line with no English of its own may be one of the dictionary's examples.
  const texts = useMemo(
    () => (line.translation || !shown ? [] : sentenceParts(shown.breakdown.pieces).map((p) => ownBreakdown(shown.breakdown, p).text)),
    [line.translation, shown],
  );
  const records = useSentenceRecords(texts);
  const toggleKnown = async (wordId: number) => {
    if (!shown) return;
    const next = await setWordKnown(wordId, shown.knowledge.get(wordId) !== 'known');
    setLoaded((l) => (l && l.key === shown.key ? { ...l, knowledge: new Map(l.knowledge).set(wordId, next) } : l));
  };
  const url = savedLineUrl(line);
  const asked = practising ? getPattern(practising) : undefined;
  if (asked) {
    return (
      <aside className="card saved-line-study" aria-label="Practice">
        {practice(asked)}
      </aside>
    );
  }

  return (
    <aside className="card saved-line-study" aria-label="The chosen line">
      {!shown ? (
        failed === line.key ? (
          <p className="error">Couldn&apos;t break this line down.</p>
        ) : (
          <p className="muted">Breaking the line down…</p>
        )
      ) : (
        <SentenceStudy
          breakdown={shown.breakdown}
          knowledge={shown.knowledge}
          song={line.sourceKind === 'song'}
          onOpenWord={(id) => onOpenWord(id, origin)}
          origin={origin}
          rowExtra={rowExtra}
          chosenPiece={chosenIndex}
          onChoose={(index) => setChosen(chosenIndex === index ? null : { key: line.key, index })}
          known={records.english}
          translate={records.ready || records.failed}
          detail={
            piece &&
            piece.kind !== 'punctuation' && (
              <div className="saved-line-piece piece-pane">
                <PieceDetail
                  piece={piece}
                  breakdown={shown.breakdown}
                  knowledge={piece.kind === 'word' ? (shown.knowledge.get(piece.match.word.id) ?? 'new') : null}
                  onToggleKnown={(id) => void toggleKnown(id)}
                  origin={origin}
                />
              </div>
            )
          }
          english={line.translation ? <English english={line} compare={{ text: shown.breakdown.text, context: null }} /> : undefined}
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
              {word && (
                <>
                  {' · Saved with '}
                  <button className="link" lang="ja" onClick={() => onOpenWord(word.id, origin)}>
                    {word.word}
                  </button>
                </>
              )}
              {' · '}
              <button className="link" onClick={() => navigate({ section: 'breakdown', text: line.text, lineKey: line.key, source })}>
                Open in Breakdown
              </button>
            </p>
          }
        />
      )}
    </aside>
  );
}
