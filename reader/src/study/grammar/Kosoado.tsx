import { useState } from 'react';

import { KOSOADO, KOSOADO_COLUMNS, PRONOUNS } from '@/utils/kosoado';

import { speakJapanese } from '../../speech';
import { RubyText } from '../../ui/RubyText';
import { KosoadoDiagram } from './diagrams/KosoadoDiagram';
import { TableScroll } from './TableScroll';

/**
 * The こ・そ・あ・ど map and table and the personal pronouns (KanjiApp's page), as one grid: a click says the word, and a
 * click in the table also puts its row on the map (これ… at first).
 */
export function Kosoado() {
  const [mapRow, setMapRow] = useState<string | undefined>(undefined);
  return (
    <div className="kosoado-page">
      <section>
        <h2 className="section-title">こ・そ・あ・ど</h2>
        <p className="muted">こ near me, そ near you, あ far from both of us, ど asks which. Every row follows the same four.</p>
        <KosoadoDiagram id="kosoado" row={mapRow} />
        <TableScroll label="こ・そ・あ・ど words">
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
                    <button
                      className="kosoado-cell"
                      onClick={() => {
                        setMapRow(row.label);
                        void speakJapanese(form.text);
                      }}
                    >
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
        </TableScroll>
      </section>
      <section>
        <h2 className="section-title">Personal pronouns</h2>
        <p className="muted">Japanese often leaves them out; who they suit matters more than in English.</p>
        <TableScroll label="Personal pronouns">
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
        </TableScroll>
      </section>
    </div>
  );
}
