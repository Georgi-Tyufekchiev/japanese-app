import { getPattern } from '@/utils/grammarPatterns';
import { ANSWERING, QUESTION_WORDS, QWORD_PARTICLES, QWORD_TABLE, QWORD_TABLE_NOTE, STATEMENT_TO_QUESTION, WAYS_TO_ASK } from '@/utils/questions';
import { stripRuby } from '@/utils/ruby';

import { speakJapanese } from '../../speech';
import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { navigate } from '../nav';
import { readingText } from './ExampleList';
import { forPattern, forProbe, ReferencePane, ReferenceRow } from './ReferencePane';
import { GrammarIndex } from './Index';
import { TableScroll } from './TableScroll';
import { usePicked } from './session';

/** What the pane shows: a question word, a way to ask, the か / も / でも table, the statement → question pairs or answering. */
type Pick = `word:${string}` | `way:${string}` | 'table' | 'pairs' | 'answers';

/**
 * Making questions (KanjiApp's reference page, docs/rules.md 12): the question words and the ways to ask in a list, the
 * chosen one beside it with its note, an example, its grammar point and real sentences (the corpus, then the lines the
 * learner saved); the question word + か / も / でも table, statements turned into questions, and answering.
 */
export function Questions() {
  const [picked, setPicked] = usePicked<Pick>('questions', `word:${QUESTION_WORDS[0].text}`);
  const word = QUESTION_WORDS.find((w) => `word:${w.text}` === picked);
  const way = WAYS_TO_ASK.find((w) => `way:${w.head}` === picked);
  return (
    <div className="grammar-layout">
      <GrammarIndex name="questions">
          <div>
            <h3 className="eyebrow grammar-group">Question words</h3>
            {QUESTION_WORDS.map((w) => (
              <ReferenceRow key={w.text} active={picked === `word:${w.text}`} onPick={() => setPicked(`word:${w.text}`)} title={w.text} meaning={w.meaning} patternId={w.patternId} />
            ))}
          </div>
          <div>
            <h3 className="eyebrow grammar-group">Ways to ask</h3>
            {WAYS_TO_ASK.map((w) => (
              <ReferenceRow key={w.head} active={picked === `way:${w.head}`} onPick={() => setPicked(`way:${w.head}`)} title={w.head} meaning={w.meaning} patternId={w.patternId} />
            ))}
          </div>
          <div>
            <h3 className="eyebrow grammar-group">Overviews</h3>
            <ReferenceRow active={picked === 'table'} onPick={() => setPicked('table')} title="か・も・でも" meaning="Some-, no-, any-" />
            <ReferenceRow active={picked === 'pairs'} onPick={() => setPicked('pairs')} title="Statement → question" meaning="How each is made" />
            <ReferenceRow active={picked === 'answers'} onPick={() => setPicked('answers')} title="Answering" meaning="はい, いいえ, そうです" />
          </div>
      </GrammarIndex>
      {word ? (
        <ReferencePane
          key={picked}
          head={word.text}
          reading={word.reading}
          meaning={word.meaning}
          note={word.note}
          example={word.example}
          patternId={word.patternId}
          load={() => forProbe(word.probe)}
        />
      ) : way ? (
        <ReferencePane
          key={picked}
          head={way.head}
          reading={way.reading}
          meaning={way.meaning}
          note={way.note}
          example={way.example}
          patternId={way.patternId}
          load={() => forPattern(way.patternId)}
        />
      ) : picked === 'table' ? (
        <ParticleTable />
      ) : picked === 'answers' ? (
        <Answers />
      ) : (
        <Pairs />
      )}
    </div>
  );
}

function Pairs() {
  return (
    <article className="grammar-pane">
      <h2 className="grammar-title">A statement into a question</h2>
      <ul className="grammar-rows">
        {STATEMENT_TO_QUESTION.map((pair) => (
          <li key={pair.question}>
            <p className="grammar-pair-statement" lang="ja">
              <RubyText text={pair.statement} />
            </p>
            <p className="say-line" lang="ja">
              <span className="grammar-sentence">
                → <RubyText text={pair.question} />
              </span>
              <SpeakButton text={readingText(pair.question)} />
            </p>
            <p className="muted">
              <RubyText text={pair.how} />{' '}
              <button type="button" className="grammar-break" onClick={() => navigate({ section: 'grammar', patternId: pair.patternId })}>
                {stripRuby(getPattern(pair.patternId)?.title ?? pair.patternId)} →
              </button>
            </p>
          </li>
        ))}
      </ul>
    </article>
  );
}

/** The question words with か (some-), も (no-, with a negative) and でも (any-); a click says the form. */
function ParticleTable() {
  return (
    <article className="grammar-pane">
      <h2 className="grammar-title">Question word + か・も・でも</h2>
      <TableScroll label="Question word forms">
        <table className="kosoado-table">
        <thead>
          <tr>
            {QWORD_PARTICLES.map(({ key, head, meaning, patternId }) => (
              <th key={key}>
                {patternId ? (
                  <button className="kosoado-head qword-head-link" lang="ja" onClick={() => navigate({ section: 'grammar', patternId })}>
                    {head} →
                  </button>
                ) : (
                  <span className="kosoado-head" lang="ja">
                    {head}
                  </span>
                )}
                <span className="muted">{meaning}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {QWORD_TABLE.map((row) => (
            <tr key={row.word}>
              {QWORD_PARTICLES.map((column) => {
                const form = row.forms[column.key];
                return (
                  <td key={column.key}>
                    <button className="kosoado-cell" onClick={() => void speakJapanese(readingText(form.ja))}>
                      <span lang="ja">
                        <RubyText text={form.ja} />
                      </span>
                      <span className="muted">{form.en}</span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      </TableScroll>
      <p className="muted">
        <RubyText text={QWORD_TABLE_NOTE} />
      </p>
    </article>
  );
}

/** Answering: はい / いいえ, そうです, a question word, a negative question. */
function Answers() {
  return (
    <article className="grammar-pane">
      <h2 className="grammar-title">Answering</h2>
      <ul className="grammar-rows">
        {ANSWERING.map((item) => (
          <li key={item.question}>
            <p className="say-line grammar-pair-statement" lang="ja">
              <RubyText text={item.question} />
              <SpeakButton text={readingText(item.question)} />
            </p>
            {item.answers.map((answer) => (
              <p key={answer} className="say-line" lang="ja">
                <span className="grammar-sentence">
                  → <RubyText text={answer} />
                </span>
                <SpeakButton text={readingText(answer)} />
              </p>
            ))}
            <p className="muted">
              <RubyText text={item.how} />
            </p>
          </li>
        ))}
      </ul>
    </article>
  );
}
