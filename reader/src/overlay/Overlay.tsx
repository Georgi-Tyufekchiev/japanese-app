import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import type { FoundSetPhrase, SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';
import { patternsInLine, type GrammarPattern } from '@/utils/grammarPatterns';
import { nameLabel, nameReadingIsGuess, otherNameReadings } from '@/utils/names';
import { stripRuby } from '@/utils/ruby';
import type { Piece } from '@/utils/sentence';
import { termPieceIndexes } from '@/utils/showTerms';

import { useFollowMusic } from '../lyrics/follow';
import { lineOnVideoShown } from '../lyrics/onVideo';
import { useLyrics } from '../lyrics/store';
import { useSongsUi } from '../lyrics/ui';
import { TERM_LABEL } from '../ui/gloss';
import { glossIn } from '../ui/lineGloss';
import { ShortcutList } from '../ui/ShortcutList';
import { VIDEO_SHORTCUTS, type ShortcutGroup } from '../ui/shortcuts';
import { RubyText } from '../ui/RubyText';
import { GrammarCard, GrammarRow } from './GrammarCard';
import { isInside } from './inside';
import { keyName } from './keyMap';
import { MineButton } from './MineButton';
import { recordLookup } from './lookups';
import { closePopup, openPopup } from './popup';
import { quickSave, SavePicker } from './SavePicker';
import { fittingSense, sensesInOrder } from './senseFit';
import { useOverlay, type FuriganaMode } from './store';
import { setKnown } from './track';
import { containWheel } from './wheelScroll';

/**
 * The line over the video (docs/pc-reader.md 4.1-4.3): each word with furigana (over the words not known yet, by
 * default), underlined in its known-word colour; a click opens the word's popup and pauses the video, Esc or a
 * click elsewhere closes it and plays on. The overlay's settings are in its button in the control bar
 * (ControlButton.tsx); a key's note shows for a moment above the line. ＋ at the end of the line, shown only while the
 * mouse is over it, mines the line (X does it from the keyboard); the word's card ends with the line's grammar.
 */
export function Overlay({ music = false }: { music?: boolean } = {}) {
  const status = useOverlay((s) => s.status);
  const popup = useOverlay((s) => s.popup);
  // While a popup is open its line stays, even if the video was paused a moment after the line changed.
  const shown = useOverlay((s) => (s.popup ? s.popup.cue : s.index));
  const cue = useOverlay((s) => (shown >= 0 ? s.cues[shown] : undefined));
  const line = useOverlay((s) => (shown >= 0 ? s.lines[shown] : null));
  const hidden = useOverlay((s) => s.hidden && !s.popup);
  const keysShown = useOverlay((s) => s.keysShown);
  const english = useOverlay((s) => (s.englishShown && shown >= 0 ? s.english[shown] : null));
  const note = useOverlay((s) => s.note);
  // A song's lyrics have their own panel; the line over the video is the learner's choice ("On the video"), for lyrics
  // with times, and not under the large full-screen lyrics, which would say the same thing twice.
  const lyricsShown = useLyrics((s) => s.song !== null);
  const videoLine = useSongsUi((s) => s.lineOnVideo);
  const fullShownPref = useSongsUi((s) => s.fullShown);
  const fullScreen = useFullScreen();
  const fullLyrics = fullShownPref && fullScreen;
  const lineShown = useLyrics((s) => lineOnVideoShown({ song: s.song, timing: s.timing, preference: videoLine, fullPanelShown: fullLyrics }));
  // The panel follows the music too, but it can be closed. A music page has no picture to put a line on, but its keys
  // still need the line being sung.
  const timed = useLyrics((s) => s.song !== null && s.timing !== 'None');
  useFollowMusic(music ? timed : lineShown);
  if (status.kind === 'idle' || status.kind === 'off') return null;
  const lineHere = !music && (!lyricsShown || lineShown);
  if ((lyricsShown || music) && !lineHere && !keysShown && !note) return null;
  return (
    <>
      {keysShown && (
        <div className="onigi-keys" lang="en">
          <ShortcutList groups={[music ? MUSIC_SHORTCUTS : VIDEO_SHORTCUTS]} />
          <p className="onigi-keys-foot">All keys: press ? in Study.</p>
        </div>
      )}
      {((cue && lineHere) || note) && (
        <div className="onigi-line-wrap">
          {note && <p className="onigi-note">{note}</p>}
          {popup && line && popup.place !== 'panel' && <Popup line={line} pieceIndex={popup.piece} />}
          {cue && lineHere && (
            <div className={`onigi-line${hidden ? ' hidden-line' : ''}`} lang="ja">
              {cue.clean?.label && <span className="onigi-speaker">{cue.clean.label}</span>}
              {cue.clean && cue.clean.sounds.length > 0 && <span className="onigi-sounds">{cue.clean.sounds.join(' ')}</span>}
              {line ? <Words line={line} cueIndex={shown} /> : cue.text}
              <MineButton cueIndex={shown} where="line" />
              {english && (
                <span className="onigi-english" lang="en">
                  {english}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** The list on a music page: without the local video's own keys. */
const MUSIC_SHORTCUTS: ShortcutGroup = {
  title: 'On a song',
  items: VIDEO_SHORTCUTS.items
    .filter((item) => !item.keys.some((combo) => combo.includes('Space'))),
};

const subscribeFullScreen = (notify: () => void) => {
  document.addEventListener('fullscreenchange', notify);
  return () => document.removeEventListener('fullscreenchange', notify);
};

/** Whether the page is full screen. */
function useFullScreen(): boolean {
  return useSyncExternalStore(subscribeFullScreen, () => !!document.fullscreenElement);
}

export const showsFurigana = (mode: FuriganaMode, piece: Piece, knowledge: WordKnowledge | undefined) =>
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
        const open = popup?.cue === cueIndex && popup.piece === i && popup.place !== 'panel';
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
export function Popup({ line, pieceIndex }: { line: SentenceBreakdown; pieceIndex: number }) {
  const piece = line.pieces[pieceIndex];
  const knowledge = useOverlay((s) => (piece?.kind === 'word' ? s.knowledge[piece.match.word.id] : undefined));
  const card = useRef<HTMLDivElement>(null);
  // The line's grammar, under the word's card; one opens in its place (← back), for this word only.
  const [grammar, setGrammar] = useState<{ piece: number; pattern: GrammarPattern } | null>(null);
  const patterns = useMemo(() => patternsInLine(line.pieces), [line]);
  const terms = useOverlay((s) => s.terms);
  const isTerm = useMemo(() => termPieceIndexes(line.pieces, terms).has(pieceIndex), [line, terms, pieceIndex]);
  // The line's own English (the video's track or the song's translation, never the AI's), when it is shown: the sense
  // it shows comes first (Q11, docs/breakdown.md 7.8).
  const english = useOverlay((s) => (s.englishShown && s.popup ? (s.english[s.popup.cue] ?? null) : null));
  const fit = useMemo(() => fittingSense(line.pieces, pieceIndex, english), [line, pieceIndex, english]);

  // Opening a word's popup is a lookup (Study → Words → Looked up 3+); another word, or the same one reopened, is another.
  const lookedUp = piece?.kind === 'word' ? piece.match.word.id : null;
  useEffect(() => {
    if (lookedUp !== null) void recordLookup(lookedUp);
  }, [lookedUp, line.text, pieceIndex]);

  // The wheel stays in the card: a long entry scrolls inside it, and the site's player never takes it.
  useEffect(() => (card.current ? containWheel(card.current) : undefined), [piece]);

  // A click anywhere but on the card or the line closes it (a click on the line chooses another word). Esc: keys.ts.
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      if (!isInside(event, card.current)) closePopup();
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, []);

  if (!piece || piece.kind === 'punctuation') return null;
  const open = grammar?.piece === pieceIndex ? grammar.pattern : null;
  return (
    <div className="onigi-popup" ref={card} lang="ja">
      {open ? (
        <GrammarCard compact pattern={open} onBack={() => setGrammar(null)} />
      ) : piece.kind === 'word' ? (
        <WordCard piece={piece} form={glossIn(line, pieceIndex)} knowledge={knowledge ?? 'new'} fit={fit} phrase={line.setPhrases?.find((p) => p.start <= pieceIndex && pieceIndex <= p.end)} />
      ) : piece.kind === 'grammar' ? (
        <>
          <p className="popup-head">{piece.text}</p>
          <p className="popup-meaning" lang="en">
            {stripRuby(piece.grammar.meaning)}
          </p>
        </>
      ) : piece.name ? (
        <>
          <p className="popup-head">{piece.text}</p>
          <p className="popup-meaning" lang="en">
            name · {nameLabel(piece.name.kinds)}
          </p>
          {piece.name.readings.length > 0 && (
            <p className="popup-muted" lang="en">
              {piece.name.readings[0]}
              {nameReadingIsGuess(piece.name) && ` (a guess; may be ${otherNameReadings(piece.name).join(' or ')})`}
            </p>
          )}
        </>
      ) : piece.sound ? (
        <>
          <p className="popup-head">{piece.text}</p>
          <p className="popup-meaning" lang="en">
            sound
          </p>
        </>
      ) : isTerm ? (
        <>
          <p className="popup-head">{piece.text}</p>
          <p className="popup-meaning" lang="en">
            {TERM_LABEL}
          </p>
        </>
      ) : (
        <>
          <p className="popup-head">{piece.text}</p>
          <p className="popup-muted" lang="en">
            Not in the dictionary.
          </p>
        </>
      )}
      {!open && <GrammarRow patterns={patterns} onOpen={(pattern) => setGrammar({ piece: pieceIndex, pattern })} />}
    </div>
  );
}


/** `form`: the word's English as it is said here. `phrase`: the expression of the dictionary the word is part of here (気になる): said first, the word under it. */
function WordCard({ piece, form, knowledge, fit, phrase }: { piece: Extract<Piece, { kind: 'word' }>; form: string; knowledge: WordKnowledge; fit: number | null; phrase?: FoundSetPhrase }) {
  const { word, steps } = piece.match;
  const savePicker = useOverlay((s) => s.savePicker);
  const cueIndex = useOverlay((s) => s.popup?.cue ?? null);
  const known = knowledge === 'known';
  // What the picker is open for: the word, or its phrase.
  const [savingPhrase, setSavingPhrase] = useState(false);
  const save = (id: number, isPhrase: boolean) => {
    setSavingPhrase(isPhrase);
    void quickSave([id], cueIndex).then((saved) => !saved && useOverlay.setState({ savePicker: true }));
  };
  const choose = () => {
    setSavingPhrase(false);
    useOverlay.setState({ savePicker: true });
  };
  return (
    <>
      {phrase && (
        <div className="popup-phrase">
          <p className="popup-head">
            <RubyText segments={phrase.furigana} />
          </p>
          <p className="popup-meaning" lang="en">
            {phrase.meaning}
          </p>
          {!savePicker && (
            <button className="button small quiet" lang="en" onClick={() => save(phrase.id, true)}>
              Save phrase
            </button>
          )}
        </div>
      )}
      <div className="popup-top">
        <p className="popup-head">
          <RubyText segments={word.furigana} />
          {word.conjugation === 'adj-na' && <span className="popup-na">な</span>}
          {word.conjugation === 'adj-no' && <span className="popup-no">の</span>}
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
          {form}
        </p>
      )}
      <ol className="popup-senses" lang="en">
        {sensesInOrder(word.senses, fit, 3).map(({ sense, fits }, i) => (
          <li key={i}>
            {sense.glosses.slice(0, 4).join('; ')}
            {fits && <span className="popup-muted"> · fits this line's English</span>}
          </li>
        ))}
      </ol>
      {savePicker ? (
        <SavePicker wordIds={[savingPhrase && phrase ? phrase.id : word.id]} cueIndex={cueIndex} onClose={() => useOverlay.setState({ savePicker: false })} />
      ) : (
        <div className="popup-actions" lang="en">
          <button className={`button small outline sage${known ? ' on' : ''}`} onClick={() => void setKnown(word.id, !known)}>
            {known ? '✓ Known' : 'I know this word'}
          </button>
          <button
            className="button small outline amber"
            onClick={() => save(word.id, false)}
          >
            Save to… <kbd>{keyName('save')}</kbd>
          </button>
          <button className="button small quiet" title="Choose where" onClick={choose}>
            ▾
          </button>
        </div>
      )}
    </>
  );
}
