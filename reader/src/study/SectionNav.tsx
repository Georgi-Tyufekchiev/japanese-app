import { useEffect, useState, type ReactNode } from 'react';

import { keepPlace, placeOf } from './trail';

/** One part of Settings or Data: its name in the list, a word when it needs a look, and what it shows. */
export interface PageSection {
  id: string;
  label: string;
  attention?: string;
  content: ReactNode;
}

export interface SectionGroup {
  label?: string;
  sections: PageSection[];
}

/** The section to show: the one asked for while it is listed, else the first. */
export function shownSection(groups: readonly SectionGroup[], wanted: string | undefined): string {
  const ids = groups.flatMap((g) => g.sections.map((s) => s.id));
  return wanted !== undefined && ids.includes(wanted) ? wanted : (ids[0] ?? '');
}

/** The page's chosen section, kept in the trail so Back and the rail return to it. `first` wins over what was kept. */
export function useSectionPlace(page: 'settings' | 'data', first?: () => string | undefined): [string | undefined, (id: string) => void] {
  const [section, setSection] = useState<string | undefined>(() => first?.() ?? placeOf(page).section);
  useEffect(() => {
    if (section !== undefined) keepPlace(page, { section });
  }, [page, section]);
  return [section, setSection];
}

/**
 * A list of sections at the left and the chosen one at the right. Every section stays mounted and the others are only
 * hidden, so leaving one drops nothing: a half-typed number, a test's answer and a save still running are as they were.
 */
export function Sections({
  label,
  groups,
  current,
  onChange,
}: {
  label: string;
  groups: readonly SectionGroup[];
  current: string | undefined;
  onChange: (id: string) => void;
}) {
  const shown = shownSection(groups, current);
  return (
    <div className="index-detail sectioned">
      <nav className="section-list" aria-label={label}>
        {groups.map((group, i) => (
          <div key={group.label ?? i} className="section-list-group" role={group.label ? 'group' : undefined} aria-label={group.label}>
            {group.label && <p className="section-title">{group.label}</p>}
            {group.sections.map((s) => (
              <button key={s.id} type="button" aria-current={s.id === shown ? 'true' : undefined} onClick={() => onChange(s.id)}>
                {s.label}
                {s.attention && <span className="amber-text">{s.attention}</span>}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="section-pane">
        {groups.flatMap((group) =>
          group.sections.map((s) => (
            <div key={s.id} data-section={s.id} hidden={s.id !== shown}>
              {s.content}
            </div>
          )),
        )}
      </div>
    </div>
  );
}
