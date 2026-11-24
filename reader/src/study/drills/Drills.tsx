import { useCallback, useState } from 'react';

import { getClozeDrill, getListeningDrill, getReadingDrill } from '@/services/db/drills';
import { getDrillRequest } from '@/services/db/practice';
import type { PracticeLogFormat } from '@/types/practice';
import type { ClozeItem, DrillRequest, ListeningItem, PracticeSource, ReadingItem } from '@/types/review';
import { MASK, maskKanji } from '@/utils/reviewPrompt';

import { speakJapanese } from '../../speech';
import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { WordRuby } from '../../ui/WordRuby';
import { ChoiceDrill, type ChoiceQuestion } from './ChoiceDrill';
import { emptyDrillText } from './practiceWrites';

/** Questions per round, as on the phone. */
const ROUND = 10;
/** The listening drill's slower replay. */
const SLOW = 0.7;

export type DrillId = 'reading' | 'listening' | 'cloze';

/** "静か" -> "静かな": a な-adjective is shown in the form to learn (CLAUDE.md, Words tab). */
const withNa = (text: string, conjugation: string | null) => (conjugation === 'adj-na' ? `${text}な` : text);

const Na = ({ conjugation }: { conjugation: string | null }) => (conjugation === 'adj-na' ? <span className="na">な</span> : null);

/**
 * Reading: a word in kanji you have started; choose how it is read. The meaning helps unless the word's kanji are
 * Strong or Mastered (the item's level, from its weakest kanji's box).
 */
function readingQuestion(item: ReadingItem): ChoiceQuestion {
  const { word } = item;
  return {
    id: String(word.id),
    ask: 'How is this word read?',
    prompt: (answered) => (
      <>
        {answered ? (
          <div className="drill-word-row">
            <WordRuby segments={word.furigana} conjugation={word.conjugation} className="drill-word" />
            <SpeakButton text={word.reading} large />
          </div>
        ) : (
          <p className="drill-word">
            {word.word}
            <Na conjugation={word.conjugation} />
          </p>
        )}
        {(item.level !== 'hard' || answered) && <p className="drill-meaning">{word.meaning}</p>}
      </>
    ),
    choices: item.choices.map((reading) => ({ key: reading, label: item.choicesNa ? withNa(reading, word.conjugation) : reading })),
    answer: word.reading,
    missLabel: `${withNa(word.word, word.conjugation)}（${word.reading}）`,
    speakOnAnswer: word.reading,
    practice: { format: 'reading', item },
  };
}

/** Listening: the word is spoken (slower on request); choose it among four written words. */
function listeningQuestion(item: ListeningItem): ChoiceQuestion {
  const { word } = item;
  return {
    id: String(word.id),
    ask: 'Which word did you hear?',
    prompt: (answered) => (
      <>
        <div className="drill-listen">
          <button className="button outline" onClick={() => void speakJapanese(word.reading)}>
            Play again <kbd>P</kbd>
          </button>
          <button className="button outline" onClick={() => void speakJapanese(word.reading, { slower: SLOW })}>
            Slower
          </button>
        </div>
        {answered ? (
          <>
            <WordRuby segments={word.furigana} conjugation={word.conjugation} className="drill-word" />
            <p className="drill-meaning">{word.meaning}</p>
          </>
        ) : (
          <p className="drill-ear" aria-hidden="true">
            ♪
          </p>
        )}
      </>
    ),
    choices: item.choices.map((choice) => ({
      key: String(choice.id),
      label: withNa(choice.word, choice.conjugation),
      detail: (answered) => (answered ? choice.reading : item.level === 'easy' ? choice.meaning : null),
    })),
    answer: String(word.id),
    missLabel: `${withNa(word.word, word.conjugation)}（${word.reading}）`,
    speakOnShow: word.reading,
    practice: { format: 'listening', item },
  };
}

/** Cloze: a word or a short example sentence with one kanji hidden; choose the kanji that fills the gap. */
function clozeQuestion(item: ClozeItem): ChoiceQuestion {
  const target = item.target.literal;
  const masked = (answered: boolean) => (answered ? item.word.furigana : maskKanji(item.word.furigana, target));
  return {
    id: `${item.word.id}:${target}`,
    ask: 'Which kanji fills the gap?',
    prompt: (answered) => (
      <>
        {item.sentence ? (
          <>
            <p className="drill-sentence">
              {answered
                ? item.sentence.masked.split(MASK).join(target)
                : item.sentence.masked.split(MASK).flatMap((part, i) =>
                    i === 0
                      ? [part]
                      : [
                          <span key={i} className="drill-gap">
                            {MASK}
                          </span>,
                          part,
                        ],
                  )}
            </p>
            <p className="drill-meaning">{item.sentence.english}</p>
            <p className="drill-cloze-word">
              <RubyText segments={masked(answered)} /> <span className="muted">{item.word.meaning}</span>
            </p>
          </>
        ) : (
          <>
            <RubyText segments={masked(answered)} className="drill-word" />
            <p className="drill-meaning">{item.word.meaning}</p>
          </>
        )}
        {answered && (
          <p className="drill-target muted">
            <span className="drill-target-kanji">{target}</span> {item.target.meanings.slice(0, 3).join(', ')}
          </p>
        )}
      </>
    ),
    choices: item.choices.map((choice) => ({ key: choice, label: choice })),
    answer: target,
    missLabel: target,
    speakOnAnswer: item.word.reading,
    practice: { format: 'cloze', item },
  };
}

/**
 * A round of one format from the learner's practice source (the Practice sheet's, shared with the phone), the words
 * missed lately first, then the weakest; each item's level comes from its kanji's boxes.
 */
function useDrillRound<T>(
  format: PracticeLogFormat,
  pick: (request: DrillRequest) => Promise<T[]>,
  question: (item: T) => ChoiceQuestion,
): { load: () => Promise<ChoiceQuestion[]>; emptyText: string } {
  const [source, setSource] = useState<PracticeSource | null>(null);
  const load = useCallback(async () => {
    const request = await getDrillRequest(format, ROUND);
    setSource(request.source);
    return (await pick(request)).map(question);
  }, [format, pick, question]);
  return { load, emptyText: emptyDrillText(source) };
}

export function ReadingDrill({ onExit }: { onExit: () => void }) {
  const { load, emptyText } = useDrillRound('reading', getReadingDrill, readingQuestion);
  return <ChoiceDrill title="Readings" accent="indigo" choiceStyle="kana" load={load} emptyText={emptyText} onExit={onExit} />;
}

export function ListeningDrill({ onExit }: { onExit: () => void }) {
  const { load, emptyText } = useDrillRound('listening', getListeningDrill, listeningQuestion);
  return <ChoiceDrill title="Listening" accent="indigo" choiceStyle="word" load={load} emptyText={emptyText} onExit={onExit} />;
}

export function ClozeDrill({ onExit }: { onExit: () => void }) {
  const { load, emptyText } = useDrillRound('cloze', getClozeDrill, clozeQuestion);
  return <ChoiceDrill title="Fill the gap" accent="sage" choiceStyle="kanji" load={load} emptyText={emptyText} onExit={onExit} />;
}
