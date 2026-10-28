import { useState } from 'react';

import { splitForm, type ConjugatedForm } from '@/utils/conjugation';

import { SpeakButton } from './SpeakButton';

/**
 * A verb's or adjective's forms, as KanjiApp's ConjugationTable: the basic ones first, the rest behind "More forms".
 * The part that stays like the dictionary word is plain and the ending coloured (書 + かない); forms that break their
 * group's rule are amber and tagged.
 */
export function ConjugationTable({
  forms,
  base,
  kana,
}: {
  forms: ConjugatedForm[];
  /** The dictionary word, to tell the unchanged stem from the ending. */
  base: { written: string; reading: string };
  /** Show the forms in kana (words usually written in kana, like わかる). */
  kana: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const more = forms.filter((f) => !f.basic).length;
  const shown = expanded ? forms : forms.filter((f) => f.basic);
  return (
    <div className="forms">
      <table>
        <tbody>
          {shown.map((form) => {
            const { stem, ending } = splitForm(kana ? base.reading : base.written, kana ? form.reading : form.written);
            return (
              <tr key={form.key}>
                <th scope="row">
                  {form.label}
                  {form.irregular && <span className="irregular"> irregular</span>}
                  <span className="muted">{form.meaning}</span>
                </th>
                <td lang="ja">
                  <span className="form-written">
                    {stem}
                    <span className={form.irregular ? 'ending irregular' : 'ending'}>{ending}</span>
                  </span>
                  {!kana && form.reading !== form.written && <span className="muted form-reading">{form.reading}</span>}
                </td>
                <td>
                  <SpeakButton text={form.reading} label={`Say ${form.label}: ${form.reading}`} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {more > 0 && (
        <button className="link" onClick={() => setExpanded((e) => !e)}>
          {expanded ? 'Fewer forms' : `More forms (${more}) · for later`}
        </button>
      )}
    </div>
  );
}
