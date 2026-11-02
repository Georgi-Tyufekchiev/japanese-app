import { useMemo } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import { findPattern, GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';
import { sentenceCards, type PhraseRole } from '@/utils/sentenceCard';

import { PROBLEM_TEXT } from '../ai/translate';
import { useAiTranslation } from '../ai/useAiTranslation';

function roleClass(role: PhraseRole): string {
  if (role === 'predicate') return 'role-core';
  if (role === 'topic' || role === 'subject' || role === 'object') return 'role-main';
  if (role === 'describes' || role === 'of') return 'role-describes';
  return '';
}

/**
 * One line's sentence card in the transcript (B, or the line's ⓘ): its type and politeness, its phrases with their
 * roles and a few words of English, the notes, and the grammar patterns it uses, as on Study's Breakdown page; with the
 * video's own English for the line when it has an English track, else the local AI's (✦, when it is on in Settings;
 * pc-reader.md 6.9 Q6). `song` adds the notes about sung readings.
 */
export function LineCard({ line, english, song }: { line: SentenceBreakdown; english: string | null; song?: boolean }) {
  const cards = useMemo(() => sentenceCards(line.pieces, { song }), [line, song]);
  const patterns = useMemo(() => GRAMMAR_PATTERNS.filter((p) => findPattern(p, line.pieces).length > 0), [line]);
  const ai = useAiTranslation(line, !english && cards.length > 0);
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
      {ai.status === 'problem' && ai.answer.problem !== 'off' && <p className="line-card-ai">✦ {PROBLEM_TEXT[ai.answer.problem]}</p>}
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
      {patterns.length > 0 && (
        <p className="line-card-grammar">
          <span className="line-card-label">Grammar</span>
          {patterns.map((p) => (
            <span key={p.id} className="line-pattern" title={p.meaning}>
              <span lang="ja">{p.title}</span> {p.meaning}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
