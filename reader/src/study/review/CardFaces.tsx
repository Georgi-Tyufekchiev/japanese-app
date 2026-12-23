import type { CardExample } from '@/services/db/cardExample';
import { READING_TYPE_LABELS, leitnerName } from '@/types/kanji';
import type { CardStyle, Flashcard } from '@/types/review';
import { contextParts } from '@/utils/contextCard';
import { AI_EXAMPLE_LABEL, isAiExample } from '@/utils/exampleRanking';
import { cardWords } from '@/utils/exampleWords';
import { wordBadges } from '@/utils/grammarNotes';
import { cardGrammar } from '@/utils/cardGrammar';
import { wordType } from '@/utils/partOfSpeech';
import { parseRubyText, rubySpokenText } from '@/utils/ruby';
import { isAiTranslation, savedLineSource } from '@/utils/savedLines';
import { politeVerb } from '@/utils/wordReview';

import { PitchAccent } from '../../ui/PitchAccent';
import { RubyText } from '../../ui/RubyText';
import { SentenceRuby } from '../../ui/SentenceRuby';
import { SpeakButton } from '../../ui/SpeakButton';
import { Linker, WordRuby } from '../../ui/WordRuby';
import type { CardDetails } from './cardDetails';
import { CardGrammar } from './CardGrammar';

/** The PC has room for more than the phone's back (docs/pc-reader.md 4.9). */
const WORDS_ON_KANJI_CARD = 5;
const SENSES_ON_WORD_CARD = 5;

/** What to recall, under the front. */
export function frontQuestion(card: Flashcard, style: CardStyle): string {
  if (style === 'listen') return 'Listen, then recall what it means.';
  if (style === 'produce') return 'How do you say this in Japanese?';
  if (style === 'context') return 'Recall the reading and meaning of the marked word, as used in this line.';
  return `Recall the ${card.kind === 'kanji' ? 'readings and meaning' : 'reading and meaning'}.`;
}

/**
 * The front, as in KanjiApp: read (the kanji or word; furigana as a hint on F, or always with "Reading on card
 * fronts"), listen (only the sound, P to hear it again), produce (only the meaning) or context (the line the word was
 * saved from, the word marked; read until the line has loaded). Hints don't change the rating.
 */
export function CardFront({
  card,
  style,
  spoken,
  showReading,
  politeVerbs,
  example = null,
}: {
  card: Flashcard;
  style: CardStyle;
  spoken: string | null;
  showReading: boolean;
  politeVerbs: boolean;
  /** The card's example (cardDetails), for a context card's saved line. */
  example?: CardExample | null;
}) {
  const saved = style === 'context' && card.kind === 'word' ? example?.saved : undefined;
  const polite =
    politeVerbs && card.kind === 'word' && card.reading
      ? politeVerb({ word: card.label, reading: card.reading, conjugation: card.conjugation, furigana: card.furigana })
      : null;
  const tag = [
    card.kind === 'kanji' ? 'Kanji' : 'Word',
    style === 'listen' ? 'by ear' : style === 'produce' ? 'in Japanese' : saved ? 'in context' : null,
    card.isNew ? 'New' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  if (saved && example) {
    return (
      <div className="card-front">
        <p className="card-tag">{tag}</p>
        <p className="card-context" lang="ja">
          {contextParts(saved.text, example.pieces, card.refId, [card.label, card.written ?? null, card.reading]).map((part, i) =>
            part.target ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>,
          )}
        </p>
        <p className="card-context-source muted">{savedLineSource(saved)}</p>
      </div>
    );
  }

  return (
    <div className="card-front">
      <p className={`card-tag${card.isNew ? ' new' : ''}`}>{tag}</p>
      {style === 'listen' && spoken ? (
        <SpeakButton text={spoken} label="Hear the word again (P)" large />
      ) : style === 'produce' ? (
        <p className="card-produce">{card.meaning ?? card.label}</p>
      ) : card.kind === 'word' && showReading && (polite?.furigana ?? card.furigana).length > 0 ? (
        <WordRuby
          className="card-word"
          segments={polite?.furigana ?? card.furigana}
          conjugation={polite ? null : card.conjugation}
        />
      ) : (
        <p className={card.kind === 'kanji' ? 'card-kanji' : 'card-word'} lang="ja">
          {polite?.written ?? card.label}
          {!polite && <Linker conjugation={card.conjugation} />}
        </p>
      )}
      {card.kind === 'kanji' && showReading && spoken && (
        <p className="card-front-reading" lang="ja">
          {/* Dictionary notation as on the back: ひと- -> ひと〜, ひと.つ -> ひと・つ */}
          {spoken.replace(/-/g, '〜').replace(/\./g, '・')}
        </p>
      )}
    </div>
  );
}

/** `hideNote`: the note is in the slipping strip above, to edit. */
export function CardBack({ details, politeVerbs, hideNote = false }: { details: CardDetails; politeVerbs: boolean; hideNote?: boolean }) {
  return details.kind === 'kanji' ? (
    <KanjiBack details={details} hideNote={hideNote} />
  ) : (
    <WordBack details={details} politeVerbs={politeVerbs} hideNote={hideNote} />
  );
}

function KanjiBack({ details, hideNote }: { details: Extract<CardDetails, { kind: 'kanji' }>; hideNote: boolean }) {
  const { kanji, sentences } = details;
  const words = cardWords(kanji.words, kanji.literal, WORDS_ON_KANJI_CARD);
  return (
    <div className="card-back">
      <div className="card-back-main">
        <p className="card-meaning">{kanji.meanings.slice(0, 4).join(', ')}</p>
        {kanji.note && !hideNote && <p className="card-note">{kanji.note}</p>}
        <ReadingLine label={READING_TYPE_LABELS.on} readings={kanji.onyomi} kind="on" />
        <ReadingLine label={READING_TYPE_LABELS.kun} readings={kanji.kunyomi} kind="kun" />
        <p className="muted">
          <span className="chip" style={{ background: `var(--box-${kanji.leitnerBox ?? 'new'})` }}>
            {leitnerName(kanji.leitnerBox)}
          </span>{' '}
          {kanji.jlpt ? `N${kanji.jlpt} · ` : ''}
          {kanji.strokeCount} strokes
        </p>
      </div>
      <div className="card-back-side">
        {words.length > 0 && (
          <section>
            <h3 className="section-title">Words</h3>
            <ul className="card-list">
              {words.map((word) => (
                <li key={word.id}>
                  <WordRuby segments={word.furigana} conjugation={word.conjugation} className="card-list-word" />
                  <span className="muted">{word.meaning}</span>
                  <SpeakButton text={word.reading} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {sentences.length > 0 && (
          <section>
            <h3 className="section-title">My sentences</h3>
            {sentences.slice(0, 2).map((sentence) => {
              const segments = parseRubyText(sentence.text);
              return (
                <div key={sentence.id} className="card-sentence">
                  <div>
                    <RubyText segments={segments} className="card-sentence-ja" />
                    {sentence.translation && <p className="muted">{sentence.translation}</p>}
                  </div>
                  <SpeakButton text={rubySpokenText(segments)} label="Read the sentence aloud" />
                </div>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}

function WordBack({
  details,
  politeVerbs,
  hideNote,
}: {
  details: Extract<CardDetails, { kind: 'word' }>;
  politeVerbs: boolean;
  hideNote: boolean;
}) {
  const { word, example } = details;
  const polite = politeVerbs ? politeVerb(word) : null;
  const sentence = example?.sentence ?? word.sentences[0];
  const type = wordType(word.senses, word.conjugation);
  const badges = wordBadges(word);
  const grammar = cardGrammar(word);
  return (
    <div className="card-back">
      <div className="card-back-main">
        <p className="card-headword">
          <WordRuby segments={(polite ?? word).furigana} conjugation={polite ? null : word.conjugation} />
          <SpeakButton text={(polite ?? word).reading} />
        </p>
        <PitchAccent reading={word.reading} accents={word.pitch} />
        {(type || badges.length > 0) && (
          <p className="card-type">
            {type && <span className="muted">{type}</span>}
            {badges.map((badge) => (
              <span key={badge.label} className="badge">
                ✦ {badge.label}
              </span>
            ))}
          </p>
        )}
        <ol className="card-senses">
          {word.senses.slice(0, SENSES_ON_WORD_CARD).map((sense, index) => (
            <li key={index}>{sense.glosses.join('; ')}</li>
          ))}
        </ol>
        {word.note && !hideNote && <p className="card-note">{word.note}</p>}
      </div>
      <div className="card-back-side">
        {grammar && <CardGrammar grammar={grammar} />}
        {word.kanji.length > 0 && (
          <section>
            <h3 className="section-title">Kanji</h3>
            <div className="card-kanji-chips">
              {word.kanji.map((k) => (
                <span key={k.id} className="card-kanji-chip" style={{ borderColor: `var(--box-${k.leitnerBox ?? 'new'})` }}>
                  <span lang="ja">{k.literal}</span>
                  <span className="muted">{k.meanings[0] ?? ''}</span>
                </span>
              ))}
            </div>
          </section>
        )}
        {sentence && (
          <section>
            <h3 className="section-title">Example</h3>
            <div className="card-sentence">
              <div>
                {example ? (
                  <SentenceRuby pieces={example.pieces} className="card-sentence-ja" />
                ) : (
                  <p className="card-sentence-ja" lang="ja">
                    {sentence.japanese}
                  </p>
                )}
                <p
                  className="muted"
                  title={
                    isAiTranslation(example?.saved?.translationBy)
                      ? 'Translated by the AI on this PC; it may be wrong'
                      : isAiExample(sentence.flags)
                        ? AI_EXAMPLE_LABEL
                        : undefined
                  }
                >
                  {(isAiTranslation(example?.saved?.translationBy) || isAiExample(sentence.flags)) && <span className="ai-mark">✦ </span>}
                  {sentence.english}
                </p>
              </div>
              <SpeakButton text={sentence.japanese} label="Read the sentence aloud" />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function ReadingLine({ label, readings, kind }: { label: string; readings: string[]; kind: 'on' | 'kun' }) {
  if (readings.length === 0) return null;
  return (
    <p className="card-reading">
      <span className="muted">{label}</span>
      <span lang="ja" className={`reading-${kind}`}>
        {readings.map((r) => r.replace(/-/g, '〜').replace('.', '・')).join('、')}
      </span>
      <SpeakButton text={readings[0]} />
    </p>
  );
}
