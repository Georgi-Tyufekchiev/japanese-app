import { useEffect, useMemo, useState } from 'react';

import { breakDownText, type SentenceBreakdown } from '@/services/db/breakdown';
import { getWordKnowledge } from '@/services/db/wordStates';
import type { WordKnowledge } from '@/types/kanji';
import { isAiTranslation, savedLineSource, savedLineUrl, type SavedLine } from '@/utils/savedLines';
import { sentenceCards, type PhraseRole } from '@/utils/sentenceCard';

import { linePatterns, patternName } from '../../overlay/GrammarCard';
import { gloss } from '../../ui/gloss';
import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { navigate } from '../nav';

function roleClass(role: PhraseRole): string {
  if (role === 'predicate') return 'role-core';
  if (role === 'topic' || role === 'subject' || role === 'object') return 'role-main';
  if (role === 'describes' || role === 'of') return 'role-describes';
  return '';
}

/**
 * The saved line chosen in Words → Saved lines, studied beside the list: its words with furigana and a few words of
 * English (a click opens the word), the English, how it is built, and the grammar it uses as refreshers (meaning,
 * formation, what to keep in mind; the line itself is the example), each one click from Study's Grammar page.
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

  const breakdown = loaded?.key === line.key ? loaded.breakdown : null;
  const cards = useMemo(() => (breakdown ? sentenceCards(breakdown.pieces, { song: line.sourceKind === 'song', phrases: breakdown.phrases }) : []), [breakdown, line.sourceKind]);
  // The least basic first (N3 before N5, later lessons before early ones), so を and です come last.
  const patterns = useMemo(
    () => (breakdown ? linePatterns(breakdown.pieces).sort((a, b) => a.level - b.level || (b.mnn ?? 99) - (a.mnn ?? 99)) : []),
    [breakdown],
  );
  const url = savedLineUrl(line);

  return (
    <aside className="card saved-line-study" aria-label="The chosen line">
      {!breakdown ? (
        <p className="muted">Breaking the line down…</p>
      ) : (
        <>
          {cards[0] && <p className="sentence-type">{cards.map((c) => c.type.label).join(' · ')}</p>}
          <p className="interlinear" lang="ja">
            {breakdown.pieces.map((piece, index) =>
              piece.kind === 'punctuation' ? (
                <span key={index} className="token punctuation">
                  <span className="token-text">{piece.text}</span>
                </span>
              ) : (
                <button
                  key={index}
                  className={`token token-${piece.kind}${piece.kind === 'word' ? ` known-${loaded?.knowledge.get(piece.match.word.id) ?? 'new'}` : ''}`}
                  disabled={piece.kind !== 'word'}
                  title={piece.kind === 'word' ? 'Open the word' : undefined}
                  onClick={() => piece.kind === 'word' && onOpenWord(piece.match.word.id)}
                >
                  <RubyText segments={piece.furigana} className="token-text" />
                  <span className="token-gloss" lang="en">
                    {gloss(piece)}
                  </span>
                </button>
              ),
            )}
          </p>
          {line.translation && (
            <p className="saved-line-study-english">
              {isAiTranslation(line.translationBy) && <span className="ai-mark" title="Translated by the AI on this PC; it may be wrong">✦ </span>}
              {line.translation}
            </p>
          )}
          <p className="muted saved-line-source">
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

          {cards.map((card, n) => (
            <section key={n}>
              <h2 className="section-title">How it&apos;s built</h2>
              <div className="phrases">
                {card.phrases.map((phrase) => (
                  <span key={`${phrase.first}:${phrase.text}`} className={`phrase ${roleClass(phrase.role)}`}>
                    <span className="phrase-label">{phrase.label}</span>
                    <span className="phrase-text" lang="ja">
                      {phrase.text}
                    </span>
                    {phrase.english && <span className="phrase-english">{phrase.english}</span>}
                  </span>
                ))}
              </div>
              {card.notes.length > 0 && (
                <ul className="notes">
                  {card.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          <section>
            <h2 className="section-title">Grammar in this line</h2>
            {patterns.length === 0 ? (
              <p className="muted">No pattern from the grammar list.</p>
            ) : (
              <div className="line-patterns">
                {patterns.map((p) => (
                  <div key={p.id} className="line-pattern">
                    <div className="line-pattern-head">
                      <span className="line-pattern-title" lang="ja">
                        {patternName(p)}
                      </span>
                      <span className="pattern-chip-tag" style={{ color: `var(--jlpt-${p.level})` }}>
                        N{p.level}
                      </span>
                      {p.mnn !== null && <span className="pattern-chip-tag">MNN {p.mnn}</span>}
                      <button className="link line-pattern-open" onClick={() => navigate({ section: 'grammar', patternId: p.id })}>
                        Grammar page →
                      </button>
                    </div>
                    <p>{p.meaning}</p>
                    <p className="line-pattern-formation" lang="ja">
                      {p.formation}
                    </p>
                    <ul className="line-pattern-points">
                      {p.points.map((point) => (
                        <li key={point}>{point}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </aside>
  );
}
