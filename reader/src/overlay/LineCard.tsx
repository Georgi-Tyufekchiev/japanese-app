import { useMemo, useState } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import { patternsInLine, type GrammarPattern } from '@/utils/grammarPatterns';
import { sentenceCards, type PhraseRole } from '@/utils/sentenceCard';
import { termPieceIndexes } from '@/utils/showTerms';

import type { LineContext } from '../ai/context';
import { LineTranslation } from '../ai/LineTranslation';
import { TERM_LABEL } from '../ui/gloss';
import { GrammarCard, GrammarRow } from './GrammarCard';
import { player } from './player';
import { useOverlay } from './store';
import { markUnread, UNREAD_OTHER } from './unreadLines';
import type { LineJoin } from './useLineJoin';

function roleClass(role: PhraseRole): string {
  if (role === 'predicate') return 'role-core';
  if (role === 'topic' || role === 'subject' || role === 'object') return 'role-main';
  if (role === 'describes' || role === 'of') return 'role-describes';
  return '';
}

/** "Looks wrong": keeps the line in Study → Data's list of lines the breakdown could not read (breakdown.md 7.6). */
function LooksWrong({ text }: { text: string }) {
  // Held with its line: a late answer for the line before never shows on this one.
  const [held, setHeld] = useState<{ text: string; state: 'added' | 'failed' } | null>(null);
  const state = held?.text === text ? held.state : 'idle';
  const mark = async () => {
    const source = player()?.source();
    const key = source?.videoId ? `${source.site}:${source.videoId}` : UNREAD_OTHER;
    setHeld({ text, state: (await markUnread(key, text)) ? 'added' : 'failed' });
  };
  return (
    <p className="line-card-wrong">
      <button
        className="button small quiet"
        lang="en"
        disabled={state === 'added'}
        title="Adds this line to Study → Data"
        onClick={() => void mark()}
      >
        {state === 'added' ? 'Added to the list' : state === 'failed' ? "Couldn't keep it. Try again" : 'Looks wrong'}
      </button>
    </p>
  );
}

/**
 * The card's first row when the line is part of a longer sentence (breakdown.md 7.7): an offer, "Part of a longer
 * sentence · Show the whole sentence", never an automatic join; once shown, the joined lines with ／ where each line ends
 * and "Just this line". A song's card also has "＋ previous line" / "＋ next line" (君がいない / 夜を越えて: no form tells).
 */
function JoinRow({ join }: { join: LineJoin }) {
  const more = (
    <>
      {join.addBefore && (
        <button className="button small quiet" title="Read with the previous line" onClick={join.addBefore}>
          ＋ previous line
        </button>
      )}
      {join.addAfter && (
        <button className="button small quiet" title="Read with the next line" onClick={join.addAfter}>
          ＋ next line
        </button>
      )}
    </>
  );
  if (!join.shown) {
    if (!join.offered && !join.addBefore && !join.addAfter) return null;
    return (
      <p className="line-card-join">
        {join.offered && (
          <>
            <span className="line-card-join-note">Part of a longer sentence</span>
            <button className="button small quiet" title="Read the lines as one card" onClick={join.show}>
              Show the whole sentence
            </button>
          </>
        )}
        {more}
      </p>
    );
  }
  return (
    <div className="line-card-join">
      <p className="line-card-join-text" lang="ja">
        {join.texts.map((text, n) => (
          <span key={n}>
            {n > 0 && (
              <span className="line-card-join-break" aria-label="next line">
                {' ／ '}
              </span>
            )}
            {text}
          </span>
        ))}
      </p>
      <p className="line-card-join-tools">
        <span className="line-card-join-note">
          {join.failed ? "The whole sentence couldn't be read" : join.joined ? `The whole sentence, ${join.texts.length} lines` : 'Reading the whole sentence…'}
        </span>
        <button className="button small quiet" title="Back to this line’s card" onClick={join.hide}>
          Just this line
        </button>
        {more}
      </p>
    </div>
  );
}

/**
 * One line's sentence card in the transcript (B, or the line's ⓘ; it never pauses or plays the video, the learner pauses
 * it themselves): its type and politeness, its phrases with their
 * roles and a few words of English, the notes, and the grammar patterns it uses (each opens its refresher under the
 * card), as on Study's Breakdown page; with the
 * video's own English for the line when it has an English track, else the local AI's (✦) when it was made before, or a
 * Translate button (when the AI is on in Settings; it asks the model only on that click; breakdown.md 5 Q6). `song` adds the notes about sung readings.
 */
export function LineCard({
  line: own,
  english: ownEnglish,
  prepared,
  context,
  song,
  join,
}: {
  line: SentenceBreakdown;
  english: string | null;
  /** A song's prepared AI English for this line alone (docs/batch-c-song-translation.md C4). */
  prepared?: string | null;
  /** What surrounds the line, for the AI's translation (`cardContext`); a joined sentence needs none. */
  context?: LineContext | null;
  song?: boolean;
  join?: LineJoin;
}) {
  // The whole sentence across lines, once asked for (breakdown.md 7.7): its card in place of the line's.
  const whole = join?.shown ? join.joined : null;
  const line = whole ?? own;
  const english = whole && join ? join.english : ownEnglish;
  const terms = useOverlay((s) => s.terms);
  const cards = useMemo(() => {
    // A phrase headed by one of the show's own words says so, in place of "not in the dictionary".
    const termAt = termPieceIndexes(line.pieces, terms);
    return sentenceCards(line.pieces, { song, phrases: line.phrases }).map((card) => ({
      ...card,
      phrases: card.phrases.map((phrase) => (termAt.has(phrase.first) && line.pieces[phrase.first].kind === 'unknown' ? { ...phrase, label: TERM_LABEL } : phrase)),
    }));
  }, [line, song, terms]);
  const patterns = useMemo(() => patternsInLine(line.pieces), [line]);
  const [open, setOpen] = useState<GrammarPattern | null>(null);
  if (cards.length === 0) return null;

  return (
    <div className="line-card" lang="en">
      {join && <JoinRow join={join} />}
      <p className="line-card-type">{cards.map((c) => c.type.label).join(' · ')}</p>
      {english && <p className="line-card-english" title="From the video's English subtitles">“{english}”</p>}
      {!english &&
        (prepared && !whole ? (
          <p className="line-card-english" title="✦ AI translation; may be wrong">
            <span className="line-card-ai-mark">✦</span> “{prepared}”
          </p>
        ) : (
          <LineTranslation line={line} context={whole ? null : context} />
        ))}
      {cards.map((card, n) => (
        <div key={n}>
          <div className="line-card-phrases">
            {card.phrases.map((phrase) => (
              <span key={`${phrase.first}:${phrase.text}`} className={`line-phrase ${roleClass(phrase.role)}`}>
                <span className="line-phrase-label">{phrase.label}</span>
                <span className="line-phrase-text" lang="ja">
                  {phrase.text}
                </span>
                {phrase.english && <span className="line-phrase-english">{phrase.english}</span>}
              </span>
            ))}
          </div>
          {card.notes.length > 0 && (
            <ul className="line-card-notes">
              {card.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
        </div>
      ))}
      <GrammarRow patterns={patterns} onOpen={(p) => setOpen((o) => (o?.id === p.id ? null : p))} />
      {open && patterns.includes(open) && <GrammarCard compact pattern={open} onBack={() => setOpen(null)} />}
      <LooksWrong text={own.text} />
    </div>
  );
}
