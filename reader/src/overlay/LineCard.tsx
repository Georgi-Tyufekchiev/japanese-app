import { useEffect, useMemo, useState } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { GrammarPattern } from '@/utils/grammarPatterns';
import { sentenceCards, type PhraseRole } from '@/utils/sentenceCard';

import { CARD_PROBLEM_TEXT } from '../ai/translate';
import { useAiTranslation } from '../ai/useAiTranslation';
import { GrammarCard, GrammarRow, linePatterns } from './GrammarCard';
import { holdPause, releasePause } from './pauseHold';

function roleClass(role: PhraseRole): string {
  if (role === 'predicate') return 'role-core';
  if (role === 'topic' || role === 'subject' || role === 'object') return 'role-main';
  if (role === 'describes' || role === 'of') return 'role-describes';
  return '';
}

/**
 * One line's sentence card in the transcript (B, or the line's ⓘ), which holds the video paused while it is open and
 * lets it play on when it closes (B again, Esc, ×; `pauseHold.ts`, the same as the word popup): its type and politeness, its phrases with their
 * roles and a few words of English, the notes, and the grammar patterns it uses (each opens its refresher under the
 * card), as on Study's Breakdown page; with the
 * video's own English for the line when it has an English track, else the local AI's (✦, when it is on in Settings;
 * breakdown.md 5 Q6). `song` adds the notes about sung readings.
 */
export function LineCard({ line, english, song }: { line: SentenceBreakdown; english: string | null; song?: boolean }) {
  const cards = useMemo(() => sentenceCards(line.pieces, { song, phrases: line.phrases }), [line, song]);
  const patterns = useMemo(() => linePatterns(line.pieces), [line]);
  const [open, setOpen] = useState<GrammarPattern | null>(null);
  const ai = useAiTranslation(line, !english && cards.length > 0);
  // The card is open as long as it is mounted; one replaced by another's lets go and takes hold again at once.
  useEffect(() => {
    holdPause('card');
    return () => releasePause('card', true);
  }, []);
  if (cards.length === 0) return null;

  return (
    <div className="line-card" lang="en">
      <p className="line-card-type">{cards.map((c) => c.type.label).join(' · ')}</p>
      {english && <p className="line-card-english" title="From the video's English subtitles">“{english}”</p>}
      {ai.status === 'working' && <p className="line-card-ai">✦ Translating on this PC…</p>}
      {ai.status === 'done' && (
        <p className="line-card-english" title="Translated by the AI on this PC; it may be wrong">
          <span className="line-card-ai-mark">✦</span> “{ai.translation}”
        </p>
      )}
      {ai.status === 'problem' && ai.answer.problem !== 'off' && <p className="line-card-ai">✦ {CARD_PROBLEM_TEXT[ai.answer.problem]}</p>}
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
    </div>
  );
}
