import { useCallback, useState } from 'react';

import { getClozeDrill, getDrillSettings, getListeningDrill, getReadingDrill } from '@/services/db/drills';
import type { ClozeItem, DrillDifficulty, ListeningItem, ReadingItem } from '@/types/review';
import { NUMBER_KINDS, numberQuiz, type NumberKind } from '@/utils/numbers';
import { MASK, maskKanji } from '@/utils/reviewPrompt';

import { speakJapanese } from '../../speech';
import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { WordRuby } from '../../ui/WordRuby';
import { ChoiceDrill, type ChoiceQuestion } from './ChoiceDrill';

/** Questions per round, as on the phone. */
const ROUND = 10;
/** The listening drill's slower replay. */
const SLOW = 0.7;

export type DrillId = 'reading' | 'listening' | 'cloze' | 'numbers';

/** "静か" -> "静かな": a な-adjective is shown in the form to learn (CLAUDE.md, Words tab). */
const withNa = (text: string, conjugation: string | null) => (conjugation === 'adj-na' ? `${text}な` : text);

const Na = ({ conjugation }: { conjugation: string | null }) => (conjugation === 'adj-na' ? <span className="na">な</span> : null);

/** Reading: a word in kanji you have started; choose how it is read. The meaning helps except on Hard. */
function readingQuestion(item: ReadingItem, difficulty: DrillDifficulty): ChoiceQuestion {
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
        {(difficulty !== 'hard' || answered) && <p className="drill-meaning">{word.meaning}</p>}
      </>
    ),
    choices: item.choices.map((reading) => ({ key: reading, label: withNa(reading, word.conjugation) })),
    answer: word.reading,
    missLabel: `${withNa(word.word, word.conjugation)}（${word.reading}）`,
    speakOnAnswer: word.reading,
  };
}

/** Listening: the word is spoken (slower on request); choose it among four written words. */
function listeningQuestion(item: ListeningItem, difficulty: DrillDifficulty): ChoiceQuestion {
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
      detail: (answered) => (answered ? choice.reading : difficulty === 'easy' ? choice.meaning : null),
    })),
    answer: String(word.id),
    missLabel: `${withNa(word.word, word.conjugation)}（${word.reading}）`,
    speakOnShow: word.reading,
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
  };
}

const settingsDifficulty = async () => (await getDrillSettings()).difficulty;

export function ReadingDrill({ onExit }: { onExit: () => void }) {
  const load = useCallback(async () => {
    const difficulty = await settingsDifficulty();
    return (await getReadingDrill(ROUND, difficulty)).map((item) => readingQuestion(item, difficulty));
  }, []);
  return (
    <ChoiceDrill
      title="Reading"
      accent="indigo"
      choiceStyle="kana"
      load={load}
      emptyText="Reading questions use words made of kanji you have started. Review some kanji first, then come back."
      onExit={onExit}
    />
  );
}

export function ListeningDrill({ onExit }: { onExit: () => void }) {
  const load = useCallback(async () => {
    const difficulty = await settingsDifficulty();
    return (await getListeningDrill(ROUND, difficulty)).map((item) => listeningQuestion(item, difficulty));
  }, []);
  return (
    <ChoiceDrill
      title="Listening"
      accent="indigo"
      choiceStyle="word"
      load={load}
      emptyText="Listening questions use words made of kanji you have started. Review some kanji first, then come back."
      onExit={onExit}
    />
  );
}

export function ClozeDrill({ onExit }: { onExit: () => void }) {
  const load = useCallback(async () => (await getClozeDrill(ROUND, await settingsDifficulty())).map(clozeQuestion), []);
  return (
    <ChoiceDrill
      title="Cloze"
      accent="sage"
      choiceStyle="kanji"
      load={load}
      emptyText="Cloze questions use kanji you have started writing. Review some kanji first, then come back."
      onExit={onExit}
    />
  );
}

/** Counters, time, dates and prices with typical slips as the wrong answers; the rule shows after answering. */
export function NumbersDrill({ onExit }: { onExit: () => void }) {
  const [kinds, setKinds] = useState<NumberKind[]>(NUMBER_KINDS.map((k) => k.kind));
  const load = useCallback(
    async (): Promise<ChoiceQuestion[]> =>
      numberQuiz(kinds, ROUND).map((q, i) => ({
        id: `${i}:${q.prompt}`,
        ask: 'How is it read?',
        prompt: () => (
          <>
            <p className="drill-word">{q.prompt}</p>
            <p className="drill-meaning">{q.hint}</p>
          </>
        ),
        choices: q.choices.map((choice) => ({ key: choice, label: choice })),
        answer: q.answer,
        accepted: q.accepted,
        missLabel: `${q.prompt}（${q.answer}）`,
        speakOnAnswer: q.answer,
        explain: <p>{q.explain}</p>,
      })),
    [kinds],
  );
  const toggle = (kind: NumberKind) =>
    setKinds((current) => (current.includes(kind) ? (current.length > 1 ? current.filter((k) => k !== kind) : current) : [...current, kind]));
  return (
    <ChoiceDrill
      title="Numbers"
      accent="amber"
      choiceStyle="kana"
      load={load}
      emptyText="Pick at least one kind of question."
      onExit={onExit}
      toolbar={
        <div className="drill-toolbar">
          {NUMBER_KINDS.map(({ kind, label }) => (
            <button key={kind} className={`toggle-chip${kinds.includes(kind) ? ' on' : ''}`} aria-pressed={kinds.includes(kind)} onClick={() => toggle(kind)}>
              {label}
            </button>
          ))}
        </div>
      }
    />
  );
}
