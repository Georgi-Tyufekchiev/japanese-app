import { useEffect, useRef } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';

import { gloss } from '../ui/gloss';
import { ShortcutList } from '../ui/ShortcutList';
import { VIDEO_SHORTCUTS } from '../ui/shortcuts';
import { RubyText } from '../ui/RubyText';
import { setEnabled } from './enabled';
import { togglePanel } from './panelState';
import { closePopup, openPopup } from './popup';
import { useOverlay, type FuriganaMode, type OverlayStatus } from './store';
import { cycleFurigana, setKnown } from './track';

const FURIGANA_LABEL: Record<FuriganaMode, string> = { unknown: 'ふりがな: new words', all: 'ふりがな: all', none: 'ふりがな: off' };

/**
 * The line over the video (docs/pc-reader.md 4.1-4.3): each word with furigana (over the words not known yet, by
 * default), underlined in its known-word colour; a click opens the word's popup and pauses the video, Esc or a
 * click elsewhere closes it and plays on. A badge says what was found and how much of the track is known.
 */
export function Overlay() {
  const status = useOverlay((s) => s.status);
  const popup = useOverlay((s) => s.popup);
  // While a popup is open its line stays, even if the video was paused a moment after the line changed.
  const shown = useOverlay((s) => (s.popup ? s.popup.cue : s.index));
  const cue = useOverlay((s) => (shown >= 0 ? s.cues[shown] : undefined));
  const line = useOverlay((s) => (shown >= 0 ? s.lines[shown] : null));
  const hidden = useOverlay((s) => s.hidden && !s.popup);
  const keysShown = useOverlay((s) => s.keysShown);
  if (status.kind === 'idle') return null;
  if (status.kind === 'off')
    return (
      <button className="onigi-off" title="Onigi Reader is off: turn it on (Alt+O)" onClick={() => setEnabled(true)}>
        鬼
      </button>
    );
  return (
    <>
      <Badge status={status} />
      {keysShown && (
        <div className="onigi-keys" lang="en">
          <ShortcutList groups={[VIDEO_SHORTCUTS]} />
          <p className="onigi-keys-foot">Every key of Onigi Reader: press ? in Study.</p>
        </div>
      )}
      {cue && (
        <div className="onigi-line-wrap">
          {popup && line && <Popup line={line} pieceIndex={popup.piece} />}
          <div className={`onigi-line${hidden ? ' hidden-line' : ''}`} lang="ja">
            {cue.clean?.label && <span className="onigi-speaker">{cue.clean.label}</span>}
            {cue.clean && cue.clean.sounds.length > 0 && <span className="onigi-sounds">{cue.clean.sounds.join(' ')}</span>}
            {line ? <Words line={line} cueIndex={shown} /> : cue.text}
          </div>
        </div>
      )}
    </>
  );
}

function Badge({ status }: { status: OverlayStatus }) {
  const furigana = useOverlay((s) => s.furigana);
  const note = useOverlay((s) => s.note);
  return (
    <div className={`onigi-badge${note ? ' noting' : ''}`} title="Onigi Reader · keys: A S D lines, Q auto-pause, R furigana, W hide the line, Alt+O off">
      <span className="onigi-mark">鬼</span> {note ?? badgeText(status)}
      {(status.kind === 'loaded' || status.kind === 'reading') && (
        <button className="onigi-badge-button" title="Furigana over new words, over all, or off" onClick={cycleFurigana}>
          {FURIGANA_LABEL[furigana]}
        </button>
      )}
      {(status.kind === 'loaded' || status.kind === 'reading') && (
        <button className="onigi-badge-button onigi-power" title="The transcript beside the video (G)" onClick={togglePanel}>
          Lines
        </button>
      )}
      <button
        className="onigi-badge-button onigi-power"
        title="The keys on a video"
        aria-label="Keyboard shortcuts"
        onClick={() => useOverlay.setState((s) => ({ keysShown: !s.keysShown }))}
      >
        Keys
      </button>
      <button className="onigi-badge-button onigi-power" title="Turn Onigi Reader off on YouTube (Alt+O)" aria-label="Turn Onigi Reader off" onClick={() => setEnabled(false)}>
        Off
      </button>
    </div>
  );
}

function badgeText(status: OverlayStatus): string {
  switch (status.kind) {
    case 'waiting':
      return 'Looking for Japanese subtitles…';
    case 'no-japanese':
      return status.tracks ? 'No Japanese subtitles in this video' : 'This video has no subtitles';
    case 'reading':
      return `日本語${status.asr ? ' · auto-generated' : ''} · reading ${status.lines} lines…`;
    case 'loaded': {
      const known = status.words > 0 ? Math.round((status.known / status.words) * 100) : 0;
      return `日本語${status.asr ? ' · auto-generated' : ''} · ${status.lines} lines · ${known}% of ${status.words} words known`;
    }
    case 'error':
      return status.message;
    default:
      return '';
  }
}

const showsFurigana = (mode: FuriganaMode, piece: Piece, knowledge: WordKnowledge | undefined) =>
  mode === 'all' || (mode === 'unknown' && !(piece.kind === 'word' && knowledge === 'known'));

/** The line's words: each a button with its furigana and its known-word underline. */
function Words({ line, cueIndex }: { line: SentenceBreakdown; cueIndex: number }) {
  const knowledge = useOverlay((s) => s.knowledge);
  const furigana = useOverlay((s) => s.furigana);
  const popup = useOverlay((s) => s.popup);
  return (
    <>
      {line.pieces.map((piece, i) => {
        if (piece.kind === 'punctuation') return piece.text === '\n' ? <br key={i} /> : <span key={i}>{piece.text}</span>;
        const state = piece.kind === 'word' ? (knowledge[piece.match.word.id] ?? 'new') : null;
        const open = popup?.cue === cueIndex && popup.piece === i;
        return (
          <button
            key={i}
            className={`onigi-token token-${piece.kind}${state ? ` known-${state}` : ''}${open ? ' open' : ''}`}
            onClick={() => openPopup(cueIndex, i)}
          >
            {showsFurigana(furigana, piece, state ?? undefined) ? <RubyText segments={piece.furigana} /> : piece.text}
          </button>
        );
      })}
    </>
  );
}

/** A word's card above the line: its dictionary form, how it was conjugated, its meanings, and the known mark. */
function Popup({ line, pieceIndex }: { line: SentenceBreakdown; pieceIndex: number }) {
  const piece = line.pieces[pieceIndex];
  const knowledge = useOverlay((s) => (piece?.kind === 'word' ? s.knowledge[piece.match.word.id] : undefined));
  const card = useRef<HTMLDivElement>(null);

  // A click anywhere outside the card closes it (a click on the line chooses another word instead). Esc: keys.ts.
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      const path = event.composedPath();
      if (card.current && !path.includes(card.current) && !path.some((el) => (el as HTMLElement).classList?.contains('onigi-line'))) closePopup();
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, []);

  if (!piece || piece.kind === 'punctuation') return null;
  return (
    <div className="onigi-popup" ref={card} lang="ja">
      {piece.kind === 'word' ? (
        <WordCard piece={piece} knowledge={knowledge ?? 'new'} />
      ) : piece.kind === 'grammar' ? (
        <>
          <p className="popup-head">{piece.text}</p>
          <p className="popup-meaning" lang="en">
            {piece.grammar.meaning}
          </p>
        </>
      ) : (
        <>
          <p className="popup-head">{piece.text}</p>
          <p className="popup-muted" lang="en">
            Not in the dictionary: a name, slang, or a word split differently.
          </p>
        </>
      )}
    </div>
  );
}

function WordCard({ piece, knowledge }: { piece: Extract<Piece, { kind: 'word' }>; knowledge: WordKnowledge }) {
  const { word, steps } = piece.match;
  const known = knowledge === 'known';
  return (
    <>
      <div className="popup-top">
        <p className="popup-head">
          <RubyText segments={word.furigana} />
          {word.conjugation === 'adj-na' && <span className="popup-na">な</span>}
        </p>
        <span className={`popup-state state-${knowledge}`} lang="en">
          {knowledge === 'known' ? 'Known' : knowledge === 'learning' ? 'Learning' : 'New'}
        </span>
      </div>
      <p className="popup-muted" lang="en">
        {word.reading}
        {word.jlpt ? ` · ≈ N${word.jlpt}` : ''}
        {steps.length > 0 ? ` · ${piece.text}: ${steps.join(' → ')}` : ''}
      </p>
      {steps.length > 0 && (
        <p className="popup-form" lang="en">
          {gloss(piece)}
        </p>
      )}
      <ol className="popup-senses" lang="en">
        {word.senses.slice(0, 3).map((sense, i) => (
          <li key={i}>{sense.glosses.slice(0, 4).join('; ')}</li>
        ))}
      </ol>
      <div className="popup-actions" lang="en">
        <button className={`popup-button${known ? ' on' : ''}`} onClick={() => void setKnown(word.id, !known)}>
          {known ? '✓ Known' : 'I know this word'} <kbd>{known ? '1' : '3'}</kbd>
        </button>
      </div>
    </>
  );
}
