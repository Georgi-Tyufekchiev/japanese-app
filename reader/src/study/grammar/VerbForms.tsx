import { useEffect, useState } from 'react';

import { getLearnerVerbs } from '@/services/db/words';
import type { Word } from '@/types/kanji';
import { type ConjugatedForm, splitForm, WORD_GROUP_LABELS, wordGroup } from '@/utils/conjugation';
import { usuallyKana } from '@/utils/grammarNotes';
import { getPattern } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';
import { MODEL_VERBS, VERB_FORM_ROWS, VERB_GROUPS, verbFormCells, type TableVerb } from '@/utils/verbForms';

import { speakJapanese } from '../../speech';
import { navigate } from '../nav';
import { TableScroll } from './TableScroll';
import './verbForms.css';

const tableVerb = (word: Word): TableVerb => ({ written: word.word, reading: word.reading, code: word.conjugation ?? '' });

/** Each model verb's forms, in `VERB_FORM_ROWS` order (every model verb conjugates). */
const MODEL_CELLS = MODEL_VERBS.map((verb) => verbFormCells(verb) ?? []);

/**
 * Verb forms (KanjiApp's reference page, utils/verbForms.ts): the main forms of the three groups' model verbs side by
 * side, built by utils/conjugation.ts, and one of the learner's own verbs in the last column. A row's name opens its
 * grammar point; a click on a form says it.
 */
export function VerbForms() {
  const [verbs, setVerbs] = useState<Word[]>([]);
  const [mine, setMine] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    void getLearnerVerbs(200)
      .then((found) => {
        if (!active) return;
        const shown = found.filter((w) => w.conjugation !== null && verbFormCells(tableVerb(w)) !== null);
        setVerbs(shown);
        setMine(shown[0]?.id ?? null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const myVerb = verbs.find((w) => w.id === mine);
  const myCells = myVerb ? verbFormCells(tableVerb(myVerb)) : null;
  const myKana = myVerb ? usuallyKana(myVerb.senses) : false;
  const myGroup = myVerb ? wordGroup(myVerb.conjugation) : null;

  return (
    <div className="verb-forms">
      <TableScroll label="Verb forms" tall>
        <table className="kosoado-table verb-forms-table">
          <thead>
            <tr>
              <th />
              {VERB_GROUPS.map((group) => (
                <th key={group.title} colSpan={group.verbs.length} className="verb-group">
                  {group.title}
                </th>
              ))}
              {myVerb && <th className="verb-group">Your verb</th>}
            </tr>
            <tr>
              <th />
              {MODEL_VERBS.map((verb) => (
                <th key={verb.written}>
                  <span className="kosoado-head" lang="ja">
                    {verb.written}
                  </span>
                  <span className="muted">
                    {verb.reading !== verb.written ? `${verb.reading} · ` : ''}
                    {verb.meaning}
                  </span>
                </th>
              ))}
              {myVerb && (
                <th>
                  <select value={String(mine)} aria-label="Your verb" onChange={(e) => setMine(Number(e.target.value))} className="verb-pick" lang="ja">
                    {verbs.map((w) => (
                      <option key={w.id} value={w.id}>
                        {usuallyKana(w.senses) ? w.reading : `${w.word}（${w.reading}）`}
                      </option>
                    ))}
                  </select>
                  <span className="muted">
                    {myGroup ? `${WORD_GROUP_LABELS[myGroup]} · ` : ''}
                    {myVerb.meaning}
                  </span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {VERB_FORM_ROWS.map((row, index) => {
              const pattern = row.patternId ? getPattern(row.patternId) : undefined;
              return (
                <tr key={row.key}>
                  <th scope="row">
                    {pattern ? (
                      <button className="link kosoado-label" lang="ja" onClick={() => navigate({ section: 'grammar', patternId: pattern.id })} title={stripRuby(pattern.title)}>
                        {row.name} →
                      </button>
                    ) : (
                      <span className="kosoado-label" lang="ja">
                        {row.name}
                      </span>
                    )}
                    <span className="muted kosoado-note">{MODEL_CELLS[0][index]?.meaning}</span>
                  </th>
                  {MODEL_VERBS.map((verb, v) => (
                    <td key={verb.written}>
                      <FormCell form={MODEL_CELLS[v][index]} base={verb} kana={false} />
                    </td>
                  ))}
                  {myVerb && myCells && (
                    <td>
                      <FormCell form={myCells[index]} base={tableVerb(myVerb)} kana={myKana} />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableScroll>
    </div>
  );
}

/** A form: the unchanged part plain, the ending coloured (amber when it breaks the group's rule), the reading under it. */
function FormCell({ form, base, kana }: { form: ConjugatedForm | undefined; base: TableVerb; kana: boolean }) {
  if (!form) return null;
  const shown = kana ? form.reading : form.written;
  const { stem, ending } = splitForm(kana ? base.reading : base.written, shown);
  return (
    <button className="kosoado-cell" onClick={() => void speakJapanese(form.reading)} aria-label={`Say ${form.reading}`}>
      <span lang="ja">
        {stem}
        <span className={form.irregular ? 'verb-ending irregular' : 'verb-ending'}>{ending}</span>
      </span>
      {!kana && form.reading !== form.written && (
        <span className="muted" lang="ja">
          {form.reading}
        </span>
      )}
    </button>
  );
}
