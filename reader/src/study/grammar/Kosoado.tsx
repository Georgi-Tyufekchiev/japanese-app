import { KOSOADO, KOSOADO_COLUMNS, PRONOUNS } from '@/utils/kosoado';

import { speakJapanese } from '../../speech';
import { RubyText } from '../../ui/RubyText';

/** The こ・そ・あ・ど table and the personal pronouns (KanjiApp's page), as one grid: a click says the word. */
export function Kosoado() {
  return (
    <div className="kosoado-page">
      <section className="card">
        <h2 className="section-title">こ・そ・あ・ど</h2>
        <p className="muted">こ near me, そ near you, あ far from both of us, ど asks which. Every row follows the same four.</p>
        <table className="kosoado-table">
          <thead>
            <tr>
              <th />
              {KOSOADO_COLUMNS.map((column) => (
                <th key={column.head}>
                  <span className="kosoado-head" lang="ja">
                    {column.head}
                  </span>
                  <span className="muted">
                    <RubyText text={column.meaning} />
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {KOSOADO.map((row) => (
              <tr key={row.label}>
                <th>
                  <span className="kosoado-label">{row.label}</span>
                  <span className="muted kosoado-note">
                    <RubyText text={row.note} />
                  </span>
                </th>
                {row.forms.map((form) => (
                  <td key={form.text}>
                    <button className="kosoado-cell" onClick={() => void speakJapanese(form.text)}>
                      <span lang="ja">{form.text}</span>
                      <span className="muted">
                        <RubyText text={form.meaning} />
                      </span>
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h2 className="section-title">Personal pronouns</h2>
        <p className="muted">Japanese often leaves them out; who they suit matters more than in English.</p>
        <table className="pronoun-table">
          <tbody>
            {PRONOUNS.map((p) => (
              <tr key={`${p.text}${p.reading}`}>
                <td>
                  <button className="pronoun-word" onClick={() => void speakJapanese(p.reading)}>
                    <ruby lang="ja">
                      {p.text}
                      {p.text !== p.reading && <rt>{p.reading}</rt>}
                    </ruby>
                  </button>
                </td>
                <td className="pronoun-meaning">
                  <RubyText text={p.meaning} />
                </td>
                <td className="muted">
                  <RubyText text={p.note} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
