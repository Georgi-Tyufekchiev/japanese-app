import { useMemo } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import { leitnerName, type WordKnowledge } from '@/types/kanji';
import { referenceLinksByPiece } from '@/utils/referencePages';
import { nameLabel, nameReadingIsGuess, otherNameReadings } from '@/utils/names';
import { ROLE_LABELS } from '@/utils/parse/roles';
import type { Piece } from '@/utils/sentence';

import { gloss, type ContentPiece } from '../ui/gloss';
import { RubyText } from '../ui/RubyText';
import { SpeakButton } from '../ui/SpeakButton';
import { WordRuby } from '../ui/WordRuby';
import { navigate } from './nav';

type Content = ContentPiece;
type WordPiece = Extract<Piece, { kind: 'word' }>;

/**
 * The chosen piece of a broken-down line, in a pane beside or under it: a word's reading, senses, kanji and the known
 * mark, a grammar piece's note, a name or an unknown piece. Shared by Breakdown and the Mined line's pane.
 */
export function PieceDetail({
  piece,
  breakdown,
  knowledge,
  onToggleKnown,
}: {
  piece: Content;
  breakdown: SentenceBreakdown;
  knowledge: WordKnowledge | null;
  onToggleKnown: (wordId: number) => void;
}) {
  // A question word or a sentence starter links to its reference page (Making questions, Connectors).
  const reference = useMemo(() => referenceLinksByPiece(breakdown).get(piece.start), [breakdown, piece.start]);
  const detail = <PieceBody piece={piece} breakdown={breakdown} knowledge={knowledge} onToggleKnown={onToggleKnown} />;
  if (!reference) return detail;
  return (
    <>
      {detail}
      <p>
        <button className="arrow-link" onClick={() => navigate({ section: 'grammar', page: reference.page.key })}>
          {reference.page.title} →
        </button>
      </p>
    </>
  );
}

function PieceBody({
  piece,
  breakdown,
  knowledge,
  onToggleKnown,
}: {
  piece: Content;
  breakdown: SentenceBreakdown;
  knowledge: WordKnowledge | null;
  onToggleKnown: (wordId: number) => void;
}) {
  if (piece.kind === 'unknown' && piece.name) {
    const others = otherNameReadings(piece.name);
    return (
      <>
        <RubyText segments={piece.furigana} className="pane-headword" />
        <p className="card-meaning">name · {nameLabel(piece.name.kinds)}</p>
        <p className="muted">
          {nameReadingIsGuess(piece.name)
            ? `The reading is a guess; it may also be ${others.join(' or ')}.`
            : 'Not a dictionary word'}
        </p>
      </>
    );
  }
  if (piece.kind === 'unknown' && piece.sound) {
    return (
      <>
        <RubyText segments={piece.furigana} className="pane-headword" />
        <p className="card-meaning">sound</p>
      </>
    );
  }
  if (piece.kind === 'unknown') {
    return (
      <>
        <RubyText segments={piece.furigana} className="pane-headword" />
        <p className="muted">Not in the dictionary; kanji readings are guesses</p>
      </>
    );
  }
  if (piece.kind === 'grammar') {
    return (
      <>
        <p className="pane-headword" lang="ja">
          {piece.text}
          {piece.grammar.reading && <span className="muted"> read {piece.grammar.reading}</span>}
        </p>
        <p className="card-meaning">
          <RubyText text={piece.grammar.meaning} />
        </p>
        {piece.role && <p className="muted">{ROLE_LABELS[piece.role]}</p>}
        <p>
          <RubyText text={piece.grammar.note} />
        </p>
      </>
    );
  }
  return <WordDetail piece={piece} breakdown={breakdown} knowledge={knowledge ?? 'new'} onToggleKnown={onToggleKnown} />;
}

function WordDetail({
  piece,
  breakdown,
  knowledge,
  onToggleKnown,
}: {
  piece: WordPiece;
  breakdown: SentenceBreakdown;
  knowledge: WordKnowledge;
  onToggleKnown: (wordId: number) => void;
}) {
  const { word, steps } = piece.match;
  const kanji = [...new Set(Array.from(word.word))].flatMap((ch) => {
    const k = breakdown.kanji[ch];
    return k ? [k] : [];
  });
  return (
    <>
      <RubyText segments={piece.furigana} className="pane-headword" />
      <p className="piece-reading muted">
        <span lang="ja">{word.reading}</span>
        {word.jlpt ? ` · ≈ N${word.jlpt}` : ''} <SpeakButton text={word.reading} />
      </p>
      <p className="card-meaning">{gloss(piece)}</p>
      {steps.length > 0 && (
        <p className="muted">
          <WordRuby segments={word.furigana} conjugation={word.conjugation} /> → {steps.join(' → ')}
        </p>
      )}
      {word.word !== piece.text && steps.length === 0 && (
        <p className="muted">
          Dictionary form <span lang="ja">{word.word}</span>
        </p>
      )}
      {piece.cut && <p className="muted">The split here is uncertain.</p>}
      <p className="pane-actions">
        <button className={`button outline small sage${knowledge === 'known' ? ' on' : ''}`} onClick={() => onToggleKnown(word.id)}>
          ✓ {knowledge === 'known' ? 'Known' : knowledge === 'learning' ? 'Learning · I know it' : 'I know this'}
        </button>
        <button className="button quiet small" onClick={() => navigate({ section: 'words', wordId: word.id })}>
          Open in Words
        </button>
      </p>
      <section>
        <h3 className="section-title">Meanings</h3>
        <ol className="card-senses">
          {word.senses.slice(0, 4).map((sense, index) => (
            <li key={index}>{sense.glosses.join('; ')}</li>
          ))}
        </ol>
      </section>
      {kanji.length > 0 && (
        <section>
          <h3 className="section-title">Kanji</h3>
          <div className="card-kanji-chips">
            {kanji.map((k) => (
              <button
                key={k.literal}
                className="card-kanji-chip"
                style={{ borderColor: `var(--box-${k.box ?? 'new'})` }}
                title={leitnerName(k.box)}
                onClick={() => navigate({ section: 'kanji', literal: k.literal })}
              >
                <span lang="ja">{k.literal}</span>
                <span className="muted">{k.meaning}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {piece.alternatives.length > 0 && (
        <section>
          <h3 className="section-title">Could also be</h3>
          <ul className="alternatives">
            {piece.alternatives.slice(0, 4).map((alt) => (
              <li key={alt.word.id}>
                <button className="word-link" lang="ja" onClick={() => navigate({ section: 'words', wordId: alt.word.id })}>
                  {alt.word.word}
                </button>{' '}
                <span className="muted">{alt.word.meaning}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
